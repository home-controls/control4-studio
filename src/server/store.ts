/**
 * Where the add-on reads and writes automations: Home Assistant (live), or the demo house in memory, so the editor
 * can be tried without touching a real one. Saving is `saveDevice`: the stale check, the backup, the write and the
 * read-back, the same for both.
 */

import type {Catalogue} from "../model/catalogue";
import type {DeviceConfig} from "../model/device-config";
import {type Backups, noBackups} from "./backups";
import {c4DeviceBlueprintPaths, type HaEndpoint, readSnapshot, saveConfig, storedConfig} from "./ha";
import {type HaSnapshot, listDevices} from "./inventory";
import {configHash, planSave, type StoredConfig, sameInputs} from "./save";

/** Reads and writes automations. */
export interface Store {
    mode: "live" | "demo";
    /** A snapshot, reused for a few seconds unless `fresh`. */
    snapshot(fresh?: boolean): Promise<HaSnapshot>;
    /** An automation's stored config, read now. */
    storedConfig(id: string): Promise<StoredConfig | undefined>;
    save(id: string, config: StoredConfig): Promise<void>;
    /** The path of the c4_device blueprint Home Assistant has, for a new automation. */
    blueprintPath(snap: HaSnapshot): Promise<string | undefined>;
}

/** How long a snapshot is reused before Home Assistant is read again. */
const SNAPSHOT_TTL = 10_000;

/** Home Assistant, through `ep`. */
export function haStore(ep: HaEndpoint): Store {
    let cached: {at: number; snap: Promise<HaSnapshot>} | undefined;
    return {
        mode: "live",
        snapshot(fresh) {
            if (fresh || !cached || Date.now() - cached.at > SNAPSHOT_TTL) {
                const snap = readSnapshot(ep);
                cached = {at: Date.now(), snap};
                snap.catch(() => (cached = undefined));
            }
            return cached.snap;
        },
        storedConfig: (id) => storedConfig(ep, id),
        async save(id, config) {
            await saveConfig(ep, id, config);
            cached = undefined;
        },
        async blueprintPath(snap) {
            // the path the house's c4_device automations already use, else the one blueprint HA has
            const used = snap.automations.map((a) => a.path);
            if (used.length) return used.sort((a, b) => used.filter((x) => x === b).length - used.filter((x) => x === a).length)[0];
            return (await c4DeviceBlueprintPaths(ep))[0];
        },
    };
}

/** The demo house, in memory: saves change it until the server stops. */
export function demoStore(make: () => HaSnapshot): Store {
    const snap = make();
    return {
        mode: "demo",
        snapshot: async () => structuredClone(snap),
        async storedConfig(id) {
            const a = snap.automations.find((x) => x.id === id);
            return a ? structuredClone({id: a.id, alias: a.alias, description: "", use_blueprint: {path: a.path, input: a.inputs}}) : undefined;
        },
        async save(id, config) {
            const input = structuredClone(config.use_blueprint?.input ?? {});
            const a = snap.automations.find((x) => x.id === id);
            if (a) {
                a.inputs = input;
                a.alias = config.alias ?? a.alias;
                return;
            }
            const entity = `automation.${id}`;
            snap.automations.push({
                id,
                entity_id: entity,
                alias: config.alias ?? id,
                enabled: true,
                path: config.use_blueprint?.path ?? "control4/c4_device.yaml",
                inputs: input,
            });
            snap.automationIds.push(id);
            snap.states[entity] = {state: "on", attributes: {friendly_name: config.alias, id}};
        },
        blueprintPath: async () => "control4/c4_device.yaml",
    };
}

/** What a save request sends. */
export interface SaveRequest {
    config: DeviceConfig;
    /** The hash of the stored config the editor started from ("none" for a device that had no automation). */
    baseHash: string;
}

/** What a save answers. */
export type SaveResult = {ok: true; id: string; created: boolean; baseHash: string} | {ok: false; status: 400 | 404 | 409 | 502; error: string};

function validRequest(body: unknown): body is SaveRequest {
    const b = body as SaveRequest | null;
    return (
        !!b &&
        typeof b.baseHash === "string" &&
        !!b.config &&
        Array.isArray(b.config.buttons) &&
        b.config.buttons.length === 6 &&
        typeof b.config.settings === "object" &&
        Array.isArray(b.config.roomExtra)
    );
}

/**
 * Saves a device's set-up: stops if its automation changed since the editor read it, keeps a backup of the old one,
 * writes the new one (a new automation when it had none), and reads it back.
 */
export async function saveDevice(store: Store, catalogue: Catalogue, deviceId: string, body: unknown, backups: Backups = noBackups): Promise<SaveResult> {
    if (!validRequest(body)) return {ok: false, status: 400, error: "The editor sent a set-up this server can't read."};
    const snap = await store.snapshot(true);
    const device = listDevices(snap).find((d) => d.id === deviceId);
    if (!device) return {ok: false, status: 404, error: "No such Control4 device."};
    const existingId = device.automation?.id;
    const current = existingId ? await store.storedConfig(existingId) : undefined;
    if (configHash(current) !== body.baseHash)
        return {
            ok: false,
            status: 409,
            error: current
                ? "This device's automation changed in Home Assistant since you opened it. Reload to see the new version (your edits here are dropped)."
                : "This device's automation was removed in Home Assistant since you opened it. Reload to start again.",
        };
    let plan: ReturnType<typeof planSave>;
    try {
        plan = planSave({
            device: {id: device.id, name: device.name},
            existing: existingId && current ? {id: existingId, config: current} : undefined,
            edited: body.config,
            catalogue,
            blueprintPath: await store.blueprintPath(snap),
            takenIds: new Set(snap.automationIds),
        });
    } catch (e) {
        return {ok: false, status: 400, error: (e as Error).message};
    }
    if (existingId && current) backups.write(existingId, current);
    try {
        await store.save(plan.id, plan.config);
    } catch (e) {
        return {ok: false, status: 502, error: (e as Error).message};
    }
    const readBack = await store.storedConfig(plan.id);
    if (!sameInputs(plan.config, readBack))
        return {ok: false, status: 502, error: "Home Assistant stored something other than what was saved. Reload and check."};
    return {ok: true, id: plan.id, created: plan.created, baseHash: configHash(readBack)};
}
