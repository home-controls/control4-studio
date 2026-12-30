/**
 * Where the add-on reads and writes automations: Home Assistant (live.ts), or the demo house in memory, so the editor
 * can be tried without touching a real one. Saving is `saveDevice` (a c4_device automation) and `saveRemote` (a
 * c4_remote one), and an LED alert's in led-alerts.ts: the stale check, the backup, the write and the read-back
 * (`saveSetUp`), the same for each, and for both stores. A save Home Assistant refuses leaves no backup (backups.ts,
 * `replacing`).
 */

import type {StudioBlueprint} from "../model/blueprint-status";
import type {Catalogue} from "../model/catalogue";
import type {DeviceConfig} from "../model/device-config";
import {type DeviceSetting, isSetTo, settingService} from "../model/device-settings";
import {isLedAlertPath} from "../model/led-alert";
import {profileOf, remoteKeys, remoteProfileOf} from "../model/profiles";
import type {RemoteConfig, RemoteRules} from "../model/remote-config";
import {STORED_TRACES, type StoredRun} from "../model/run-view";
import {BackupError, type Backups, noBackups, replacing} from "./backups";
import {demoPress, demoRuns} from "./demo-runs";
import {control4OwnLoads, deviceDetail, type HaSnapshot, ieeeOf, listDevices, remoteBlueprintOf} from "./inventory";
import type {LiveEvent} from "./live";
import {listRemotes} from "./remotes";
import {configHash, planRemoteSave, planSave, type SavePlan, type StoredConfig, sameInputs} from "./save";
import type {MqttLink} from "./z2m-updater";

export type {StudioBlueprint};

/** Reads and writes automations. */
export interface Store {
    mode: "live" | "demo";
    /** Home Assistant's version, as it said when Studio connected; undefined before then, and in the demo house. */
    haVersion?(): string | undefined;
    /** What Home Assistant has now. */
    snapshot(): Promise<HaSnapshot>;
    /** An automation's stored config, read now. */
    storedConfig(id: string): Promise<StoredConfig | undefined>;
    /** The stored config held in memory, when the store keeps them (live): what a page shows; a save reads it again. */
    heldConfig?(id: string): StoredConfig | undefined;
    save(id: string, config: StoredConfig): Promise<void>;
    /** Deletes an automation (an LED alert no device shows any more). */
    deleteAutomation?(id: string): Promise<void>;
    /** The path of a blueprint Home Assistant has (c4_device unless named), for a new automation; undefined when it has none. */
    blueprintPath(snap: HaSnapshot, blueprint?: StudioBlueprint): Promise<string | undefined>;
    /** What happens in the house: state changes, list changes, button and key presses. */
    subscribe?(fn: (e: LiveEvent) => void): () => void;
    /** Sets a Zigbee2MQTT device's options (a KC120277's or KD120's keycaps), and waits for Zigbee2MQTT to take them. */
    setDeviceOptions?(ieee: string, options: Record<string, unknown>): Promise<void>;
    /**
     * Writes a blueprint into Home Assistant (blueprints/automation/<path>) and reloads automations. `sourceUrl` is where
     * Home Assistant then says it came from; without one, it keeps what the blueprint itself says (a copy put back).
     */
    installBlueprint?(path: string, yaml: string, sourceUrl?: string): Promise<void>;
    /** Turns an automation off: it stays, as it was, and can be turned on again. */
    turnOffAutomation?(entityId: string): Promise<void>;
    /**
     * Sets one of a device's own settings, a config entity, through Home Assistant (settingService: select.select_option,
     * number.set_value, switch.turn_on / turn_off). It answers once Home Assistant has taken the call; the new state
     * follows as a state change when the device reports it.
     */
    setSetting?(entity: string, value: boolean | number | string): Promise<void>;
    /** MQTT through Home Assistant: what the Zigbee2MQTT page reads and the control4-z2m updates send. */
    mqtt?: MqttLink;
    /**
     * An automation's runs that Home Assistant still has a trace of, each with its trace, in no order. Read now, every
     * time: Home Assistant keeps them (its last few for each automation), Studio keeps none.
     */
    runs?(automationId: string): Promise<StoredRun[]>;
}

/** Reads an installed blueprint's text; undefined when the store can't see it. */
export type InstalledBlueprint = (path: string) => Promise<string | undefined>;

