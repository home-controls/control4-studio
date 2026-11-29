/**
 * The add-on's view of the house, from one snapshot of Home Assistant: every Control4 device c4_device takes, with
 * its area, its c4_device automation (if any) and its events entity, and one device in full for the editor. Pure: the
 * snapshot comes from Home Assistant (ha.ts) or the demo (demo.ts).
 */

import type {Appearance} from "../model/appearance";
import type {Catalogue} from "../model/catalogue";
import {type DeviceConfig, type Inputs, readConfig, sceneProblems} from "../model/device-config";
import {type Cap, capsOf, type Numbering, numberingOf, parsePositions, sharedNumbers} from "../model/keycaps";
import type {EntityState} from "../model/led-preview";
import {deviceLoad, type LoadState} from "../model/live-state";
import {backlightOf, type DrawnButton, drawnButtons} from "../model/preview";
import {keypadButtons, type Profile, profileOf} from "../model/profiles";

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
}

/** The domains a wall device's own load is in: a dimmer's light, a switch's or outlet's switch, a fan. */
const OWN_LOAD = /^(light|switch|fan)\./;

/**
 * The loads a device drives itself, as Home Assistant has them: its light, switch and fan entities that are enabled and
 * are not a setting or a reading. A keypad drives none. In entity id order.
 */
export function ownLoads(snap: HaSnapshot, deviceId: string): string[] {
    return snap.entities
        .filter((e) => e.device_id === deviceId && !e.disabled_by && !e.entity_category && OWN_LOAD.test(e.entity_id))
        .map((e) => e.entity_id)
        .sort();
}

/** Every Control4 device's own loads: a change to one changes the device list's live state. */
export function control4OwnLoads(snap: HaSnapshot): Set<string> {
    return new Set(snap.devices.filter((d) => profileOf(d.model_id)).flatMap((d) => ownLoads(snap, d.id)));
}

/**
 * Each button's own loads, for a button with no Targets: a paddle half or a fan key the device's own load, an outlet's
 * receptacle its own switch when there is one per receptacle (else both), a keypad's key none.
 */
function ownLoadsByButton(profile: Profile, labels: string[], own: string[]): string[][] {
    if (profile.kind === "keypad" || own.length === 0) return labels.map(() => []);
    if (profile.kind === "outlet" && own.length === labels.length) return own.map((e) => [e]);
    return labels.map(() => own);
}

/** An automation that uses the c4_device blueprint, with its stored config. */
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

/** What the add-on reads from Home Assistant. */
export interface HaSnapshot {
    devices: DeviceEntry[];
    areas: AreaEntry[];
    entities: EntityEntry[];
    states: Record<string, EntityState>;
    automations: C4Automation[];
    /** Every automation's config id, c4_device or not (a new automation's id must be none of them). */
    automationIds: string[];
    /** Each Zigbee2MQTT device's options and its instance's base topic, by IEEE (from `<base>/bridge/info`). */
    z2m: Record<string, {base: string; options: Record<string, unknown>}>;
}

/** A KC120277's keycaps as Zigbee2MQTT's options give them. */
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
    /** What stops c4_device from working with it, in plain words. */
    problems: string[];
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
    /** A KC120277's keycaps; undefined for other models. */
    keycaps?: Keycaps;
    /** Its finish and engravings as Studio keeps them; null when none are set. */
    appearance: Appearance | null;
    /** Each button's own loads (ownLoads), by Button order: what it drives with no Targets. */
    ownLoads: string[][];
}

/** Whether a blueprint path is c4_device's (`control4/c4_device.yaml`, `c4_device.yaml`, ...). */
export function isC4DevicePath(path: string): boolean {
    return /(^|\/)c4_device\.yaml$/.test(path);
}

const ieeeOf = (d: DeviceEntry) =>
    d.identifiers
        .find(([domain, id]) => domain === "mqtt" && /^zigbee2mqtt_0x[0-9a-f]{16}$/i.test(id))?.[1]
        .slice("zigbee2mqtt_".length)
        .toLowerCase() ?? null;

/** Every Control4 device c4_device takes, sorted by area then name. */
export function listDevices(snap: HaSnapshot): DeviceSummary[] {
    const areas = new Map(snap.areas.map((a) => [a.area_id, a.name]));
    const out: DeviceSummary[] = [];
    for (const d of snap.devices) {
        const profile = profileOf(d.model_id);
        if (!profile) continue;
        const ieee = ieeeOf(d);
        const events =
            snap.entities.find(
                (e) => e.device_id === d.id && !e.disabled_by && e.entity_id.startsWith("event.") && ieee && e.unique_id === `${ieee}_control4_event`,
            )?.entity_id ?? null;
        const mine = snap.automations.filter((a) => a.inputs.c4_device === d.id);
        const a = mine[0];
        const problems: string[] = [];
        if (!events) problems.push("No Control4 events entity: update the control4-z2m extension, with Zigbee2MQTT's Home Assistant integration on.");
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
        });
    }
    const key = (s: DeviceSummary) => `${s.area ?? "￿"}\u0000${s.name}`.toLowerCase();
    return out.sort((x, y) => key(x).localeCompare(key(y)));
}

