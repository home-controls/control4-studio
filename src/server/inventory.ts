/**
 * The add-on's view of the house, from one snapshot of Home Assistant: every Control4 device c4_device takes, with
 * its area, its c4_device automation (if any) and its events entity, and one device in full for the editor. Pure: the
 * snapshot comes from Home Assistant (ha.ts) or the demo (demo.ts).
 */

import {type AlertNow, shownAlert, shownWords} from "../model/alert-preview";
import type {Appearance} from "../model/appearance";
import type {Catalogue} from "../model/catalogue";
import {type DeviceConfig, type Inputs, readConfig, sceneProblems} from "../model/device-config";
import {type DeviceHealth, healthProblems} from "../model/device-health";
import {type DeviceMove, planDeviceMove} from "../model/device-move";
import type {DeviceSetting} from "../model/device-settings";
import {buttonAt, type Cap, capsOf, type Numbering, numberingOf, parsePositions, sharedNumbers} from "../model/keycaps";
import {readAlert} from "../model/led-alert";
import {type EntityState, nightFollows} from "../model/led-preview";
import {deviceLoad, type LoadState, usesOwnLoad} from "../model/live-state";
import {type DeviceRefs, hearsButtons, type OtherAutomation, type OtherUse, usesOf} from "../model/other-automations";
import {backlightOf, type DrawnButton, drawnButtons} from "../model/preview";
import {HALVES_HAVE_BEHAVIOUR, HAS_KEYCAPS, KEEPS_OWN_LOAD, keypadButtons, POSITIONS_HAVE_BEHAVIOUR, type Profile, profileOf} from "../model/profiles";
import {OLDER_REMOTE_BLUEPRINTS} from "../model/remote-migration";
import {deviceSettings} from "./device-settings";
import {healthOf} from "./health";

/** A device registry entry, as `config/device_registry/list` gives it (the fields used here). */
export interface DeviceEntry {
    id: string;
    name: string | null;
    name_by_user: string | null;
    model: string | null;
    model_id: string | null;
    manufacturer: string | null;
    area_id: string | null;
    identifiers: [string, string][];
    /** Its network connections: ZHA, for one, gives a Zigbee device's IEEE as ["zigbee", "00:0f:ff:…"]. */
    connections?: [string, string][];
}

/** An area registry entry. */
export interface AreaEntry {
    area_id: string;
    name: string;
}

/** An entity registry entry (the fields used here). */
export interface EntityEntry {
    entity_id: string;
    device_id: string | null;
    unique_id: string;
    platform: string;
    disabled_by: string | null;
    /** "config" or "diagnostic" for a setting or reading (Zigbee2MQTT exposes some settings as switches); else none. */
    entity_category?: string | null;
    /** The name it was given in Home Assistant; null while it has its integration's (original_name). */
    name?: string | null;
    /** Its integration's name for it ("Turn-on fade"), without the device's. */
    original_name?: string | null;
}

/** A DIM1-Z's "Paddle controls local load" switch, as Zigbee2MQTT names it in Home Assistant. */
const LOCAL_CONTROL = /_(switch_)?paddle_local_control(_zigbee2mqtt)?$/;
/** An APD120's, FPD120's or SW120277's per-half "button behaviour" select (event_only, load_on, load_off, toggle, momentary). */
const behaviourOf = (half: "top" | "bottom") => new RegExp(`_${half}_button_behaviou?r(_zigbee2mqtt)?$`);
/** A KD120's button behaviour select for the button at `position` from the top (any position, unless given). */
const positionBehaviourOf = (position: number | "[1-7]" = "[1-7]") => new RegExp(`_button_position_${position}_behaviou?r(_zigbee2mqtt)?$`);
const POSITIONS = [1, 2, 3, 4, 5, 6, 7];

/** The domains a wall device's own load is in: a dimmer's light, a switch's or outlet's switch, a fan. */
const OWN_LOAD = /^(light|switch|fan)\./;

/** Whether a device's entity is a load it drives itself: an enabled light, switch or fan that is not a setting or a reading. */
const isOwnLoad = (e: EntityEntry) => !e.disabled_by && !e.entity_category && OWN_LOAD.test(e.entity_id);

/** The loads a device drives itself, as Home Assistant has them. A keypad drives none. In entity id order. */
export function ownLoads(snap: HaSnapshot, deviceId: string): string[] {
    return snap.entities
        .filter((e) => e.device_id === deviceId && isOwnLoad(e))
        .map((e) => e.entity_id)
        .sort();
}

