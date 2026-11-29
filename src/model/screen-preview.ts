/**
 * What a remote's screen shows, for the states the editor last read: line 1 (the room), line 2 (the player's app) and
 * an SR260's text colour, worked out as c4_remote works them out (its screen variables), for the drawing. By day the
 * colour follows the player and the alerts; by night it dims to the night level, as it does while the Dark entity is
 * on. Pure: the states and the area names come from Home Assistant.
 */

import type {EntityState} from "./led-preview";
import type {RemoteProfile} from "./profiles";
import {entityOf} from "./remote-config";

/** What the screen shows. */
export interface ScreenLook {
    line1: string;
    /** Line 2: the player's app, "" while it is off; null when c4_remote leaves line 2 alone (Show app is off). */
    line2: string | null;
    /** An SR260's text colour: what c4_remote sends, and what the remote shows of it (its 3-3-2 bit steps); null on an SR250. */
    colour: {sent: string; shown: string} | null;
}

const OFF = new Set(["off", "standby", "unavailable", "unknown"]);
const ALERT = new Set(["on", "open", "unlocked"]);
const GONE = new Set(["", "unknown", "unavailable"]);

/** Python's round() to a whole number: half to even, as Home Assistant's round filter does. */
function roundHalfEven(x: number): number {
    const floor = Math.floor(x);
    const diff = x - floor;
    return diff > 0.5 ? floor + 1 : diff < 0.5 ? floor : floor % 2 === 0 ? floor : floor + 1;
}

/** The first `n` characters of text, as Python slices a string (by character, not UTF-16 unit), stripped. */
const cut = (text: string, n: number) => [...text].slice(0, Math.max(0, n)).join("").trim();

const hex = (rgb: number[]) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

/** A colour input's value as [r, g, b]; white when it isn't one. */
function rgbOf(value: unknown): number[] {
    return Array.isArray(value) && value.length === 3 && value.every((c) => typeof c === "number") ? value : [255, 255, 255];
}

/**
 * What the remote shows of a colour: the byte it stores (red and green 3 bits, blue 2), each step spread over 0-255 as
 * the extension reads it back (#006600 is stored as green step 3, read back as #006d00).
 */
export function shownColour(rgb: readonly number[]): string {
    const [r, g, b] = [Math.floor(rgb[0] / 32), Math.floor(rgb[1] / 32), Math.floor(rgb[2] / 64)];
    return hex([Math.round((r * 255) / 7), Math.round((g * 255) / 7), Math.round((b * 255) / 3)]);
}

/** What the screen of a remote set up with `settings` (c4_remote's screen and colour inputs) shows. */
export function screenLook(o: {
    profile: RemoteProfile;
    settings: Readonly<Record<string, unknown>>;
    states: Readonly<Record<string, EntityState>>;
    /** The name of the remote's own area, or null. */
    area: string | null;
    /** An area's name by its id (what the room helper holds), or null for none. */
    areaName: (id: string) => string | null;
    /** Night: as if the Dark entity were on (true) or off (false); left out, the Dark entity's state decides. */
    dark?: boolean;
}): ScreenLook {
    const s = o.settings;
    const stateOf = (entity: string) => (entity ? (o.states[entity]?.state ?? "unknown") : "");
    const maxLength = Number(s.max_length ?? 19);

    // Line 1: the name typed in, else the room the helper names, else the remote's area, else the fallback.
    let room = String(s.room_name ?? "").trim();
    const helper = stateOf(entityOf(s.room_helper));
    if (!room && !GONE.has(helper)) room = o.areaName(helper) ?? "";
    if (!room) room = o.area ?? "";
    if (!room) room = String(s.fallback_room ?? "").trim();

    // Line 2: the player's app (or input source) while it is on.
    const player = entityOf(s.screen_player);
    const playState = player ? stateOf(player) : "off";
    const attrs = player ? (o.states[player]?.attributes ?? {}) : {};
    const app = OFF.has(playState) ? "" : cut(String(attrs.app_name || attrs.source || ""), maxLength);

    return {line1: cut(room, maxLength), line2: s.show_app === false ? null : app, colour: o.profile.textColour ? colourOf(o, playState) : null};
}

function colourOf(o: Parameters<typeof screenLook>[0], playState: string): {sent: string; shown: string} {
    const s = o.settings;
    const alerts = Array.isArray(s.alert_entities) ? (s.alert_entities as unknown[]) : [];
    const alert = alerts.some((e) => ALERT.has(o.states[String(e)]?.state ?? ""));
    const darkEntity = entityOf(s.dark_entity);
    const dark = o.dark ?? (darkEntity !== "" && o.states[darkEntity]?.state === "on");
    const fixed = Number(s.night_level ?? 40);
    const helper = entityOf(s.night_level_entity);
    const fromHelper = helper ? Number.parseFloat(o.states[helper]?.state ?? "") : Number.NaN;
    const level = helper ? Math.min(Math.max(Number.isFinite(fromHelper) ? fromHelper : fixed, 0), 100) : fixed;
    const base = rgbOf(alert ? s.alert_color : playState === "playing" ? s.playing_color : playState === "paused" ? s.paused_color : s.idle_color);
    // Dimmed while dark (never an alert), each lit channel kept at the remote's lowest step so the text never goes black.
    const k = dark && !alert ? level / 100 : 1;
    const rgb = base.map((c, i) => {
        const v = Math.min(Math.max(roundHalfEven(c * k), 0), 255);
        return c > 0 ? Math.max(v, i < 2 ? 32 : 64) : v;
    });
    return {sent: hex(rgb), shown: shownColour(rgb)};
}
