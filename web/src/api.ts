// The server's API (src/server/main.ts), relative to the page so it works under Home Assistant's Ingress path, and the
// page's copy of what it said: the device list with each device's preview, the device pages already opened (shown at
// once when opened again, then refreshed), the entity list, and the live events that keep them current.
import {signal} from "@preact/signals";
import type {Appearance} from "../../src/model/appearance";
import type {BlueprintCopies, BlueprintCopy, BlueprintStatus, StudioBlueprint} from "../../src/model/blueprint-status";
import type {Catalogue, CatalogueInput, CatalogueSection} from "../../src/model/catalogue";
import type {DeviceConfig} from "../../src/model/device-config";
import type {DeviceSetting} from "../../src/model/device-settings";
import type {Answer, Gesture, Heard, WhoItIs} from "../../src/model/device-test";
import type {GettingStarted} from "../../src/model/getting-started";
import type {AlertView, LedAlert} from "../../src/model/led-alert";
import type {ServerReport} from "../../src/model/problem-report";
import type {RemoteConfig} from "../../src/model/remote-config";
import type {RecentRuns} from "../../src/model/run-view";
import type {ScreenLook} from "../../src/model/screen-preview";
import type {UnsupportedDevice} from "../../src/model/unsupported";
import type {InstanceView, JobView, Overview} from "../../src/model/z2m-status";
import type {DeviceDetail, DevicePreview, DeviceSummary} from "../../src/server/inventory";
import type {MovePlan} from "../../src/server/remote-move";
import type {RemoteDetail, RemoteSummary} from "../../src/server/remotes";

export type {
    Appearance,
    DeviceDetail,
    DeviceSetting,
    DeviceSummary,
    InstanceView,
    JobView,
    LedAlert,
    MovePlan,
    Overview,
    RecentRuns,
    RemoteConfig,
    RemoteDetail,
    RemoteSummary,
    ScreenLook,
    UnsupportedDevice,
};

/** c4_remote's catalogue as JSON, with the tables its rules use (src/model/remote-config.ts's RemoteRules). */
export interface RemoteCatalogueJson {
    sections: CatalogueSection[];
    inputs: Record<string, CatalogueInput>;
    presets: Record<string, Record<string, string>>;
    repeatKeys: string[];
    transportKeys: Record<string, string>;
    renamed: Record<string, string>;
}

/** One remote page as the server gave it. */
export interface LoadedRemote {
    remote: RemoteDetail;
    baseHash: string;
}

/** What the server says about itself. */
export interface Meta {
    version: string;
    mode: "live" | "demo";
    readOnly: boolean;
    configured: boolean;
}

/** The catalogue as JSON (its inputs map as an object). */
export interface CatalogueJson {
    sections: CatalogueSection[];
    inputs: Record<string, CatalogueInput>;
}

/** What a device's drawing shows in the list: its buttons, backlight, keycaps, finish and what it controls now. */
export type Preview = DevicePreview;

export type {BlueprintCopies, BlueprintCopy, BlueprintStatus, StudioBlueprint};

/** One LED alert on a device's page, with the hash of its stored config for the stale check. */
export type LoadedAlert = AlertView & {baseHash: string};

/** One device page as the server gave it: the device, the hash of its c4_device automation, and its LED alerts. */
export interface Loaded {
    device: DeviceDetail;
    baseHash: string;
    alerts?: LoadedAlert[];
}

async function get<T>(path: string): Promise<T> {
    const res = await fetch(`api/${path}`, {cache: "no-store"});
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
    return body as T;
}

export const meta = signal<Meta | null>(null);
export const catalogue = signal<CatalogueJson | null>(null);
/** c4_kp_led_notify's inputs: what an LED alert can be set to. */
export const alertCatalogue = signal<CatalogueJson | null>(null);
export const devices = signal<DeviceSummary[] | null>(null);
export const previews = signal<Record<string, Preview>>({});
/** The Control4 devices Studio can't set up, and why (src/server/unsupported.ts). */
export const unsupported = signal<UnsupportedDevice[]>([]);
export const loadError = signal<string | null>(null);
/** The device pages opened so far, by device id. */
export const details = signal<Record<string, Loaded>>({});
/** Goes up each time the server says the devices or their automations changed. */
export const inventoryVersion = signal(0);
/** Whether the live events are connected (live mode only). */
export const liveConnected = signal(false);