/**
 * Every Control4 device's own loads and paddle settings ("Paddle controls local load", button behaviour): a change to
 * one changes the device list's live state.
 */
export function control4OwnLoads(snap: HaSnapshot): Set<string> {
    const c4 = new Set(snap.devices.filter((d) => profileOf(d.model_id)).map((d) => d.id));
    const settings = snap.entities.filter(
        (e) =>
            e.device_id &&
            c4.has(e.device_id) &&
            [LOCAL_CONTROL, behaviourOf("top"), behaviourOf("bottom"), positionBehaviourOf()].some((re) => re.test(e.unique_id)),
    );
    return new Set([...[...c4].flatMap((id) => ownLoads(snap, id)), ...settings.map((e) => e.entity_id)]);
}

/**
 * Each button's own loads, before its setting is read: a paddle half or a fan key the device's own load, an outlet's
 * receptacle its own switch when there is one per receptacle (else both), a keypad's key none (a KD120's its load).
 */
function ownLoadsByButton(profile: Profile, labels: string[], own: string[]): string[][] {
    if ((profile.kind === "keypad" && !POSITIONS_HAVE_BEHAVIOUR.has(profile.model)) || own.length === 0) return labels.map(() => []);
    if (profile.kind === "outlet" && own.length === labels.length) return own.map((e) => [e]);
    return labels.map(() => own);
}

/**
 * Whether each paddle half drives the device's own load, read the way the c4_device blueprint reads it (drives_load):
 * a DIM1-Z's halves follow its "Paddle controls local load" switch; an APD120's, FPD120's or SW120277's halves each
 * drive the load unless their button behaviour select reads event_only, and one the device doesn't have yet counts as
 * its factory load_on / load_off. Not driving it, the paddle only reports taps: the switch is a pseudo 3-way's far end or a keypad,
 * and its load (often smart bulbs kept powered, or nothing) isn't what it switches. A KD120's buttons each follow the
 * select of their position from the top (factory toggle), found from its keycaps; one that isn't fitted drives nothing. Null where Home Assistant can't say
 * (a DIM1-Z without the switch, or a setting unavailable) and for other models.
 */
export function paddleDrives(snap: HaSnapshot, deviceId: string, model: string, buttons: number): (boolean | null)[] {
    const mine = snap.entities.filter((e) => e.device_id === deviceId && !e.disabled_by);
    /** A setting's state: undefined when the device has no such entity, null when it is unavailable. */
    const stateOf = (re: RegExp) => {
        const e = mine.find((x) => re.test(x.unique_id) || re.test(x.entity_id));
        if (!e) return undefined;
        const s = snap.states[e.entity_id]?.state;
        return s === undefined || s === "unavailable" || s === "unknown" ? null : s;
    };
    const per = (fn: (i: number) => boolean | null) => Array.from({length: buttons}, (_, i) => fn(i));
    if (HALVES_HAVE_BEHAVIOUR.has(model)) {
        const halves = (["top", "bottom"] as const).map((h) => stateOf(behaviourOf(h)));
        return per((i) => {
            if (i > 1) return null;
            const s = halves[i];
            return s === undefined ? true : s === null ? null : s !== "event_only";
        });
    }
    if (POSITIONS_HAVE_BEHAVIOUR.has(model)) {
        const device = snap.devices.find((d) => d.id === deviceId);
        const keycaps = keycapsOf(snap, device ? ieeeOf(device) : null);
        const set = parsePositions(keycaps.layout);
        // a layout still being learned numbers as slots (control4-z2m's KC layout())
        const numbering = !set && keycaps.numbering === "fitted" ? "slots" : keycaps.numbering;
        const behaviour = POSITIONS.map((p) => stateOf(positionBehaviourOf(p)));
        const fitted = set ?? POSITIONS.filter((p) => behaviour[p - 1] !== undefined);
        return per((i) => {
            const at = fitted.filter((p) => buttonAt(p, fitted, numbering) === i + 1);
            if (!at.length) return fitted.length ? false : null;
            const all = at.map((p) => behaviour[p - 1]).map((s) => (s === undefined ? true : s === null ? null : s !== "event_only"));
            // two positions with one number (pairs numbering) that differ: it can't be told
            return all.every((x) => x === all[0]) ? all[0] : null;
        });
    }
    if (model === "C4-DIM1-Z") {
        const local = stateOf(LOCAL_CONTROL);
        return per(() => (local === undefined || local === null ? null : local === "on"));
    }
    return per(() => null);
}

