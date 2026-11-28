/**
 * The add-on's view of the house, from one snapshot of Home Assistant: every Control4 device c4_device takes, with
 * its area, its c4_device automation (if any) and its events entity, and one device in full for the editor. Pure: the
 * snapshot comes from Home Assistant (ha.ts) or the demo (demo.ts).
 */

import type {Catalogue} from "../model/catalogue";
import {type DeviceConfig, type Inputs, readConfig, sceneProblems} from "../model/device-config";
import type {EntityState} from "../model/led-preview";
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
    const labels = profile.kind === "keypad" ? keypadButtons(profile, used) : profile.buttons;
    return {profile, inputs, config, labels};
}

/** What each device's drawing shows by day, from its saved automation and the states now: for the device list. */
export function devicePreviews(snap: HaSnapshot, catalogue: Catalogue): Record<string, {buttons: DrawnButton[]; backlight: number | null}> {
    const nameOf = (e: string) => String(snap.states[e]?.attributes?.friendly_name ?? e);
    const out: Record<string, {buttons: DrawnButton[]; backlight: number | null}> = {};
    for (const summary of listDevices(snap)) {
        const {profile, config, labels} = setupOf(snap, summary, catalogue);
        out[summary.id] = {
            buttons: drawnButtons({profile, labels, config, states: snap.states, night: false, nameOf}),
            backlight: backlightOf(summary.model, config, false),
        };
    }
    return out;
}

export function deviceDetail(snap: HaSnapshot, id: string, catalogue: Catalogue): DeviceDetail | undefined {
    const summary = listDevices(snap).find((d) => d.id === id);
    if (!summary || !profileOf(summary.model)) return undefined;
    const {profile, inputs, config, labels} = setupOf(snap, summary, catalogue);
    const buttons = labels.map((label, i) => ({number: i + 1, label, problems: sceneProblems(config.buttons[i])}));
    const entities: DeviceDetail["entities"] = {};
    for (const e of namedEntities(inputs)) {
        const s = snap.states[e];
        if (s) entities[e] = {name: String(s.attributes?.friendly_name ?? e), state: s.state, attributes: s.attributes ?? {}};
    }
    return {...summary, profile, buttons, config, entities};
}