export const remoteCatalogue = signal<RemoteCatalogueJson | null>(null);
export const remotes = signal<RemoteSummary[]>([]);
export const remotePreviews = signal<Record<string, {screen: ScreenLook}>>({});
/** The remote pages opened so far, by device id. */
export const remoteDetails = signal<Record<string, LoadedRemote>>({});

/** Loads the meta, the catalogues, the device list and the remotes; again for the lists on refresh. */
export async function loadAll(): Promise<void> {
    try {
        loadError.value = null;
        if (!meta.value || !catalogue.value || !remoteCatalogue.value || !alertCatalogue.value)
            [meta.value, catalogue.value, remoteCatalogue.value, alertCatalogue.value] = await Promise.all([
                get<Meta>("meta"),
                get<CatalogueJson>("catalogue"),
                get<RemoteCatalogueJson>("remote-catalogue"),
                get<CatalogueJson>("alert-catalogue"),
            ]);
        const [r, rr] = await Promise.all([
            get<{devices: DeviceSummary[]; previews: Record<string, Preview>; unsupported?: UnsupportedDevice[]}>("devices"),
            get<{remotes: RemoteSummary[]; previews: Record<string, {screen: ScreenLook}>}>("remotes"),
        ]);
        devices.value = r.devices;
        previews.value = r.previews;
        unsupported.value = r.unsupported ?? [];
        remotes.value = rr.remotes;
        remotePreviews.value = rr.previews;
    } catch (e) {
        loadError.value = (e as Error).message;
    }
}

/** One remote page, read now; the copy kept for opening it again is replaced. */
export async function loadRemote(id: string): Promise<LoadedRemote> {
    const r = await get<LoadedRemote>(`remotes/${id}`);
    remoteDetails.value = {...remoteDetails.value, [id]: r};
    return r;
}

/** Reads a remote page before it is opened (on hover or focus), so opening it is instant. */
export function prefetchRemote(id: string): void {
    if (remoteDetails.value[id] || prefetching.has(id)) return;
    prefetching.add(id);
    loadRemote(id)
        .catch(() => {})
        .finally(() => prefetching.delete(id));
}

/** One device page, read now; the copy kept for opening it again is replaced. */
export async function loadDevice(id: string): Promise<Loaded> {
    const asked = Date.now();
    const r = await get<Loaded>(`devices/${id}`);
    details.value = {...details.value, [id]: r};
    // its settings' states are as fresh as the page now, unless one changed since it was asked for
    const stale = (r.device.settings ?? []).filter((s) => (liveStates.value[s.entity]?.at ?? Number.POSITIVE_INFINITY) < asked);
    if (stale.length) {
        const next = {...liveStates.value};
        for (const s of stale) delete next[s.entity];
        liveStates.value = next;
    }
    return r;
}

const prefetching = new Set<string>();
/** Reads a device page before it is opened (on hover or focus), so opening it is instant. */
export function prefetchDevice(id: string): void {
    if (details.value[id] || prefetching.has(id)) return;
    prefetching.add(id);
    loadDevice(id)
        .catch(() => {})
        .finally(() => prefetching.delete(id));
}

/** An entity for the pickers. */
export interface EntityInfo {
    entity_id: string;
    name: string;
    state: string;
    brightness?: number;
    /** A media player's features: whether it can mute, for what a remote's Mute key would do. */
    supported_features?: number;
}

/** Every entity the pickers offer, loaded once (and again with loadEntities(true)). */
export const entities = signal<EntityInfo[] | null>(null);
let entitiesLoading: Promise<void> | undefined;
export function loadEntities(again = false): Promise<void> {
    if (entities.value && !again) return Promise.resolve();
    entitiesLoading ??= get<{entities: EntityInfo[]}>("entities")
        .then((r) => {
            entities.value = r.entities;
        })
        .finally(() => {
            entitiesLoading = undefined;
        });
    return entitiesLoading;
}

type LiveEvent =
    | {kind: "states"; states: Record<string, {state: string; brightness?: number} | null>; list: boolean}
    | {kind: "inventory"}
    | {kind: "press"; device: string; button: number; event: string}
    | {kind: "key"; device: string; button: string; event: string}
    | {kind: "z2m"};