/**
 * Each button's own load as it really is: a half whose setting says it drives the load gets it, one whose setting says
 * it doesn't gets none, and where there is no setting the own load counts only while no button has Targets
 * (usesOwnLoad: with Targets the device is a pseudo 3-way or a keypad).
 */
function resolvedOwn(byButton: string[][], drives: (boolean | null)[], config: DeviceConfig): string[][] {
    const fallback = usesOwnLoad(config);
    return byButton.map((own, i) => (drives[i] === true ? own : drives[i] === false ? [] : fallback ? own : []));
}

/** The other Control4 devices whose automations work a light this one's Targets or own load are: a 3-way's partners. */
function sharedWith(snap: HaSnapshot, catalogue: Catalogue, me: DeviceSummary, mine: Set<string>): {id: string; name: string}[] {
    if (mine.size === 0) return [];
    return listDevices(snap).flatMap((d) => {
        if (d.id === me.id || !d.automation) return [];
        const inputs = snap.automations.find((a) => a.id === d.automation?.id)?.inputs;
        if (!inputs) return [];
        const theirs = readConfig(inputs, catalogue).buttons.flatMap((b) => [
            ...b.targets,
            ...(b.tap.kind === "scene" ? b.tap.lights.map((l) => l.entity) : []),
        ]);
        return theirs.some((e) => mine.has(e)) ? [{id: d.id, name: d.name}] : [];
    });
}

/** An automation that uses the c4_device blueprint (or c4_kp_led_notify, for an LED alert), with its stored config. */
export interface C4Automation {
    /** Its config id (`c4_device_<slug>`). */
    id: string;
    entity_id: string | null;
    alias: string;
    /** Whether it is on. */
    enabled: boolean;
    /** The blueprint path, as `use_blueprint.path` has it. */
    path: string;
    inputs: Inputs;
}

/** The remote blueprints: c4_remote, and the eight older ones (one automation each per purpose). */
export const REMOTE_BLUEPRINTS = ["c4_remote", ...OLDER_REMOTE_BLUEPRINTS] as const;
export type RemoteBlueprint = (typeof REMOTE_BLUEPRINTS)[number];

/** Which remote blueprint a path is (`control4-z2m/c4_remote.yaml` is c4_remote), or undefined for any other. */
export function remoteBlueprintOf(path: string): RemoteBlueprint | undefined {
    const m = /(?:^|\/)([a-z0-9_]+)\.yaml$/.exec(path);
    return m && (REMOTE_BLUEPRINTS as readonly string[]).includes(m[1]) ? (m[1] as RemoteBlueprint) : undefined;
}

/** The input that picks the remote, in each remote blueprint (all but the menu dispatcher call it `remote`). */
export function remoteInputOf(blueprint: RemoteBlueprint): string {
    return blueprint === "c4_sr260_menu_dispatcher" ? "sr260_device" : "remote";
}

/** An automation that uses one of the remote blueprints, with its stored config. */
export interface RemoteAutomation extends C4Automation {
    blueprint: RemoteBlueprint;
}

/** What the add-on reads from Home Assistant. */
export interface HaSnapshot {
    devices: DeviceEntry[];
    areas: AreaEntry[];
    entities: EntityEntry[];
    states: Record<string, EntityState>;
    automations: C4Automation[];
    /** The automations that use c4_remote or one of the older remote blueprints. */
    remoteAutomations: RemoteAutomation[];
    /** The LED alerts: the automations that use c4_kp_led_notify (src/server/led-alerts.ts). */
    ledAlerts: C4Automation[];
    /** Every automation's config id, c4_device or not (a new automation's id must be none of them). */
    automationIds: string[];
    /** Every other automation (not c4_device's or a remote blueprint's), with its config: where else a device is used. */
    others: OtherAutomation[];
    /** Each Zigbee2MQTT device's options and its instance's base topic, by IEEE (from `<base>/bridge/info`). */
    z2m: Record<string, {base: string; options: Record<string, unknown>}>;
}

