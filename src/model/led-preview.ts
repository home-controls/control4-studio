/**
 * What a button's LED shows, by day or by night, for the entity states the editor last read: c4_device's LED rules,
 * copied for the drawing. The blueprint has the rules; each one copied here has a row in test/led-preview.test.ts that
 * renders the blueprint for the same case and compares, so the copy can't drift.
 *
 * Copied: which LEDs c4_device paints (a button with Targets, LED watches or a Scene); LED watches over Targets, and
 * the whole room for the Room modes; on from "any" or "all" of them; a Scene Active when its lights are in their state
 * and within 2 points of their level; the Fault colour (something it watches is unavailable, unknown or gone, or a
 * Scene's set-up is wrong); LED follow; and the night look, which applies only with a night colour set, and only once
 * the room lights are off when that is asked for.
 *
 * Left out: the pressed colour (it shows only while a finger is on the button), Other LEDs (a button that lights other
 * LEDs than its own), and a room's own Night Mode switch, which Studio doesn't read (pick Night to see its look). An
 * LED alert that is showing is drawn over this (alert-preview.ts).
 */

import {type ButtonConfig, type DeviceConfig, writeAction} from "./device-config";

/** An entity's state and attributes, as Home Assistant reports them. */
export interface EntityState {
    state: string;
    attributes?: Record<string, unknown>;
}

/** What one LED shows. */
export interface LedLook {
    /** Whether the entities it shows are on (a Scene: Active). */
    on: boolean;
    /** The colour's name from c4_device's palette. */
    colour: string;
    /** Brightness, 0-100. */
    brightness: number;
    /** It shows the Fault colour: something it watches can't be reached, or its Scene's set-up is wrong. */
    fault?: true;
}

type States = Readonly<Record<string, EntityState>>;

/** The states c4_device counts as on (its on_states); a number above 0 counts too. */
const ON_STATES = new Set([
    "on",
    "open",
    "opening",
    "closing",
    "unlocked",
    "unlocking",
    "playing",
    "buffering",
    "home",
    "heat",
    "cool",
    "heat_cool",
    "auto",
    "dry",
    "fan_only",
    "armed_home",
    "armed_away",
    "armed_night",
    "armed_vacation",
    "armed_custom_bypass",
    "triggered",
    "pending",
    "arming",
    "cleaning",
    "active",
]);
/** The states that mean a watched entity can't be reached; one Home Assistant doesn't have reads as unknown. */
const GONE = new Set(["unavailable", "unknown"]);

/** A night colour input's value that means "the day colour" (the night colours' default). */
export const SAME_AS_DAY = "(same as day)";
/** The Fault colour's value that shows no Fault colour. */
const TREAT_AS_OFF = "Treat as off";

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isNumber = (text: string) => /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(text);
/** A value as a number, as a template's float filter reads it. */
const float = (v: unknown, fallback = 0): number => {
    const n = typeof v === "number" ? v : typeof v === "string" && isNumber(v) ? Number(v) : Number.NaN;
    return Number.isFinite(n) ? n : fallback;
};
/** A value as a whole number, as a template's int filter reads it. */
const int = (v: unknown, fallback = 0): number => Math.trunc(float(v, fallback));
const stateOf = (states: States, entity: string) => states[entity]?.state ?? "unknown";
const isOn = (states: States, entity: string) => states[entity]?.state === "on";

/** Every button's Targets and the Room extras: what the Room modes act on (c4_device's room_all). */
function roomAll(config: DeviceConfig): string[] {
    return [...new Set([...config.buttons.flatMap((b) => b.targets), ...config.roomExtra])];
}

/** What a button's LED watches: its LED watches, else the whole room for a Room mode, else its Targets. */
function watchedBy(b: ButtonConfig, config: DeviceConfig): string[] {
    if (b.watch.length) return b.watch;
    return b.mode === "room_off" || b.mode === "room_master" ? roomAll(config) : b.targets;
}

/**
 * A Scene button's set-up, read as c4_device reads it: whether it is wrong (no single scene.apply, other lights than
 * Targets, a light with no state), which is a Fault, and whether the Scene is Active: every light in its state, a
 * light that is on within 2 points (5.1 of 255) of its level.
 */