/** The last button pressed on a wall device, as the live events said: which device, which button, when. */
export const lastPress = signal<{device: string; button: number; at: number} | null>(null);
/** The last key pressed on a remote: which remote, which key (by the remote's own name), when. */
export const lastKey = signal<{device: string; button: string; at: number} | null>(null);

let listRefresh: ReturnType<typeof setTimeout> | undefined;
/** Reads the list again soon (its previews' LEDs follow the states), once for a burst of changes. */
function refreshListSoon(ms = 1200) {
    clearTimeout(listRefresh);
    listRefresh = setTimeout(() => loadAll(), ms);
}

function applyStates(changed: Record<string, {state: string; brightness?: number} | null>, list: boolean) {
    if (entities.value) {
        const next = entities.value.slice();
        const index = new Map(next.map((e, i) => [e.entity_id, i]));
        for (const [id, s] of Object.entries(changed)) {
            const i = index.get(id);
            if (i === undefined || !s) continue;
            next[i] = {...next[i], state: s.state, brightness: s.brightness};
        }
        entities.value = next;
    }
    noteStates(Object.fromEntries(Object.entries(changed).flatMap(([e, s]) => (s ? [[e, s.state]] : []))));
    // only a change to an entity a c4_device automation names changes the list's drawings
    if (list) refreshListSoon();
}

/**
 * States the live events (or a setting's answer) gave since the page was read, and when: a device's own settings show
 * them over what the page was read with, so a change made in Home Assistant, by the device or by its automation shows.
 */
export const liveStates = signal<Record<string, {state: string; at: number}>>({});
function noteStates(states: Record<string, string>): void {
    if (Object.keys(states).length === 0) return;
    const at = Date.now();
    liveStates.value = {...liveStates.value, ...Object.fromEntries(Object.entries(states).map(([e, state]) => [e, {state, at}]))};
}

/** What setting one of a device's own settings answered: the state the device reported, and whether it is the value set. */
export type SettingAnswer = {ok: true; state: string | null; confirmed: boolean} | {ok: false; error: string};

/** Sets one of a device's own settings in Home Assistant, at once (no Save). */
export async function setSetting(id: string, entity: string, value: boolean | number | string): Promise<SettingAnswer> {
    const r = await post<{state: string | null; confirmed: boolean}>(`devices/${id}/setting`, {entity, value});
    if (!r.ok) return r;
    if (r.body.state !== null) noteStates({[entity]: r.body.state});
    return {ok: true, state: r.body.state, confirmed: r.body.confirmed};
}

/** Whether the live events were ever connected: what changed while they were down has to be read again. */
let connectedBefore = false;
/** Reads again what the live events would have told while they were down. */
function catchUp() {
    inventoryVersion.value++;
    refreshListSoon(200);
    loadGettingStartedSoon();
    if (entities.value) loadEntities(true).catch(() => {});
    if (z2m.value) loadZ2mSoon();
}

/**
 * Listens to the server's live events (live mode). The browser reconnects by itself when they drop, but gives up when
 * it is answered with an error, as it is while the add-on restarts: then this asks again.
 */
export function connectEvents(): void {
    if (typeof EventSource === "undefined") return;
    const source = new EventSource("api/events");
    source.onopen = () => {
        liveConnected.value = true;
        if (connectedBefore) catchUp();
        connectedBefore = true;
    };
    source.onerror = () => {
        liveConnected.value = false;
        if (source.readyState === EventSource.CLOSED) setTimeout(connectEvents, 3000);
    };
    source.onmessage = (ev) => {
        const e = JSON.parse(ev.data) as LiveEvent;
        if (e.kind === "states") applyStates(e.states, e.list);
        else if (e.kind === "press") lastPress.value = {device: e.device, button: e.button, at: Date.now()};
        else if (e.kind === "key") lastKey.value = {device: e.device, button: e.button, at: Date.now()};
        else if (e.kind === "z2m") {
            loadZ2mSoon();
            loadGettingStartedSoon();
        } else {
            inventoryVersion.value++;
            refreshListSoon(200);
            loadGettingStartedSoon();
        }
    };
}

