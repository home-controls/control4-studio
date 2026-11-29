/**
 * What a device's buttons control, and whether it is on right now: the live state the drawings and the button list
 * show next to the LEDs. A button's loads are its Targets, a Scene's lights, or for the Room modes every button's
 * Targets and the Room extras (as c4_device's Room modes read them); a button with no Targets on a dimmer, switch, fan
 * or outlet, the load the device drives itself (its own light, switch or fan). Pure: the states come from Home Assistant.
 */

import type {ButtonConfig, DeviceConfig} from "./device-config";
import type {EntityState} from "./led-preview";
import type {DeviceKind} from "./profiles";

/** What a button's loads are doing now. */
export interface LoadState {
    /** How many of its loads are on, and how many it has (unavailable ones count as neither on nor off). */
    on: number;
    total: number;
    /** How many of its loads Home Assistant can't reach. */
    unavailable: number;
    /** The one load's brightness in percent, when it is a single dimmable light that is on. */
    level?: number;
    /** In a few words: "On · 45%", "Off", "2 of 3 on", "Unavailable". */
    text: string;
    /** The one load's name, when there is one (deviceLoad). */
    name?: string;
}

const ON_STATES = new Set(["on", "open", "playing", "home", "heat", "cool", "heat_cool", "auto"]);
const GONE = new Set(["unavailable", "unknown"]);

/** The entities a button turns on and off; `own` is what the device drives itself, for a button with no Targets. */
export function loadsOf(b: ButtonConfig, config: DeviceConfig, own: string[] = []): string[] {
    if (b.mode === "room_off" || b.mode === "room_master") return [...new Set([...config.buttons.flatMap((x) => x.targets), ...config.roomExtra])];
    if (b.mode === "scene" && b.tap.kind === "scene") return b.tap.lights.map((l) => l.entity);
    return b.targets.length ? b.targets : own;
}

/** A light's brightness (0-255) as a percentage, or undefined when it has none. */
function percent(s: EntityState | undefined): number | undefined {
    const b = s?.attributes?.brightness;
    return typeof b === "number" && Number.isFinite(b) ? Math.max(1, Math.round(b / 2.55)) : undefined;
}

/** What the entities in `loads` are doing now; null when there are none. */
export function loadState(loads: string[], states: Readonly<Record<string, EntityState>>): LoadState | null {
    if (loads.length === 0) return null;
    let on = 0;
    let unavailable = 0;
    for (const e of loads) {
        const s = states[e]?.state;
        if (s === undefined || GONE.has(s)) unavailable++;
        else if (ON_STATES.has(s)) on++;
    }
    const total = loads.length;
    const level = total === 1 && on === 1 ? percent(states[loads[0]]) : undefined;
    let text: string;
    if (unavailable === total) text = "Unavailable";
    else if (total === 1) text = on ? (level !== undefined ? `On · ${level}%` : "On") : "Off";
    else if (on === 0) text = "All off";
    else if (on === total) text = "All on";
    else text = `${on} of ${total} on`;
    return {on, total, unavailable, ...(level !== undefined ? {level} : {}), text};
}

/** What button `b`'s loads are doing now; null when it controls nothing. */
export function buttonLoad(b: ButtonConfig, config: DeviceConfig, states: Readonly<Record<string, EntityState>>, own: string[] = []): LoadState | null {
    return loadState(loadsOf(b, config, own), states);
}

const MODE_VERB: Record<string, string> = {
    toggle: "Toggles",
    on: "Turns on",
    off: "Turns off",
    brighten: "Brightens",
    dim: "Dims",
};

/** A list of names in a few words: "Kitchen", "Kitchen and Hall", "Kitchen + 2 more". */
export function namesText(names: string[]): string {
    if (names.length <= 1) return names[0] ?? "";
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names[0]} + ${names.length - 1} more`;
}

/** Whether a button has nothing set: no Targets, LED watches or actions of any kind. */
const blank = (b: ButtonConfig) =>
    b.targets.length === 0 && b.watch.length === 0 && b.led.length === 0 && [b.tap, b.double, b.triple, b.quad].every((a) => a.kind === "none");

/**
 * What a tap on button `b` does, in plain words: "Toggles Kitchen", "Room off", "Scene: 3 lights". With no Targets, a
 * paddle half may still drive the load wired to it (a Zigbee2MQTT setting the automation doesn't name), so it says so;
 * "Not set up" is only for a button with nothing set at all.
 */
export function tapText(b: ButtonConfig, nameOf: (entity: string) => string, kind?: DeviceKind, own: string[] = []): string {
    if (b.mode === "room_off") return "Turns the room off";
    if (b.mode === "room_master") return "Room master: off, or all on";
    if (b.mode === "scene") {
        const n = b.tap.kind === "scene" ? b.tap.lights.length : 0;
        return n ? `Scene: ${n} light${n === 1 ? "" : "s"}` : "Scene, with no lights yet";
    }
    if (b.tap.kind !== "none") return "Runs its own tap action";
    if (b.targets.length === 0 && own.length) return `Its own load: ${namesText(own.map(nameOf))}`;
    if (b.targets.length === 0) return kind === "paddle" ? "Its own load only (no Targets)" : blank(b) ? "Not set up" : "No Targets";
    return `${MODE_VERB[b.mode] ?? "Controls"} ${namesText(b.targets.map(nameOf))}`;
}

/**
 * The whole device at a glance, for the device list: everything its buttons control and the load it drives itself
 * (`own`), how much of it is on, and the one load's name when there is one.
 */
export function deviceLoad(
    config: DeviceConfig,
    states: Readonly<Record<string, EntityState>>,
    nameOf: (entity: string) => string,
    own: string[] = [],
): LoadState | null {
    const targets = config.buttons.flatMap((b) => (b.mode === "room_off" || b.mode === "room_master" ? [] : loadsOf(b, config)));
    const loads = [...new Set([...own, ...targets])];
    const s = loadState(loads, states);
    return s && loads.length === 1 ? {...s, name: nameOf(loads[0])} : s;
}