/** A KC120277's or KD120's keycaps as Zigbee2MQTT's options give them. */
export interface Keycaps {
    /** The Zigbee2MQTT instance's base topic. */
    base: string | null;
    /** Its `button_layout`, as written ("1, 3, 5"); null when not set. */
    layout: string | null;
    numbering: Numbering;
    /** The caps the layout makes; null when it is not set or no kit makes it. */
    caps: Cap[] | null;
    /** Button numbers two caps share (pairs numbering), which c4_device can't tell apart. */
    shared: number[];
    /** Button numbers above 6, which c4_device has no inputs for. */
    beyond: number[];
}

/** One Control4 device in the device list. */
export interface DeviceSummary {
    id: string;
    name: string;
    area: string | null;
    model: string;
    modelName: string;
    ieee: string | null;
    automation: {id: string; entityId: string | null; alias: string; enabled: boolean} | null;
    /** Its Control4 events entity (control4-z2m's ADR 0005), which c4_device hears its buttons through. */
    eventsEntity: string | null;
    /** What stops c4_device from working with it, and what is wrong with the device itself (offline, battery low), in plain words. */
    problems: string[];
    /** The device itself: offline, last seen, link quality, battery, as far as Zigbee2MQTT says (device-health.ts). */
    health: DeviceHealth;
}

/** One button of a device, as the editor shows it. */
export interface ButtonView {
    /** Button number, 1-6. */
    number: number;
    /** What it is called on the device. */
    label: string;
    problems: string[];
}

/** One device in full: its summary, profile, buttons and automation, and the entities the automation names. */
export interface DeviceDetail extends DeviceSummary {
    profile: Profile;
    buttons: ButtonView[];
    /** Its automation's inputs as the editor shows them; the blueprint's defaults when it has none. */
    config: DeviceConfig;
    /** Every entity its automation names, with its friendly name and state. */
    entities: Record<string, {name: string; state: string; attributes: Record<string, unknown>}>;
    /** A KC120277's or KD120's keycaps; undefined for other models. */
    keycaps?: Keycaps;
    /** Its finish and engravings as Studio keeps them; null when none are set. */
    appearance: Appearance | null;
    /** Each button's own load as it really is (its paddle setting read), by Button order. */
    ownLoads: string[][];
    /** Whether each paddle half drives the device's own load (paddleDrives); null where there is no setting. */
    paddle: (boolean | null)[];
    /** Other Control4 devices working a light this one works: a 3-way's partners. */
    sharedWith: {id: string; name: string}[];
    /** Its own settings, the config entities Zigbee2MQTT exposes for it, which the page sets live (device-settings.ts). */
    settings: DeviceSetting[];
    /** The other automations that use it: ones that hear its buttons, set or flash its LEDs, or name it. */
    others: OtherUse[];
    /** What of its set-up in other automations its c4_device automation can take over (device-move.ts); null when none. */
    move: DeviceMove | null;
}

/** Whether a blueprint path is c4_device's (`control4/c4_device.yaml`, `c4_device.yaml`, ...). */
export function isC4DevicePath(path: string): boolean {
    return /(^|\/)c4_device\.yaml$/.test(path);
}

/** A Zigbee2MQTT device's IEEE, from its zigbee2mqtt_<ieee> identifier; null for any other device. */
export const ieeeOf = (d: DeviceEntry) =>
    d.identifiers
        .find(([domain, id]) => domain === "mqtt" && /^zigbee2mqtt_0x[0-9a-f]{16}$/i.test(id))?.[1]
        .slice("zigbee2mqtt_".length)
        .toLowerCase() ?? null;

/** A Control4 device's events entity (control4-z2m's ADR 0005), which the blueprints hear it through; null when it has none. */
export function eventsEntityOf(snap: HaSnapshot, deviceId: string, ieee: string | null): string | null {
    return (
        snap.entities.find(
            (e) => e.device_id === deviceId && !e.disabled_by && e.entity_id.startsWith("event.") && ieee && e.unique_id === `${ieee}_control4_event`,
        )?.entity_id ?? null
    );
}

/** What a device without its events entity needs, in plain words. */
export const NO_EVENTS = "No Control4 events entity: update the control4-z2m extension, with Zigbee2MQTT's Home Assistant integration on.";

