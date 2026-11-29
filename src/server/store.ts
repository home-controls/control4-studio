/**
 * Where the add-on reads and writes automations: Home Assistant (live.ts), or the demo house in memory, so the editor
 * can be tried without touching a real one. Saving is `saveDevice`: the stale check, the backup, the write and the
 * read-back, the same for both.
 */

import type {Catalogue} from "../model/catalogue";
import type {DeviceConfig} from "../model/device-config";
import {type Backups, noBackups} from "./backups";
import {type HaSnapshot, listDevices} from "./inventory";
import type {LiveEvent} from "./live";
import {configHash, planSave, type StoredConfig, sameInputs} from "./save";
import type {MqttLink} from "./z2m-updater";

/** Reads and writes automations. */
export interface Store {
    mode: "live" | "demo";
    /** What Home Assistant has now. */
    snapshot(): Promise<HaSnapshot>;
    /** An automation's stored config, read now. */
    storedConfig(id: string): Promise<StoredConfig | undefined>;
    /** The stored config held in memory, when the store keeps them (live): what a page shows; a save reads it again. */
    heldConfig?(id: string): StoredConfig | undefined;
    save(id: string, config: StoredConfig): Promise<void>;
    /** The path of the c4_device blueprint Home Assistant has, for a new automation. */
    blueprintPath(snap: HaSnapshot): Promise<string | undefined>;
    /** What happens in the house: state changes, list changes, button presses. */
    subscribe?(fn: (e: LiveEvent) => void): () => void;
    /** Sets a Zigbee2MQTT device's options (a KC120277's keycaps), and waits for Zigbee2MQTT to take them. */
    setDeviceOptions?(ieee: string, options: Record<string, unknown>): Promise<void>;
    /** Writes a blueprint into Home Assistant (blueprints/automation/<path>) and reloads automations. */
    installBlueprint?(path: string, yaml: string, sourceUrl: string): Promise<void>;
    /** MQTT through Home Assistant: what the Zigbee2MQTT page reads and the control4-z2m updates send. */
    mqtt?: MqttLink;
}

/** Reads the installed c4_device blueprint's text; undefined when the store can't see it. */
export type InstalledBlueprint = (path: string) => Promise<string | undefined>;

/**
 * The demo house, in memory: saves change it until the server stops. Its blueprint is an older copy of Studio's (one
 * input fewer, one default different) until "installed"; the device last opened gets a simulated press every few
 * seconds, so finding a button can be tried.
 */
export function demoStore(make: () => HaSnapshot, bundledBlueprint = ""): Store & {installedBlueprint: InstalledBlueprint; noteOpened(id: string): void} {
    const snap = make();
    const listeners = new Set<(e: LiveEvent) => void>();
    let installed: string | undefined = bundledBlueprint
        .replace(/ {8}b6_quad:\n {10}name: [^\n]*\n {10}default: \[\]\n {10}selector:\n {12}action: \{\}\n/, "")
        .replace(/(tap_response:\n {10}name: [^\n]*\n {10}default: )auto/, "$1fast");
    let opened: string | undefined;
    setInterval(() => {
        const d = opened && snap.devices.find((x) => x.id === opened);
        if (!d || !listeners.size) return;
        const buttons = d.model_id === "C4-4SF120" ? 6 : /^C4-K/.test(d.model_id ?? "") ? 5 : 2;
        const button = 1 + Math.floor(Math.random() * buttons);
        for (const fn of listeners) fn({kind: "press", device: d.id, button, event: "initial_switch_press"});
    }, 4_000).unref();
    return {
        mode: "demo",
        subscribe(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
        noteOpened(id) {
            opened = id;
        },
        installedBlueprint: async () => installed,
        async installBlueprint(_path, yaml) {
            installed = yaml;
        },
        async setDeviceOptions(ieee, options) {
            snap.z2m[ieee] = {base: snap.z2m[ieee]?.base ?? "zigbee2mqtt", options: {...snap.z2m[ieee]?.options, ...options}};
            for (const fn of listeners) fn({kind: "inventory"});
        },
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
    const snap = await store.snapshot();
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