/** What a save answered; a move's also says which older automations it turned off, and which it couldn't; removing an alert, whether it deleted it. */
export type SaveAnswer =
    | {ok: true; id: string; created: boolean; baseHash: string; turnedOff?: string[]; stillOn?: {id: string; error: string}[]; deleted?: boolean}
    | {ok: false; status: number; error: string};

/** Asks the server to do something. No answer at all (the connection is down) is a failure like any other: whoever asked says so. */
async function post<T>(path: string, body: unknown): Promise<{ok: true; body: T} | {ok: false; status: number; error: string}> {
    try {
        const res = await fetch(`api/${path}`, {method: "POST", headers: {"Content-Type": "application/json", "X-C4S": "1"}, body: JSON.stringify(body)});
        const b = await res.json().catch(() => ({}));
        return res.ok ? {ok: true, body: b as T} : {ok: false, status: res.status, error: b.error ?? `HTTP ${res.status}`};
    } catch {
        return {ok: false, status: 0, error: "Studio didn't answer: check the connection, then try again."};
    }
}

/** Saves a set-up, and what the save answered. */
async function save(path: string, config: unknown, baseHash: string, turnOff?: string[]): Promise<SaveAnswer> {
    const r = await post<SaveAnswer & {ok: true}>(path, turnOff?.length ? {config, baseHash, turnOff} : {config, baseHash});
    return r.ok ? {...r.body, ok: true} : r;
}

/** Sets a KC120277's or KD120's keycaps in Zigbee2MQTT (its button_layout, numbered by keycap). */
export function setKeycaps(id: string, layout: string) {
    return post<{ok: true}>(`devices/${id}/keycaps`, {layout});
}

/** Sets a device's finish and engravings (kept by Studio); answers what was kept, or an error. */
export async function saveAppearance(id: string, look: Appearance): Promise<{ok: true; appearance: Appearance | null} | {ok: false; error: string}> {
    const r = await post<{appearance: Appearance | null}>(`devices/${id}/appearance`, look);
    if (!r.ok) return r;
    // the open page and the list draw it at once
    const d = details.value[id];
    if (d) details.value = {...details.value, [id]: {...d, device: {...d.device, appearance: r.body.appearance}}};
    refreshListSoon(100);
    return {ok: true, appearance: r.body.appearance};
}

/** Whether Home Assistant's c4_device blueprint is the one Studio was built with. */
export const blueprint = signal<BlueprintStatus | null>(null);
export async function loadBlueprint(): Promise<void> {
    try {
        blueprint.value = await get<BlueprintStatus>("blueprint");
    } catch {
        blueprint.value = null;
    }
}

/** Installs Studio's copy of the blueprint into Home Assistant (the old one is kept as a backup). */
export async function installBlueprint(): Promise<string | null> {
    const r = await post<BlueprintStatus>("blueprint/install", {});
    if (!r.ok) return r.error;
    blueprint.value = r.body;
    loadBlueprintCopies("c4_device");
    loadGettingStarted();
    return null;
}

/** Saves a device's set-up. */
export function saveDevice(id: string, config: DeviceConfig, baseHash: string, turnOff?: string[]): Promise<SaveAnswer> {
    return save(`devices/${id}/save`, config, baseHash, turnOff);
}

/** Saves an LED alert from a device's page: a new one (no id), or an edit of one on the device. */
export async function saveAlert(deviceId: string, body: {id?: string; alias: string; alert: LedAlert; baseHash: string}): Promise<SaveAnswer> {
    const r = await post<SaveAnswer & {ok: true}>(`devices/${deviceId}/alerts/save`, body);
    return r.ok ? {...r.body, ok: true} : r;
}

/** Takes an LED alert off a device: off this device only when it shows on others too, else its automation is deleted. */
export async function removeAlert(deviceId: string, alertId: string, baseHash: string): Promise<SaveAnswer> {
    const r = await post<SaveAnswer & {ok: true}>(`devices/${deviceId}/alerts/${encodeURIComponent(alertId)}/remove`, {baseHash});
    return r.ok ? {...r.body, ok: true} : r;
}

