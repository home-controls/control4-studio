/**
 * What a device's drawing shows for a set-up and the states Home Assistant reported: each button's engraving, its LED,
 * what it controls and whether that is on now, whether it has a Scene problem, and a KC120277's backlight. An LED alert
 * that is showing is drawn on its LEDs, over what c4_device paints there. The device page draws it from its draft, the
 * device list from each device's saved automation.
 */

import type {ShownAlert} from "./alert-preview";
import {type ButtonConfig, type DeviceConfig, sceneProblems} from "./device-config";
import {type EntityState, ledLook, nightLook} from "./led-preview";
import {buttonLoad, type LoadState, tapText, usesOwnLoad} from "./live-state";
import {HAS_KEYCAPS, type Profile} from "./profiles";

/** An LED as drawn. */
export interface DrawnLed {
    /** A name from c4_device's palette, or the hex value an LED alert gives. */
    colour: string;
    /** Brightness, 0-100. */
    brightness: number;
    /** It shows c4_device's Fault colour. */
    fault?: true;
    /** The LED alert showing on it: its effect, and this LED's place among the `of` LEDs the alert shows on. */
    alert?: {name: string; effect: string; speed: number; index: number; of: number};
}

/** One button as drawn. */
export interface DrawnButton {
    number: number;
    label: string;
    /** Text engraved on the key: the engraving set in Studio, else what it does in a word or two. */
    caption: string;
    /** Whether the caption is the engraving set in Studio (not one Studio made up). */
    engraved?: boolean;
    /** What its LED shows, or null when nothing drives it: c4_device doesn't paint it and no alert shows (drawn unlit). */
    led: DrawnLed | null;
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

/** `buttons` with the alert a device shows on the LEDs it names, in its colour, brightness and effect. */
export function withAlert(buttons: DrawnButton[], shown: ShownAlert | null | undefined): DrawnButton[] {
    if (!shown || shown.buttons === null) return buttons;
    const on = shown.buttons === "all" ? buttons.map((b) => b.number) : shown.buttons.filter((n) => buttons.some((b) => b.number === n));
    return buttons.map((b) => {
        const index = on.indexOf(b.number);
        if (index < 0) return b;
        const alert = {name: shown.name, effect: shown.effect, speed: shown.speed, index, of: on.length};
        return {...b, led: {colour: shown.colour, brightness: shown.brightness, alert}};
    });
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
    /** The LED alert the device shows now (shownAlert), if any. */
    alert?: ShownAlert | null;
}): DrawnButton[] {
    const own = o.own;
    // "its own load only" is for a half that drives its load (or, with no setting, a device without Targets)
    const drivesOwn = (i: number) => o.paddle?.[i] === true || ((o.paddle?.[i] ?? null) === null && usesOwnLoad(o.config));
    const buttons = o.labels.map((label, i): DrawnButton => {
        const b = o.config.buttons[i];
        const engraving = engravable(o.profile) ? o.engravings?.[String(i + 1)] : undefined;
        return {
            number: i + 1,
            label,
            caption: captionOf(o.profile, b, label, o.nameOf, engraving),
            ...(engraving ? {engraved: true} : {}),
            led: o.profile.leds ? ledOf(b, o) : null,
            problem: sceneProblems(b).length > 0,
            does: tapText(b, o.nameOf, drivesOwn(i) ? o.profile.kind : undefined, own?.[i]),
            load: buttonLoad(b, o.config, o.states, own?.[i], o.nameOf),
        };
    });
    return o.profile.leds ? withAlert(buttons, o.alert) : buttons;
}

/** A button's LED as c4_device paints it; null when it doesn't. */
function ledOf(b: ButtonConfig, o: {config: DeviceConfig; states: Readonly<Record<string, EntityState>>; night: boolean}): DrawnLed | null {
    const look = ledLook(b, o.config, o.states, o.night);
    return look && {colour: look.colour, brightness: look.brightness, ...(look.fault ? {fault: true as const} : {})};
}

/**
 * A KC120277's or KD120's backlit engraving (0-100) by day or at night (`night`, as nightLook takes it), as c4_device sets it with
 * Dim the backlight at night: the night level while the night look applies, else the day level. Null for a model
 * without one.
 */
export function backlightOf(model: string, config: DeviceConfig, states: Readonly<Record<string, EntityState>>, night: boolean): number | null {
    if (!HAS_KEYCAPS.has(model)) return null;
    const s = config.settings;
    return Number(s.night_backlight === true && nightLook(config, states, night) ? s.night_backlight_level : s.day_backlight_level);
}