/** Every Control4 device c4_device takes, sorted by area then name. */
export function listDevices(snap: HaSnapshot): DeviceSummary[] {
    const areas = new Map(snap.areas.map((a) => [a.area_id, a.name]));
    const out: DeviceSummary[] = [];
    for (const d of snap.devices) {
        const profile = profileOf(d.model_id);
        if (!profile) continue;
        const ieee = ieeeOf(d);
        const events = eventsEntityOf(snap, d.id, ieee);
        const mine = snap.automations.filter((a) => a.inputs.c4_device === d.id);
        const a = mine[0];
        const health = healthOf(snap, d.id);
        const problems: string[] = healthProblems(health);
        if (!events) problems.push(NO_EVENTS);
        if (mine.length > 1) problems.push(`${mine.length} c4_device automations use this device; buttons run each of them.`);
        out.push({
            id: d.id,
            name: d.name_by_user || d.name || profile.model,
            area: (d.area_id && areas.get(d.area_id)) || null,
            model: profile.model,
            modelName: profile.name,
            ieee,
            automation: a ? {id: a.id, entityId: a.entity_id, alias: a.alias, enabled: a.enabled} : null,
            eventsEntity: events,
            problems,
            health,
        });
    }
    const key = (s: DeviceSummary) => `${s.area ?? "￿"}\u0000${s.name}`.toLowerCase();
    return out.sort((x, y) => key(x).localeCompare(key(y)));
}

/** Every entity id an automation's inputs name, in any text (targets, watches, actions, templates). */
export function namedEntities(inputs: Inputs): string[] {
    const found = new Set<string>();
    const walk = (x: unknown) => {
        if (typeof x === "string") for (const m of x.matchAll(/\b[a-z_]+\.[a-z0-9_]+\b/g)) found.add(m[0]);
        else if (Array.isArray(x)) x.forEach(walk);
        else if (x && typeof x === "object") Object.values(x).forEach(walk);
    };
    walk(inputs);
    return [...found];
}

/** A device's profile, its automation's inputs (or none), the editor's model of them, and its buttons' names. */
function setupOf(snap: HaSnapshot, summary: DeviceSummary, catalogue: Catalogue) {
    const profile = profileOf(summary.model) as Profile;
    const inputs = snap.automations.find((a) => a.id === summary.automation?.id)?.inputs ?? {c4_device: summary.id};
    const config = readConfig(inputs, catalogue);
    const used = Object.keys(inputs).flatMap((k) => {
        const m = /^b([1-6])_/.exec(k);
        return m ? [Number(m[1])] : [];
    });
    const keycaps = HAS_KEYCAPS.has(summary.model) ? keycapsOf(snap, summary.ieee) : undefined;
    // with the keycaps known, the buttons are the caps' numbers c4_device has inputs for
    const capped = keycaps?.caps ? [...new Set(keycaps.caps.map((c) => c.button))].filter((n) => n >= 1 && n <= 6).sort((a, b) => a - b) : undefined;
    const labels = capped
        ? Array.from({length: Math.max(...capped)}, (_, i) => `Button ${i + 1}`)
        : profile.kind === "keypad"
          ? keypadButtons(profile, used)
          : profile.buttons;
    const own = ownLoads(snap, summary.id);
    const drives = paddleDrives(snap, summary.id, summary.model, labels.length);
    return {profile, inputs, config, labels, keycaps, own, drives, ownByButton: resolvedOwn(ownLoadsByButton(profile, labels, own), drives, config)};
}

/** A KC120277's or KD120's keycaps from its Zigbee2MQTT options. */
export function keycapsOf(snap: HaSnapshot, ieee: string | null): Keycaps {
    const entry = ieee ? snap.z2m[ieee] : undefined;
    const raw = entry?.options.button_layout;
    const positions = parsePositions(raw);
    const numbering = numberingOf(entry?.options.button_numbering);
    const caps = positions ? (capsOf(positions, numbering) ?? null) : null;
    return {
        base: entry?.base ?? null,
        layout: raw === undefined || raw === null || raw === "" ? null : String(raw),
        numbering,
        caps,
        shared: caps ? sharedNumbers(caps) : [],
        beyond: caps ? [...new Set(caps.map((c) => c.button))].filter((n) => n > 6) : [],
    };
}

/** What a device's drawing shows in the device list. */
export interface DevicePreview {
    buttons: DrawnButton[];
    backlight: number | null;
    caps: Cap[] | null;
    /** Its finish's name, when one is set in Studio. */
    finish: string | null;
    /** What its buttons control, at a glance; null when it controls nothing (or has no automation). */
    load: LoadState | null;
    /** Whether other automations still set up part of it (a move into Studio, or advice on what doesn't move). */
    elsewhere: boolean;
    /** The LED alert it shows now, in words (shownWords); null when it shows none. */
    alert: string | null;
}

