/**
 * What a device's drawing shows for a set-up and the states Home Assistant reported: each button's engraving, its LED,
 * whether it has a Scene problem, and a KC120277's backlight. The device page draws it from its draft, the device list
 * from each device's saved automation.
 */

import {type ButtonConfig, type DeviceConfig, sceneProblems} from "./device-config";
import {type EntityState, ledLook} from "./led-preview";
import type {Profile} from "./profiles";

/** One button as drawn. */
export interface DrawnButton {
    number: number;
    label: string;
    /** Text engraved on the key: what it does, in a word or two. */
    caption: string;
    /** What its LED shows, or null when c4_device doesn't drive it (the spot is drawn unlit). */
    led: {colour: string; brightness: number} | null;
    problem: boolean;
}

const MODE_WORD: Record<string, string> = {room_off: "Room off", room_master: "Room", scene: "Scene"};

/** A key's engraving: a keypad shows what the button does; a paddle, fan or outlet its own name. */
export function captionOf(profile: Profile, b: ButtonConfig, label: string, nameOf: (entity: string) => string): string {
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
}): DrawnButton[] {
    return o.labels.map((label, i) => {
        const b = o.config.buttons[i];
        return {
            number: i + 1,
            label,
            caption: captionOf(o.profile, b, label, o.nameOf),
            led: o.profile.leds ? ledLook(b, o.config, o.states, o.night) : null,
            problem: sceneProblems(b).length > 0,
        };
    });
}

/** A KC120277's backlit engraving (0-100) by day or by night; null for a model without one. */
export function backlightOf(model: string, config: DeviceConfig, night: boolean): number | null {
    if (model !== "C4-KC120277") return null;
    const s = config.settings;
    return Number(night && s.night_enabled === true && s.night_backlight === true ? s.night_backlight_level : s.day_backlight_level);
}