function sceneNow(b: ButtonConfig, states: States): {wrong: boolean; active: boolean} {
    const action = writeAction(b.tap);
    const step = Array.isArray(action) && action.length === 1 && isRecord(action[0]) ? action[0] : {};
    const data = isRecord(step.data) ? step.data : {};
    const lights = ("action" in step ? step.action : step.service) === "scene.apply" && isRecord(data.entities) ? data.entities : {};
    const named = Object.keys(lights).sort();
    let wrong = named.length === 0 || JSON.stringify(named) !== JSON.stringify([...new Set(b.targets)].sort());
    let active = true;
    for (const [entity, spec] of Object.entries(lights)) {
        const light = isRecord(spec) ? spec : {state: spec};
        // YAML reads an unquoted on / off as a boolean, as scene.apply allows
        const state = light.state === true ? "on" : light.state === false ? "off" : light.state;
        if (state === null || state === undefined) wrong = true;
        const level = light.brightness != null ? light.brightness : light.brightness_pct != null ? float(light.brightness_pct) * 2.55 : null;
        const now = states[entity]?.attributes?.brightness ?? null;
        const offLevel = level !== null && state === "on" && entity.startsWith("light.") && (now === null || Math.abs(float(now) - float(level)) > 5.1);
        if (stateOf(states, entity) !== String(state) || offLevel) active = false;
    }
    return {wrong, active: active && !wrong};
}

/**
 * Whether the night look applies (c4_device's is_night), given whether it is night: `night` is true in the hours
 * between Night starts and Night ends, while Night follows' entity is on, or while the room's own Night Mode is on.
 * It applies only with Use a night look on, and, with Only once the room lights are off, while every room light is
 * off (Room lights, else every button's Targets and the Room extras).
 */
export function nightLook(config: DeviceConfig, states: States, night: boolean): boolean {
    const s = config.settings;
    if (!night || s.night_enabled !== true) return false;
    if (s.night_needs_dark === false) return true;
    const lights = Array.isArray(s.room_lights) && s.room_lights.length ? s.room_lights.map(String) : roomAll(config);
    return !lights.some((e) => isOn(states, e));
}

/**
 * Whether it is night by Night follows' entity: true while it is on, false while it isn't, and undefined when Night
 * follows names none, so the clock decides (Night starts to Night ends).
 */
export function nightFollows(config: DeviceConfig, states: States): boolean | undefined {
    const entity = config.settings.night_entity;
    return typeof entity === "string" && entity !== "" ? isOn(states, entity) : undefined;
}

/**
 * What button `b`'s LED shows by day, or at night (`night`, as nightLook takes it), as c4_device paints it; null for
 * an LED it doesn't paint: a button with no Targets, no LED watches and no Scene.
 */
export function ledLook(b: ButtonConfig, config: DeviceConfig, states: States, night: boolean): LedLook | null {
    const watched = watchedBy(b, config);
    const scene = b.mode === "scene" && b.watch.length === 0;
    if (watched.length === 0 && !scene) return null;
    const s = config.settings;
    const now = watched.map((e) => stateOf(states, e));
    let fault = now.some((st) => GONE.has(st));
    let on: boolean;
    if (scene) {
        const sc = sceneNow(b, states);
        fault ||= sc.wrong;
        on = sc.active;
    } else {
        const lit = now.filter((st) => ON_STATES.has(st) || (isNumber(st) && Number(st) > 0)).length;
        on = (s.led_match ?? "any") === "any" ? lit > 0 : lit === now.length;
    }
    // a night colour, once set, wins over everything, the Fault colour too
    const nightColour = on ? b.nightOn : b.nightOff;
    if (nightLook(config, states, night) && nightColour !== SAME_AS_DAY) return {on, colour: nightColour, brightness: int(s.night_brightness ?? 10)};
    const onBrightness = int(s.led_on_brightness ?? 75);
    const faultColour = String(s.fault_colour ?? "Red");
    if (fault && faultColour !== TREAT_AS_OFF) return {on, colour: faultColour, brightness: onBrightness, fault: true};
    if (!on) return {on, colour: b.off, brightness: int(s.led_off_brightness ?? 15)};
    if (s.led_follow !== true) return {on, colour: b.on, brightness: onBrightness};
    // LED follow: the brightest of what it watches that is on (one with no brightness counts as 100 %), never below 5 %
    const levels = watched
        .filter((e) => isOn(states, e))
        .map((e) => {
            const v = states[e]?.attributes?.brightness;
            return v === null || v === undefined ? 100 : Math.round(float(v, 255) / 2.55);
        });
    return {on, colour: b.on, brightness: Math.max(levels.length ? Math.max(...levels) : 100, 5)};
}