/**
 * The demo house, in memory: saves change it until the server stops. Its c4_device blueprint is an older copy of
 * Studio's (one input fewer, one default different) until "installed"; its c4_remote is Studio's own. The device or
 * remote last opened gets a simulated press every few seconds, so finding a button or a key can be tried; a device's
 * press adds its runs to its automation's (demo-runs.ts), for the page's Recent list. Its device without a Control4
 * events entity gets one when control4-z2m is put on its Zigbee2MQTT instance (`control4Updated`).
 *
 * With `still` (a time, in ms) the house stands still: nothing is pressed, and its made-up runs are dated from that
 * time, so two looks at it see the same (tools/screenshots.mjs).
 */
export function demoStore(
    make: () => HaSnapshot,
    bundledBlueprint = "",
    bundledRemoteBlueprint = "",
    bundledAlertBlueprint = "",
    still?: number,
): Store & {
    installedBlueprint: InstalledBlueprint;
    noteOpened(id: string): void;
    control4Updated(base: string): void;
    /** A press on a device's Control4 events entity, as Home Assistant tells it: the demo's untested device's (demo-test-device.ts). */
    pressed(device: string, button: number, event: string): void;
} {
    const snap = make();
    const listeners = new Set<(e: LiveEvent) => void>();
    const installed: Record<StudioBlueprint, string | undefined> = {
        c4_device: bundledBlueprint
            .replace(/ {8}b6_quad:\n {10}name: [^\n]*\n {10}default: \[\]\n {10}selector:\n {12}action: \{\}\n/, "")
            .replace(/(tap_response:\n {10}name: [^\n]*\n {10}default: )auto/, "$1fast"),
        c4_remote: bundledRemoteBlueprint,
        c4_kp_led_notify: bundledAlertBlueprint,
    };
    const which = (path: string): StudioBlueprint =>
        remoteBlueprintOf(path) === "c4_remote" ? "c4_remote" : isLedAlertPath(path) ? "c4_kp_led_notify" : "c4_device";
    let opened: string | undefined;
    /** Each c4_device automation's runs, made up when first asked for, and kept as Home Assistant would: the newest few (src/server/demo-runs.ts). */
    const runs = new Map<string, StoredRun[]>();
    let presses = 0;
    const startOf = (r: StoredRun) => Date.parse(r.summary.timestamp.start);
    const keepRuns = (id: string, all: StoredRun[]) => runs.set(id, all.sort((x, y) => startOf(x) - startOf(y)).slice(-STORED_TRACES));
    const runsOf = (id: string, inputs: Record<string, unknown>): StoredRun[] => {
        if (!runs.has(id)) keepRuns(id, demoRuns(id, inputs, still ?? Date.now()));
        return runs.get(id) ?? [];
    };
    setInterval(() => {
        const d = opened && snap.devices.find((x) => x.id === opened);
        if (!d || !listeners.size || still !== undefined) return;
        const remote = remoteProfileOf(d.model_id);
        if (remote) {
            const keys = remoteKeys(remote);
            const k = keys[Math.floor(Math.random() * keys.length)];
            for (const fn of listeners) fn({kind: "key", device: d.id, button: k.button ?? k.key, event: "remote_button_short_press"});
            return;
        }
        const buttons = d.model_id === "C4-4SF120" ? 6 : /^C4-K/.test(d.model_id ?? "") ? 5 : 2;
        const button = 1 + Math.floor(Math.random() * buttons);
        // the press's runs, as its automation would make them: Home Assistant keeps the newest few
        const a = snap.automations.find((x) => x.inputs.c4_device === d.id);
        if (a) keepRuns(a.id, [...runsOf(a.id, a.inputs), ...demoPress(a.id, a.inputs, button, presses++, Date.now())]);
        for (const fn of listeners) fn({kind: "press", device: d.id, button, event: "initial_switch_press"});
    }, 4_000).unref();
    const all = () => [...snap.automations, ...snap.remoteAutomations, ...snap.ledAlerts];
    return {
        mode: "demo",
        subscribe(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
        noteOpened(id) {
            opened = id;
        },
        pressed(device, button, event) {
            for (const fn of listeners) fn({kind: "press", device, button, event});
        },
        // what a newer control4-z2m does for a house: the Control4 devices on that instance without their events entity get it
        control4Updated(base) {
            let gained = false;
            for (const d of snap.devices) {
                const ieee = ieeeOf(d);
                if (!ieee || snap.z2m[ieee]?.base !== base || !(profileOf(d.model_id) || remoteProfileOf(d.model_id))) continue;
                const unique_id = `${ieee}_control4_event`;
                if (snap.entities.some((e) => e.unique_id === unique_id)) continue;
                const name = d.name_by_user || d.name || "";
                const entity_id = `event.${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_control4_events`;
                snap.entities.push({entity_id, device_id: d.id, unique_id, platform: "mqtt", disabled_by: null});
                snap.states[entity_id] = {state: "unknown", attributes: {friendly_name: `${name} Control4 events`}};
                gained = true;
            }
            if (gained) for (const fn of listeners) fn({kind: "inventory"});
        },
        // The older remote blueprints aren't the demo's to show: their defaults come from Studio's own copies.
        installedBlueprint: async (path) => (remoteBlueprintOf(path) && which(path) !== "c4_remote" ? undefined : installed[which(path)]),
        async installBlueprint(path, yaml) {
            installed[which(path)] = yaml;
        },
        async turnOffAutomation(entityId) {
            // a c4_device or remote automation, or another one (a move into Studio turns those off)
            const a = all().find((x) => x.entity_id === entityId) ?? snap.others.find((x) => x.entityId === entityId);
            if (!a) throw new Error(`No automation ${entityId}.`);
            a.enabled = false;
            if (snap.states[entityId]) snap.states[entityId] = {...snap.states[entityId], state: "off"};
            for (const fn of listeners) fn({kind: "inventory"});
        },
        async setDeviceOptions(ieee, options) {
            snap.z2m[ieee] = {base: snap.z2m[ieee]?.base ?? "zigbee2mqtt", options: {...snap.z2m[ieee]?.options, ...options}};
            for (const fn of listeners) fn({kind: "inventory"});
        },
        // as a device does: the call is taken at once, and the new state follows a moment later
        async setSetting(entity, value) {
            const s = snap.states[entity];
            if (!s || !settingService(entity, value)) throw new Error(`Home Assistant can't set ${entity} to ${JSON.stringify(value)}.`);
            const state = typeof value === "boolean" ? (value ? "on" : "off") : String(value);
            setTimeout(() => {
                snap.states[entity] = {...snap.states[entity], state};
                const list = control4OwnLoads(snap).has(entity);
                for (const fn of listeners) fn({kind: "states", states: {[entity]: {state}}, list});
            }, 150).unref();
        },
        snapshot: async () => structuredClone(snap),
        async runs(id) {
            const a = snap.automations.find((x) => x.id === id);
            return a ? structuredClone(runsOf(a.id, a.inputs)) : [];
        },
        async storedConfig(id) {
            const a = all().find((x) => x.id === id);
            return a ? structuredClone({id: a.id, alias: a.alias, description: "", use_blueprint: {path: a.path, input: a.inputs}}) : undefined;
        },
        async save(id, config) {
            const input = structuredClone(config.use_blueprint?.input ?? {});
            const a = all().find((x) => x.id === id);
            if (a) {
                a.inputs = input;
                a.alias = config.alias ?? a.alias;
                return;
            }
            const entity = `automation.${id}`;
            const path = config.use_blueprint?.path ?? "control4/c4_device.yaml";
            const made = {id, entity_id: entity, alias: config.alias ?? id, enabled: true, path, inputs: input};
            const blueprint = remoteBlueprintOf(path);
            if (blueprint) snap.remoteAutomations.push({...made, blueprint});
            else if (isLedAlertPath(path)) snap.ledAlerts.push(made);
            else snap.automations.push(made);
            snap.automationIds.push(id);
            snap.states[entity] = {state: "on", attributes: {friendly_name: config.alias, id}};
        },
        async deleteAutomation(id) {
            const a = all().find((x) => x.id === id);
            if (!a) throw new Error(`No automation ${id}.`);
            snap.automations = snap.automations.filter((x) => x.id !== id);
            snap.remoteAutomations = snap.remoteAutomations.filter((x) => x.id !== id);
            snap.ledAlerts = snap.ledAlerts.filter((x) => x.id !== id);
            snap.automationIds = snap.automationIds.filter((x) => x !== id);
            if (a.entity_id) delete snap.states[a.entity_id];
        },
        blueprintPath: async (_snap, blueprint = "c4_device") => `control4/${blueprint}.yaml`,
    };
}

/** What a save request sends. */
export interface SaveRequest {
    config: DeviceConfig;
    /** The hash of the stored config the editor started from ("none" for a device that had no automation). */
    baseHash: string;
    /** A move into Studio: the automations it replaces, to turn off once this is saved (their entity ids). */
    turnOff?: string[];
}

/** What a remote's save request sends. */
export interface RemoteSaveRequest {
    config: RemoteConfig;
    /** The hash of the stored config the editor started from ("none" for a remote that had no c4_remote automation). */
    baseHash: string;
    /** A move from the older remote blueprints: the remote's older automations to turn off once this is saved (their ids). */
    turnOff?: string[];
}

/**
 * What a save answers; a move's also says which older automations it turned off, and which it couldn't; removing an
 * LED alert that no other device shows says it deleted it.
 */
export type SaveResult =
    | {ok: true; id: string; created: boolean; baseHash: string; turnedOff?: string[]; stillOn?: {id: string; error: string}[]; deleted?: boolean}
    | {ok: false; status: 400 | 404 | 409 | 500 | 502; error: string};

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function validRequest(body: unknown): body is SaveRequest {
    const b = body as SaveRequest | null;
    return (
        !!b &&
        typeof b.baseHash === "string" &&
        !!b.config &&
        Array.isArray(b.config.buttons) &&
        b.config.buttons.length === 6 &&
        typeof b.config.settings === "object" &&
        Array.isArray(b.config.roomExtra) &&
        (b.turnOff === undefined || (Array.isArray(b.turnOff) && b.turnOff.every((e) => typeof e === "string")))
    );
}

function validRemoteRequest(body: unknown): body is RemoteSaveRequest {
    if (!isRecord(body) || typeof body.baseHash !== "string" || !isRecord(body.config)) return false;
    if (body.turnOff !== undefined && !(Array.isArray(body.turnOff) && body.turnOff.every((id) => typeof id === "string"))) return false;
    const {keys, menus, settings} = body.config;
    const action = (a: unknown) => isRecord(a) && (a.kind === "none" || a.kind === "yaml");
    return (
        isRecord(settings) &&
        isRecord(keys) &&
        Object.values(keys).every((k) => isRecord(k) && typeof k.command === "string" && action(k.action)) &&
        Array.isArray(menus) &&
        menus.every(
            (m) =>
                isRecord(m) &&
                typeof m.key === "string" &&
                typeof m.kind === "string" &&
                Array.isArray(m.items) &&
                m.items.every((i) => isRecord(i) && typeof i.label === "string" && action(i.action)) &&
                Array.isArray(m.entities) &&
                Array.isArray(m.areas),
        )
    );
}

/**
 * Saves a set-up: stops if its automation changed since the editor read it, keeps a backup of the old one, writes the
 * new one (a new automation when it had none), and reads it back. The backup is written first, and a save is never sent
 * without it (500, saying why: the editor keeps the edits); a save Home Assistant refuses takes it back, so only a save
 * that went through uses one of an automation's backups.
 */
export async function saveSetUp(
    store: Store,
    o: {existingId: string | undefined; baseHash: string; what: string; plan: (current: StoredConfig | undefined) => Promise<SavePlan>},
    backups: Backups,
): Promise<SaveResult> {
    const current = o.existingId ? await store.storedConfig(o.existingId) : undefined;
    if (configHash(current) !== o.baseHash)
        return {
            ok: false,
            status: 409,
            error: current
                ? `This ${o.what}'s automation changed in Home Assistant since you opened it. Reload to see the new version (your edits here are dropped).`
                : `This ${o.what}'s automation was removed in Home Assistant since you opened it. Reload to start again.`,
        };
    let plan: SavePlan;
    try {
        plan = await o.plan(current);
    } catch (e) {
        return {ok: false, status: 400, error: (e as Error).message};
    }
    try {
        await replacing({
            backups,
            id: o.existingId ?? plan.id,
            keep: () => (o.existingId && current ? backups.write(o.existingId, current) : undefined),
            write: () => store.save(plan.id, plan.config),
            unchanged: async () => configHash(await store.storedConfig(plan.id)) === o.baseHash,
        });
    } catch (e) {
        return {ok: false, status: e instanceof BackupError ? 500 : 502, error: (e as Error).message};
    }
    const readBack = await store.storedConfig(plan.id);
    if (!sameInputs(plan.config, readBack))
        return {ok: false, status: 502, error: "Home Assistant stored something other than what was saved. Reload and check."};
    return {ok: true, id: plan.id, created: plan.created, baseHash: configHash(readBack)};
}

/** Saves a device's set-up, its c4_device automation (saveSetUp). */
export async function saveDevice(store: Store, catalogue: Catalogue, deviceId: string, body: unknown, backups: Backups = noBackups): Promise<SaveResult> {
    if (!validRequest(body)) return {ok: false, status: 400, error: "The editor sent a set-up this server can't read."};
    const snap = await store.snapshot();
    const device = listDevices(snap).find((d) => d.id === deviceId);
    if (!device) return {ok: false, status: 404, error: "No such Control4 device."};
    const existingId = device.automation?.id;
    // a move turns off only the automations its plan replaces; one turned off or deleted since it started is done with
    const on = new Set(snap.others.filter((a) => a.enabled).map((a) => a.entityId));
    const turnOff = (body.turnOff ?? []).filter((e) => on.has(e));
    if (turnOff.length) {
        const replaces = new Set(deviceDetail(snap, deviceId, catalogue)?.move?.replaces.map((a) => a.entityId) ?? []);
        if (turnOff.some((e) => !replaces.has(e)))
            return {ok: false, status: 400, error: "Only the automations this device's move replaces can be turned off."};
        if (!store.turnOffAutomation) return {ok: false, status: 400, error: "This server can't turn automations off."};
    }
    const saved = await saveSetUp(
        store,
        {
            existingId,
            baseHash: body.baseHash,
            what: "device",
            plan: async (current) =>
                planSave({
                    device: {id: device.id, name: device.name},
                    existing: existingId && current ? {id: existingId, config: current} : undefined,
                    edited: body.config,
                    catalogue,
                    blueprintPath: await store.blueprintPath(snap),
                    takenIds: new Set(snap.automationIds),
                }),
        },
        backups,
    );
    return saved.ok && turnOff.length
        ? {
              ...saved,
              ...(await turnAllOff(
                  store,
                  turnOff.map((e) => ({key: e, entityId: e})),
              )),
          }
        : saved;
}

/**
 * Turns each automation off (none is deleted), saying which were and which weren't, by the key the request named it by
 * (a device's move names entity ids, a remote's move config ids).
 */
async function turnAllOff(
    store: Store,
    automations: {key: string; entityId: string}[],
): Promise<{turnedOff: string[]; stillOn: {id: string; error: string}[]}> {
    const turnedOff: string[] = [];
    const stillOn: {id: string; error: string}[] = [];
    for (const a of automations) {
        try {
            await store.turnOffAutomation?.(a.entityId);
            turnedOff.push(a.key);
        } catch (err) {
            stillOn.push({id: a.key, error: (err as Error).message});
        }
    }
    return {turnedOff, stillOn};
}

/**
 * Saves a remote's set-up, its c4_remote automation (saveSetUp). A move from the older remote blueprints names the
 * older automations to turn off: once the new automation is saved, each is turned off (none is deleted), and the
 * answer says which were and which weren't.
 */
export async function saveRemote(store: Store, rules: RemoteRules, remoteId: string, body: unknown, backups: Backups = noBackups): Promise<SaveResult> {
    if (!validRemoteRequest(body)) return {ok: false, status: 400, error: "The editor sent a set-up this server can't read."};
    const snap = await store.snapshot();
    const remote = listRemotes(snap).find((r) => r.id === remoteId);
    if (!remote) return {ok: false, status: 404, error: "No such Control4 remote."};
    const older = new Map(remote.older.map((a) => [a.id, a]));
    const turnOff = body.turnOff ?? [];
    if (turnOff.some((id) => !older.get(id)?.entityId)) return {ok: false, status: 400, error: "Only this remote's own older automations can be turned off."};
    if (turnOff.length && !store.turnOffAutomation) return {ok: false, status: 400, error: "This server can't turn automations off."};
    const existingId = remote.automation?.id;
    const saved = await saveSetUp(
        store,
        {
            existingId,
            baseHash: body.baseHash,
            what: "remote",
            plan: async (current) =>
                planRemoteSave({
                    device: {id: remote.id, name: remote.name},
                    existing: existingId && current ? {id: existingId, config: current} : undefined,
                    edited: body.config,
                    rules,
                    blueprintPath: await store.blueprintPath(snap, "c4_remote"),
                    takenIds: new Set(snap.automationIds),
                }),
        },
        backups,
    );
    if (!saved.ok || !turnOff.length) return saved;
    return {
        ...saved,
        ...(await turnAllOff(
            store,
            turnOff.map((id) => ({key: id, entityId: older.get(id)?.entityId as string})),
        )),
    };
}

/** What setting one of a device's own settings answers: its state after, and whether the device reported the new value. */
export type SettingResult =
    {ok: true; entity: string; state: string | null; confirmed: boolean} | {ok: false; status: 400 | 404 | 409 | 501 | 502; error: string};

/** How long a setting waits for the device to report its new value. */
const SETTLE_MS = 5_000;

/** Why a value isn't one a setting takes; undefined when it is. */
function valueProblem(s: DeviceSetting, value: unknown): string | undefined {
    if (s.kind === "switch") return typeof value === "boolean" ? undefined : `${s.name} is on or off.`;
    if (s.kind === "select")
        return typeof value === "string" && (s.options ?? []).includes(value) ? undefined : `${JSON.stringify(value)} is not one of ${s.name}'s options.`;
    if (typeof value !== "number" || !Number.isFinite(value)) return `${s.name} is a number.`;
    if ((s.min !== undefined && value < s.min) || (s.max !== undefined && value > s.max))
        return `${s.name} takes ${s.min ?? "any"} to ${s.max ?? "any"}${s.unit ? ` ${s.unit}` : ""}.`;
    return undefined;
}

/**
 * Sets one of a device's own settings (store.setSetting) from what the page sends ({entity, value}): only a setting the
 * device has, to a value it takes (a switch on or off, one of a select's options, a number in its range), and not one
 * its automation writes. Then it waits a moment for the device to report the new value, and says whether it did.
 */
export async function setDeviceSetting(store: Store, catalogue: Catalogue, deviceId: string, body: unknown, settleMs = SETTLE_MS): Promise<SettingResult> {
    const b = isRecord(body) ? body : {};
    const value = b.value;
    if (typeof b.entity !== "string" || !(typeof value === "boolean" || typeof value === "number" || typeof value === "string"))
        return {ok: false, status: 400, error: "The page sent a setting this server can't read."};
    if (!store.setSetting) return {ok: false, status: 501, error: "This server can't set a device's settings."};
    const device = deviceDetail(await store.snapshot(), deviceId, catalogue);
    if (!device) return {ok: false, status: 404, error: "No such Control4 device."};
    const setting = device.settings.find((s) => s.entity === b.entity);
    if (!setting) return {ok: false, status: 404, error: "That is not one of this device's settings."};
    if (setting.setBy) return {ok: false, status: 409, error: setting.setBy};
    const problem = valueProblem(setting, value);
    if (problem) return {ok: false, status: 400, error: problem};

    // watch for the device's report before asking, so a quick one isn't missed
    let timer: ReturnType<typeof setTimeout> | undefined;
    let off: () => void = () => {};
    const reported = new Promise<string | null>((resolve) => {
        if (!store.subscribe) return resolve(null);
        timer = setTimeout(() => resolve(null), settleMs);
        off = store.subscribe((e) => {
            const s = e.kind === "states" ? e.states[setting.entity] : undefined;
            if (s && isSetTo(setting.kind, value, s.state)) resolve(s.state);
        });
    });
    const stop = () => {
        clearTimeout(timer);
        off();
    };
    try {
        await store.setSetting(setting.entity, value);
    } catch (e) {
        stop();
        return {ok: false, status: 502, error: `Home Assistant didn't set ${setting.name}: ${(e as Error).message}`};
    }
    // already at that value, the device reports no change: nothing to wait for
    const state = isSetTo(setting.kind, value, setting.state) ? setting.state : await reported;
    stop();
    if (state !== null) return {ok: true, entity: setting.entity, state, confirmed: true};
    const now = (await store.snapshot()).states[setting.entity]?.state ?? null;
    return {ok: true, entity: setting.entity, state: now, confirmed: isSetTo(setting.kind, value, now)};
}