/**
 * What each device's drawing shows now, from its saved automation, the states and its look: for the device list. By
 * day, or at night while the entity its Night follows names is on; with the LED alert it shows, when `alertCatalogue`
 * (c4_kp_led_notify's inputs) is given.
 */
export function devicePreviews(
    snap: HaSnapshot,
    catalogue: Catalogue,
    looks: Readonly<Record<string, Appearance>> = {},
    alertCatalogue?: Catalogue,
): Record<string, DevicePreview> {
    const nameOf = (e: string) => String(snap.states[e]?.attributes?.friendly_name ?? e);
    const out: Record<string, DevicePreview> = {};
    const house = houseOf(snap);
    const alerts: AlertNow[] = alertCatalogue
        ? snap.ledAlerts.map((a) => ({alias: a.alias, enabled: a.enabled, alert: readAlert(a.inputs, alertCatalogue)}))
        : [];
    for (const summary of house.devices) {
        const {profile, config, labels, keycaps, own, drives, ownByButton} = setupOf(snap, summary, catalogue);
        const look = looks[summary.id];
        const night = nightFollows(config, snap.states) === true;
        const alert = profile.leds
            ? shownAlert(
                  alerts.filter((a) => a.alert.devices.includes(summary.id)),
                  snap.states,
                  summary.model,
              )
            : null;
        out[summary.id] = {
            buttons: drawnButtons({
                profile,
                labels,
                config,
                states: snap.states,
                night,
                nameOf,
                engravings: look?.engravings,
                own: ownByButton,
                paddle: drives,
                alert,
            }),
            backlight: backlightOf(summary.model, config, snap.states, night),
            caps: keycaps?.caps ?? null,
            finish: look?.finish ?? null,
            // its own load shows even before it is set up (no automation: no Targets), unless its paddle doesn't drive it
            load: deviceLoad(config, snap.states, nameOf, ownByButton),
            elsewhere: elsewhereOf(snap, house, summary, catalogue, {config, labels, own, drives}).move !== null,
            alert: alert && shownWords(alert, labels),
        };
    }
    return out;
}

/** Every Control4 device, and what names each in an automation's config: read once for all of them. */
interface House {
    devices: DeviceSummary[];
    refs: ReadonlyMap<string, Omit<DeviceRefs, "buttons">>;
    /** The own loads c4_device automations keep on (keep_load_on), where they can: the automation on, the paddle not driving it. */
    keptOn: ReadonlySet<string>;
    /** Each Zigbee2MQTT device's and group's lights, by its name in topics and its IEEE address, lower case. */
    zigbeeLights: ReadonlyMap<string, readonly string[]>;
}

/**
 * The house for elsewhereOf. A device is named by its id, IEEE, events entity, and its entities other than its own loads
 * (many automations work a light without having anything to do with the switch).
 */
function houseOf(snap: HaSnapshot): House {
    const devices = listDevices(snap);
    const entities = new Map<string, EntityEntry[]>(devices.map((d) => [d.id, []]));
    for (const e of snap.entities) if (e.device_id) entities.get(e.device_id)?.push(e);
    const refs = new Map(
        devices.map((d) => [
            d.id,
            {id: d.id, ieee: d.ieee, eventsEntity: d.eventsEntity, entities: (entities.get(d.id) ?? []).filter((e) => !isOwnLoad(e)).map((e) => e.entity_id)},
        ]),
    );
    const keeps = (d: DeviceSummary) =>
        KEEPS_OWN_LOAD.has(d.model) &&
        snap.automations.some((a) => a.enabled && a.inputs.c4_device === d.id && a.inputs.keep_load_on === true) &&
        // a KD120 has up to 7 positions, a paddle two halves
        paddleDrives(snap, d.id, d.model, POSITIONS_HAVE_BEHAVIOUR.has(d.model) ? POSITIONS.length : 2).every((x) => x === false);
    const keptOn = new Set(devices.filter(keeps).flatMap((d) => ownLoads(snap, d.id)));
    const lights = new Map<string, string[]>();
    for (const e of snap.entities)
        if (e.device_id && e.entity_id.startsWith("light.") && !e.disabled_by) lights.set(e.device_id, [...(lights.get(e.device_id) ?? []), e.entity_id]);
    const zigbeeLights = new Map<string, readonly string[]>();
    for (const d of snap.devices) {
        const mine = d.identifiers.some(([domain, id]) => domain === "mqtt" && id.startsWith("zigbee2mqtt_")) ? lights.get(d.id) : undefined;
        // its name in Home Assistant, until it is given another there, is its name in Zigbee2MQTT
        for (const name of mine ? [d.name, ieeeOf(d)] : []) if (name && mine) zigbeeLights.set(name.toLowerCase(), mine);
    }
    return {devices, refs, keptOn, zigbeeLights};
}