/** Whether Home Assistant's c4_kp_led_notify is the one Studio was built with (not readable: not there yet). */
export const alertBlueprint = signal<BlueprintStatus | null>(null);
export async function loadAlertBlueprint(): Promise<void> {
    try {
        alertBlueprint.value = await get<BlueprintStatus>("blueprints/c4_kp_led_notify");
    } catch {
        alertBlueprint.value = null;
    }
}

/** Installs Studio's copy of c4_kp_led_notify into Home Assistant (an older one is kept as a backup). */
export async function installAlertBlueprint(): Promise<string | null> {
    const r = await post<BlueprintStatus>("blueprints/c4_kp_led_notify/install", {});
    if (!r.ok) return r.error;
    alertBlueprint.value = r.body;
    loadBlueprintCopies("c4_kp_led_notify");
    loadGettingStarted();
    return null;
}

/**
 * What a device's buttons last did: its automation's runs that Home Assistant still has a trace of, newest first. Read
 * from Home Assistant each time (it keeps the last few; Studio keeps none).
 */
export function loadRuns(id: string): Promise<RecentRuns> {
    return get<RecentRuns>(`devices/${id}/runs`);
}

/** The automation's earlier set-ups that saves replaced, newest first. */
export async function loadBackups(id: string): Promise<{at: string; inputs: Record<string, unknown>}[]> {
    return (await get<{backups: {at: string; inputs: Record<string, unknown>}[]}>(`devices/${id}/backups`)).backups;
}

/** Saves a remote's set-up, its c4_remote automation; a move then turns off the older automations named in `turnOff`. */
export function saveRemote(id: string, config: RemoteConfig, baseHash: string, turnOff?: string[]): Promise<SaveAnswer> {
    return save(`remotes/${id}/save`, config, baseHash, turnOff);
}

/** A remote's older automations as one c4_remote set-up: what it would save, what doesn't move, what changes. */
export function loadMovePlan(id: string): Promise<MovePlan> {
    return get<MovePlan>(`remotes/${id}/move`);
}

/** A remote's c4_remote automation's earlier set-ups that saves replaced, newest first. */
export async function loadRemoteBackups(id: string): Promise<{at: string; inputs: Record<string, unknown>}[]> {
    return (await get<{backups: {at: string; inputs: Record<string, unknown>}[]}>(`remotes/${id}/backups`)).backups;
}

/** Whether Home Assistant's c4_remote blueprint is the one Studio was built with (not readable: not there yet). */
export const remoteBlueprint = signal<BlueprintStatus | null>(null);
export async function loadRemoteBlueprint(): Promise<void> {
    try {
        remoteBlueprint.value = await get<BlueprintStatus>("blueprints/c4_remote");
    } catch {
        remoteBlueprint.value = null;
    }
}

/** Installs Studio's copy of c4_remote into Home Assistant (an older one is kept as a backup). */
export async function installRemoteBlueprint(): Promise<string | null> {
    const r = await post<BlueprintStatus>("blueprints/c4_remote/install", {});
    if (!r.ok) return r.error;
    remoteBlueprint.value = r.body;
    loadBlueprintCopies("c4_remote");
    loadGettingStarted();
    return null;
}

/** The blueprints Studio installs, and where the page keeps what the check found for each. */
export const STUDIO_BLUEPRINTS: StudioBlueprint[] = ["c4_device", "c4_remote", "c4_kp_led_notify"];
const blueprintStatus = {c4_device: blueprint, c4_remote: remoteBlueprint, c4_kp_led_notify: alertBlueprint};

/** Each blueprint's earlier copies, newest first: what installs and put-backs replaced (the last 10). None until read. */
export const blueprintCopies = signal<Partial<Record<StudioBlueprint, BlueprintCopies>>>({});
/** Reads a blueprint's earlier copies again, or all three's. */
export async function loadBlueprintCopies(name?: StudioBlueprint): Promise<void> {
    await Promise.all(
        (name ? [name] : STUDIO_BLUEPRINTS).map(async (b) => {
            try {
                const copies = await get<BlueprintCopies>(`blueprints/${b}/backups`);
                blueprintCopies.value = {...blueprintCopies.value, [b]: copies};
            } catch {
                // the list stays as it was
            }
        }),
    );
}

