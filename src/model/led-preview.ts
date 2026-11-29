/**
 * What a button's LED shows, by day or by night, for the entity states the editor last read: a preview for the
 * drawing, not c4_device's own rules. It follows the main ones (LED watches over Targets, "any" or "all" of several
 * entities, a Scene Active when its lights are in their state and within 2 points of their level, the Room modes,
 * the day and night colours and brightness) and leaves out the rest (LED follow, Night Dim, pressed and fault
 * colours).
 */

import type {ButtonConfig, DeviceConfig} from "./device-config";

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
}

const ON_STATES = new Set(["on", "open", "playing", "home", "heat", "cool", "heat_cool", "auto"]);

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** Whether button `b` counts as on, from the states in `states`. */
export function ledIsOn(b: ButtonConfig, config: DeviceConfig, states: Readonly<Record<string, EntityState>>): boolean {
    const isOn = (e: string) => ON_STATES.has(states[e]?.state ?? "");
    if (b.watch.length === 0 && b.mode === "scene") {
        if (b.tap.kind !== "scene") return false;
        return b.tap.lights.every((l) => {
            const s = states[l.entity];
            if (s?.state !== l.state) return false;
            const want = l.brightness ?? (l.brightness_pct !== undefined ? l.brightness_pct * 2.55 : undefined);
            if (want === undefined || l.state !== "on" || !l.entity.startsWith("light.")) return true;
            return Math.abs(num(s.attributes?.brightness, Number.NaN) - want) <= 5.1;
        });
    }
    let watched = b.watch.length ? b.watch : b.targets;
    if (b.watch.length === 0 && (b.mode === "room_off" || b.mode === "room_master"))
        watched = [...new Set([...config.buttons.flatMap((x) => x.targets), ...config.roomExtra])];
    if (watched.length === 0) return false;
    return config.settings.led_match === "all" ? watched.every(isOn) : watched.some(isOn);
}

/** A night colour input's value that means "the day colour" (the night colours' default). */
export const SAME_AS_DAY = "(same as day)";

/** What button `b`'s LED shows by day, or by night (when Night is on in the automation). */
export function ledLook(b: ButtonConfig, config: DeviceConfig, states: Readonly<Record<string, EntityState>>, night: boolean): LedLook {
    const on = ledIsOn(b, config, states);
    const s = config.settings;
    if (night && s.night_enabled === true) {
        const colour = on ? b.nightOn : b.nightOff;
        return {on, colour: colour === SAME_AS_DAY ? (on ? b.on : b.off) : colour, brightness: num(s.night_brightness, 10)};
    }
    return {on, colour: on ? b.on : b.off, brightness: on ? num(s.led_on_brightness, 75) : num(s.led_off_brightness, 15)};
}