/** Every entity id an automation's inputs name, in any text (targets, watches, actions, templates). */
function namedEntities(inputs: Inputs): string[] {
    const found = new Set<string>();
    const walk = (x: unknown) => {
        if (typeof x === "string") for (const m of x.matchAll(/\b[a-z_]+\.[a-z0-9_]+\b/g)) found.add(m[0]);
        else if (Array.isArray(x)) x.forEach(walk);
        else if (x && typeof x === "object") Object.values(x).forEach(walk);
    };
    walk(inputs);
    return [...found];
}

/** One device in full, or undefined when it is not a Control4 device c4_device takes. */
/** A device's profile, its automation's inputs (or none), the editor's model of them, and its buttons' names. */
function setupOf(snap: HaSnapshot, summary: DeviceSummary, catalogue: Catalogue) {
    const profile = profileOf(summary.model) as Profile;
    const inputs = snap.automations.find((a) => a.id === summary.automation?.id)?.inputs ?? {c4_device: summary.id};
    const config = readConfig(inputs, catalogue);
    const used = Object.keys(inputs).flatMap((k) => {
        const m = /^b([1-6])_/.exec(k);
        return m ? [Number(m[1])] : [];
    });
    const keycaps = summary.model === "C4-KC120277" ? keycapsOf(snap, summary.ieee) : undefined;
    // with the keycaps known, the buttons are the caps' numbers c4_device has inputs for
    const capped = keycaps?.caps ? [...new Set(keycaps.caps.map((c) => c.button))].filter((n) => n >= 1 && n <= 6).sort((a, b) => a - b) : undefined;
    const labels = capped
        ? Array.from({length: Math.max(...capped)}, (_, i) => `Button ${i + 1}`)
        : profile.kind === "keypad"
          ? keypadButtons(profile, used)
          : profile.buttons;
    const own = ownLoads(snap, summary.id);
    return {profile, inputs, config, labels, keycaps, own, ownByButton: ownLoadsByButton(profile, labels, own)};
}

/** A KC120277's keycaps from its Zigbee2MQTT options. */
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
}

/** What each device's drawing shows by day, from its saved automation, the states now and its look: for the device list. */
export function devicePreviews(snap: HaSnapshot, catalogue: Catalogue, looks: Readonly<Record<string, Appearance>> = {}): Record<string, DevicePreview> {
    const nameOf = (e: string) => String(snap.states[e]?.attributes?.friendly_name ?? e);
    const out: Record<string, DevicePreview> = {};
    for (const summary of listDevices(snap)) {
        const {profile, config, labels, keycaps, own, ownByButton} = setupOf(snap, summary, catalogue);
        const look = looks[summary.id];
        out[summary.id] = {
            buttons: drawnButtons({profile, labels, config, states: snap.states, night: false, nameOf, engravings: look?.engravings, own: ownByButton}),
            backlight: backlightOf(summary.model, config, false),
            caps: keycaps?.caps ?? null,
            finish: look?.finish ?? null,
            // its own load shows even before it is set up (no automation: no Targets): that is what the device drives
            load: deviceLoad(config, snap.states, nameOf, own),
        };
    }
    return out;
}

export function deviceDetail(snap: HaSnapshot, id: string, catalogue: Catalogue, look: Appearance | null = null): DeviceDetail | undefined {
    const summary = listDevices(snap).find((d) => d.id === id);
    if (!summary || !profileOf(summary.model)) return undefined;
    const {profile, inputs, config, labels, keycaps, own, ownByButton} = setupOf(snap, summary, catalogue);
    const buttons = labels.map((label, i) => ({number: i + 1, label, problems: sceneProblems(config.buttons[i])}));
    const entities: DeviceDetail["entities"] = {};
    for (const e of [...namedEntities(inputs), ...own]) {
        const s = snap.states[e];
        if (s) entities[e] = {name: String(s.attributes?.friendly_name ?? e), state: s.state, attributes: s.attributes ?? {}};
    }
    return {...summary, profile, buttons, config, entities, ownLoads: ownByButton, ...(keycaps ? {keycaps} : {}), appearance: look};
}