/** Puts an earlier copy of a blueprint back into Home Assistant (the copy it replaces is kept, as an install's is). */
export async function putBackBlueprint(name: StudioBlueprint, at: string): Promise<string | null> {
    const r = await post<BlueprintStatus>(`blueprints/${name}/put-back`, {at});
    if (r.ok) blueprintStatus[name].value = r.body;
    // whether it went or not, the list says what Studio has now
    await loadBlueprintCopies(name);
    loadGettingStarted();
    return r.ok ? null : r.error;
}

/** A select input's label for a value (`toggle` -> "Toggle the targets as one group"). */
export function optionLabel(input: CatalogueInput | undefined, value: unknown): string {
    const options = (input?.selector.options ?? []) as (string | {label: string; value: string})[];
    for (const o of options) if (typeof o === "string" ? o === value : o.value === value) return typeof o === "string" ? o : o.label;
    return value === undefined || value === null ? "—" : String(value);
}

export type {Catalogue};

/** The Zigbee2MQTT page: each instance, the control4-z2m release it runs, the releases on offer, the last update. */
export const z2m = signal<Overview | null>(null);
export const z2mError = signal<string | null>(null);
export async function loadZ2m(): Promise<void> {
    try {
        z2m.value = await get<Overview>("z2m");
        z2mError.value = null;
    } catch (e) {
        z2mError.value = (e as Error).message;
    }
}
let z2mRefresh: ReturnType<typeof setTimeout> | undefined;
/** Reads the Zigbee2MQTT page again soon, once for a burst of changes (an update sends many). */
function loadZ2mSoon() {
    clearTimeout(z2mRefresh);
    z2mRefresh = setTimeout(() => loadZ2m(), 300);
}

/** Starts putting control4-z2m `tag` on the instances at `bases` (one without it gets a first install). */
export async function startZ2mUpdate(tag: string, bases: string[]): Promise<string | null> {
    const r = await post<{job: JobView}>("z2m/update", {tag, bases});
    if (!r.ok) return r.error;
    await loadZ2m();
    return null;
}

/** Installs Studio's copy of one of its blueprints into Home Assistant (another copy there is kept). */
export function installStudioBlueprint(name: StudioBlueprint): Promise<string | null> {
    return name === "c4_device" ? installBlueprint() : name === "c4_remote" ? installRemoteBlueprint() : installAlertBlueprint();
}

/** Getting started: what is in place and what to do next, as steps (src/model/getting-started.ts). Null until read. */
export const gettingStarted = signal<GettingStarted | null>(null);
/** Whether the steps have been asked for and answered, or couldn't be. */
export const startAsked = signal(false);
let startAsks = 0;
/** Reads the steps again. They follow the house: an install, an update and a change to the devices each read them again. */
export async function loadGettingStarted(): Promise<void> {
    const ask = ++startAsks;
    try {
        const g = await get<GettingStarted>("getting-started");
        // an answer that comes after a later one's is older news
        if (ask === startAsks) gettingStarted.value = g;
    } catch {
        // the steps stay as they were: the list's own banner says when Home Assistant can't be read
    }
    startAsked.value = true;
}
let startRefresh: ReturnType<typeof setTimeout> | undefined;
/** Reads the steps again soon, once for a burst of changes. */
function loadGettingStartedSoon() {
    clearTimeout(startRefresh);
    startRefresh = setTimeout(() => loadGettingStarted(), 400);
}

/** What the server puts in a problem report (src/server/report.ts): read each time Report a problem opens. */
export function loadReport(): Promise<ServerReport> {
    return get<ServerReport>("report");
}

/** Test this device: who the device is, and the names its report must not show (src/server/device-test.ts). */
export function loadDeviceTest(id: string): Promise<WhoItIs> {
    return get<WhoItIs>(`devices/${id}/test`);
}

/** Asks a device under test one read-only question, and what it answered (none, when it didn't in time). */
export function askDevice(id: string, question: string) {
    return post<Answer>(`devices/${id}/test/ask`, {question});
}

/** Listens to a device under test while its button is pressed: what it sent. */
export function listenToDevice(id: string, button: number, gesture: Gesture) {
    return post<{heard: Heard[]; ms: number}>(`devices/${id}/test/listen`, {button, gesture});
}