/** The lights a topic a command is sent on works: `<base>/<name or IEEE>/set`, where either may have slashes of its own. */
function topicLights(lights: House["zigbeeLights"], topic: string): readonly string[] {
    const parts = topic
        .toLowerCase()
        .replace(/\/set(?:\/.*)?$/, "")
        .split("/");
    // one of a device's own endpoints (`.../<name>/l1/set`) is the device's
    for (const path of [parts, parts.slice(0, -1)])
        for (let i = 1; i < path.length; i++) {
            const found = lights.get(path.slice(i).join("/"));
            if (found) return found;
        }
    return [];
}

/**
 * What other automations do with a device: the ones that use it (other-automations.ts), and what of that its c4_device
 * automation can take over (device-move.ts; null when nothing). For its page, and for the device list's filter.
 */
function elsewhereOf(
    snap: HaSnapshot,
    house: House,
    summary: DeviceSummary,
    catalogue: Catalogue,
    s: {config: DeviceConfig; labels: string[]; own: string[]; drives: (boolean | null)[]},
): {others: OtherUse[]; move: DeviceMove | null} {
    const named = (id: string) => ({...(house.refs.get(id) as Omit<DeviceRefs, "buttons">), buttons: s.labels.length});
    const refs = named(summary.id);
    const others = usesOf(refs, snap.others);
    // the other Control4 devices whose buttons an automation also hears: one device's move must not turn it off
    const alsoHeard = (entityId: string) => {
        const a = snap.others.find((x) => x.entityId === entityId);
        return a ? house.devices.filter((d) => d.id !== summary.id && hearsButtons(a.config, named(d.id))).map((d) => d.name) : [];
    };
    const move = planDeviceMove({
        uses: others,
        others: snap.others,
        config: s.config,
        labels: s.labels,
        ownLoads: s.own,
        paddle: s.drives,
        keptOn: house.keptOn,
        refs,
        runs: summary.automation?.enabled ?? true,
        keepsLoad: KEEPS_OWN_LOAD.has(summary.model),
        topicLights: (topic) => topicLights(house.zigbeeLights, topic),
        alsoHeard,
        has: (key) => catalogue.inputs.has(key),
    });
    return {others, move};
}

/** One device in full, or undefined when it is not a Control4 device c4_device takes. */
export function deviceDetail(snap: HaSnapshot, id: string, catalogue: Catalogue, look: Appearance | null = null): DeviceDetail | undefined {
    const house = houseOf(snap);
    const summary = house.devices.find((d) => d.id === id);
    if (!summary || !profileOf(summary.model)) return undefined;
    const {profile, inputs, config, labels, keycaps, own, drives, ownByButton} = setupOf(snap, summary, catalogue);
    const buttons = labels.map((label, i) => ({number: i + 1, label, problems: sceneProblems(config.buttons[i])}));
    const entities: DeviceDetail["entities"] = {};
    for (const e of [...namedEntities(inputs), ...own]) {
        const s = snap.states[e];
        if (s) entities[e] = {name: String(s.attributes?.friendly_name ?? e), state: s.state, attributes: s.attributes ?? {}};
    }
    const worked = new Set([...config.buttons.flatMap((b) => b.targets), ...own]);
    // its own loads are left out: many automations work a light without having anything to do with the switch
    const {others, move} = elsewhereOf(snap, house, summary, catalogue, {config, labels, own, drives});
    return {
        ...summary,
        profile,
        buttons,
        config,
        entities,
        ownLoads: ownByButton,
        paddle: drives,
        sharedWith: sharedWith(snap, catalogue, summary, worked),
        // what its automation writes is marked only while the automation is on
        settings: deviceSettings(snap, summary.id, summary.name, summary.automation?.enabled ? config.settings : null),
        others,
        move,
        ...(keycaps ? {keycaps} : {}),
        appearance: look,
    };
}
