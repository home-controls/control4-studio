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
    /** Each load: its name and what it is doing ("On · 45%", "Off", "Unavailable"), for "1 of 2 on" to say which. */
    parts: LoadPart[];
}

/** One load of a LoadState. */
export interface LoadPart {
    name: string;
    on: boolean;
    text: string;
}

const ON_STATES = new Set(["on", "open", "playing", "home", "heat", "cool", "heat_cool", "auto"]);
const GONE = new Set(["unavailable", "unknown"]);
/** Whether an entity that Home Assistant can reach is on. A media player is unless it is off, paused or idle too: so c4_device counts it. */
const isOn = (entity: string, state: string) => (entity.startsWith("media_player.") ? state !== "off" : ON_STATES.has(state));

/**
 * The entities a button turns on and off: its Targets (a Scene's lights, the Room modes' every Target and Room extra),
 * and `own`, the load the device drives itself when this button's paddle drives it (the server resolves that).
 */
export function loadsOf(b: ButtonConfig, config: DeviceConfig, own: readonly string[] = []): string[] {
    if (b.mode === "room_off" || b.mode === "room_master") return [...new Set([...config.buttons.flatMap((x) => x.targets), ...config.roomExtra])];
    if (b.mode === "scene" && b.tap.kind === "scene") return [...new Set([...b.tap.lights.map((l) => l.entity), ...own])];
    return [...new Set([...b.targets, ...own])];
}

/** A light's brightness (0-255) as a percentage, or undefined when it has none. */
function percent(s: EntityState | undefined): number | undefined {
    const b = s?.attributes?.brightness;
    return typeof b === "number" && Number.isFinite(b) ? Math.max(1, Math.round(b / 2.55)) : undefined;
}

/** What one entity is doing: "On · 45%", "On", "Off" or "Unavailable". */
function partOf(entity: string, states: Readonly<Record<string, EntityState>>, nameOf: (entity: string) => string): LoadPart & {gone: boolean; level?: number} {
    const s = states[entity];
    const gone = s === undefined || GONE.has(s.state);
    const on = !gone && isOn(entity, s.state);
    const level = on ? percent(s) : undefined;
    const text = gone ? "Unavailable" : on ? (level !== undefined ? `On · ${level}%` : "On") : "Off";
    return {name: nameOf(entity), on, text, gone, ...(level !== undefined ? {level} : {})};
}

/** What the entities in `loads` are doing now; null when there are none. `nameOf` names each part. */
export function loadState(loads: string[], states: Readonly<Record<string, EntityState>>, nameOf: (entity: string) => string = (e) => e): LoadState | null {
    if (loads.length === 0) return null;
    const all = loads.map((e) => partOf(e, states, nameOf));
    const on = all.filter((p) => p.on).length;
    const unavailable = all.filter((p) => p.gone).length;
    const total = loads.length;
    const level = total === 1 ? all[0].level : undefined;
    let text: string;
    if (unavailable === total) text = "Unavailable";
    else if (total === 1) text = all[0].text;
    else if (on === 0) text = "All off";
    else if (on === total) text = "All on";
    else text = `${on} of ${total} on`;
    const parts = all.map(({name, on: lit, text: t}) => ({name, on: lit, text: t}));
    return {on, total, unavailable, ...(level !== undefined ? {level} : {}), text, parts};
}

/** What button `b`'s loads are doing now; null when it controls nothing. */
export function buttonLoad(
    b: ButtonConfig,
    config: DeviceConfig,
    states: Readonly<Record<string, EntityState>>,
    own: readonly string[] = [],
    nameOf?: (entity: string) => string,
): LoadState | null {
    return loadState(loadsOf(b, config, own), states, nameOf);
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

/** Whether a button has nothing set: no Targets, LED watches, actions of any kind or Room Night Mode. */
const blank = (b: ButtonConfig) =>
    b.targets.length === 0 &&
    b.watch.length === 0 &&
    b.led.length === 0 &&
    [b.tap, b.double, b.triple, b.quad].every((a) => a.kind === "none") &&
    (b.roomNight ?? "none") === "none";

/**
 * What a tap on button `b` does, in plain words: "Toggles Kitchen", "Room off", "Scene: 3 lights". With no Targets, a
 * paddle half may still drive the load wired to it (a Zigbee2MQTT setting the automation doesn't name), so it says so;
 * "Not set up" is only for a button with nothing set at all.
 */
export function tapText(b: ButtonConfig, nameOf: (entity: string) => string, kind?: DeviceKind, own: readonly string[] = []): string {
    if (b.mode === "room_off") return "Turns the room off";
    if (b.mode === "room_master") return "Room master: off, or all on";
    if (b.mode === "scene") {
        const n = b.tap.kind === "scene" ? b.tap.lights.length : 0;
        return n ? `Scene: ${n} light${n === 1 ? "" : "s"}` : "Scene, with no lights yet";
    }
    if (b.tap.kind !== "none") return own.length ? "Its own load, and its own tap action" : "Runs its own tap action";
    if (b.targets.length === 0 && own.length) return `Its own load: ${namesText(own.map(nameOf))}`;
    if (b.targets.length === 0) return kind === "paddle" ? "Its own load only (no Targets)" : blank(b) ? "Not set up" : "No Targets";
    const verb = `${MODE_VERB[b.mode] ?? "Controls"} ${namesText(b.targets.map(nameOf))}`;
    return own.length ? `${verb}, and its own load` : verb;
}

/**
 * Whether the device is driving its own load: none of its buttons has Targets, Scene lights or Room extras. A switch
 * with Targets is a pseudo 3-way (its paddle works a light another switch drives) or a keypad, and its own load, often
 * wired to nothing, is beside the point.
 */
export function usesOwnLoad(config: DeviceConfig): boolean {
    return config.roomExtra.length === 0 && config.buttons.every((b) => loadsOf(b, config).length === 0);
}

/**
 * The whole device at a glance, for the device list: what its buttons control, each with its own load where its paddle
 * drives it (`own`, by Button order, as the server resolves it), how much of it is on, and the one load's name.
 */
export function deviceLoad(
    config: DeviceConfig,
    states: Readonly<Record<string, EntityState>>,
    nameOf: (entity: string) => string,
    own: readonly (readonly string[])[] = [],
): LoadState | null {
    const loads = [
        ...new Set(config.buttons.flatMap((b, i) => (b.mode === "room_off" || b.mode === "room_master" ? (own[i] ?? []) : loadsOf(b, config, own[i])))),
    ];
    const s = loadState(loads, states, nameOf);
    return s && loads.length === 1 ? {...s, name: nameOf(loads[0])} : s;
}
