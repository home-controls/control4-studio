/**
 * What a device's drawing shows for a set-up and the states Home Assistant reported: each button's engraving, its LED,
 * what it controls and whether that is on now, whether it has a Scene problem, and a KC120277's backlight. The device
 * page draws it from its draft, the device list from each device's saved automation.
 */

import {type ButtonConfig, type DeviceConfig, sceneProblems} from "./device-config";
import {type EntityState, ledLook} from "./led-preview";
import {buttonLoad, type LoadState, tapText, usesOwnLoad} from "./live-state";
import type {Profile} from "./profiles";

/** One button as drawn. */
export interface DrawnButton {
    number: number;
    label: string;
    /** Text engraved on the key: the engraving set in Studio, else what it does in a word or two. */
    caption: string;
    /** Whether the caption is the engraving set in Studio (not one Studio made up). */
    engraved?: boolean;
    /** What its LED shows, or null when c4_device doesn't drive it (the spot is drawn unlit). */
    led: {colour: string; brightness: number} | null;
    problem: boolean;
    /** What a tap does, in plain words ("Toggles Kitchen"). */
    does?: string;
    /** What it controls is doing now; null when it controls nothing. */
    load?: LoadState | null;
}

const MODE_WORD: Record<string, string> = {room_off: "Room off", room_master: "Room", scene: "Scene"};

/** Whether a model's keys carry engraved text (keypads and the fan controller; paddles and outlets don't). */
export function engravable(profile: Profile): boolean {
    return profile.kind === "keypad" || profile.kind === "fan";
}

/**
 * A key's engraving: the text set in Studio when there is one; else a keypad shows what the button does, and a paddle,
 * fan or outlet its own name.
 */
export function captionOf(profile: Profile, b: ButtonConfig, label: string, nameOf: (entity: string) => string, engraving?: string): string {
    if (engraving && engravable(profile)) return engraving;
    if (profile.kind !== "keypad") return label;
    if (MODE_WORD[b.mode]) return MODE_WORD[b.mode];
    if (b.targets.length) return nameOf(b.targets[0]);
    return b.tap.kind === "none" ? "" : "Action";
}

/** Every button of a device as drawn, by day or by night. */
export function drawnButtons(o: {
    profile: Profile;
    labels: string[];
    config: DeviceConfig;
    states: Readonly<Record<string, EntityState>>;
    night: boolean;
    nameOf: (entity: string) => string;
    /** The engravings set in Studio, by Button number. */
    engravings?: Readonly<Record<string, string>>;
    /** Each button's own load as it really is, by Button order (the server's ownLoads: its paddle setting read). */
    own?: readonly string[][];
    /** Whether each paddle half drives the device's own load (the server's paddle); null where there is no setting. */
    paddle?: readonly (boolean | null)[];
}): DrawnButton[] {
    const own = o.own;
    // "its own load only" is for a half that drives its load (or, with no setting, a device without Targets)
    const drivesOwn = (i: number) => o.paddle?.[i] === true || ((o.paddle?.[i] ?? null) === null && usesOwnLoad(o.config));
    return o.labels.map((label, i) => {
        const b = o.config.buttons[i];
        const engraving = engravable(o.profile) ? o.engravings?.[String(i + 1)] : undefined;
        return {
            number: i + 1,
            label,
            caption: captionOf(o.profile, b, label, o.nameOf, engraving),
            ...(engraving ? {engraved: true} : {}),
            led: o.profile.leds ? ledLook(b, o.config, o.states, o.night) : null,
            problem: sceneProblems(b).length > 0,
            does: tapText(b, o.nameOf, drivesOwn(i) ? o.profile.kind : undefined, own?.[i]),
            load: buttonLoad(b, o.config, o.states, own?.[i], o.nameOf),
        };
    });
}

/** A KC120277's backlit engraving (0-100) by day or by night; null for a model without one. */
export function backlightOf(model: string, config: DeviceConfig, night: boolean): number | null {
    if (model !== "C4-KC120277") return null;
    const s = config.settings;
    return Number(night && s.night_enabled === true && s.night_backlight === true ? s.night_backlight_level : s.day_backlight_level);
}
