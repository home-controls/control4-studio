/**
 * Copying a set-up: one button's onto other buttons, of its own device or another's, and one device's onto another of
 * the same model. Each gives the set-up the destination would have and says, in plain words, what came over and what
 * didn't, so the page can show it before anything is saved. Pure: the page reads the devices and saves the result.
 *
 * A button's copy brings what a tap does (its mode and Tap action), the double, triple and quadruple taps, Room Night
 * Mode's tap, hold to dim with its style, and the LED colours by day and at night. What the button controls (its
 * Targets, a Scene's lights, its LED watches) comes only when asked for: on another device those are other lights.
 * The LED colour selects a button lights other LEDs with never come: they are that button's own LEDs.
 *
 * What doesn't fit the button it lands on is left as it was there, and listed: a hold on a paddle half that drives its
 * own load (the load ramps itself), LED colours on a model whose LEDs c4_device doesn't drive, and a Scene without its
 * lights (a Scene is its lights).
 *
 * A device's copy is every button's, and the automation's settings. The destination keeps the device it is for and its
 * Zigbee2MQTT base topic, and, unless asked otherwise, what it controls: each button's Targets, Scene lights and LED
 * watches, its Room extras and its Room lights. A KC120277 or KD120 copies only onto one with the same keycaps fitted.
 */

import type {Catalogue} from "./catalogue";
import {BUTTONS, type ButtonConfig, type DeviceConfig} from "./device-config";
import {numberingOf, parsePositions} from "./keycaps";
import {buttonWords, listWords} from "./other-automations";
import {HAS_KEYCAPS, POSITIONS_HAVE_BEHAVIOUR, profileOf} from "./profiles";

/** A device as a copy sees it: what its page has of it. */
export interface CopyPlace {
    name: string;
    model: string;
    /** Its buttons' names as its page shows them, Button 1 first. */
    labels: readonly string[];
    /** Whether each paddle half (or KD120 button) drives the device's own load (inventory's paddleDrives); null where no setting says. */
    paddle: readonly (boolean | null)[];
    /** A KC120277's or KD120's keycaps as Zigbee2MQTT has them: its layout as written (null when not set) and its numbering. */
    keycaps?: {layout: string | null; numbering: string};
    config: DeviceConfig;
}

/** What a copy is asked to bring besides what it always does. */
export interface CopyOptions {
    /** What it controls too: Targets, a Scene's lights and LED watches (for a device, its Room extras and Room lights as well). */
    targets: boolean;
}

/** What a copy would do to its destination. */
export interface Copied {
    /** The destination's set-up after the copy; its own, as it was, when the copy is refused. */
    config: DeviceConfig;
    /** What came over, a line for each button and one for the settings; empty when it had it all already. */
    came: string[];
    /** What didn't come over, and why. */
    left: string[];
    /** Why nothing can be copied here at all (another model, other keycaps, no such button). */
    refused?: string;
    /** What Studio couldn't check, for the person to check. */
    note?: string;
}

/** The settings that are the destination's own, whatever is asked: where its own bulbs are in Zigbee2MQTT. */
const OWN_SETTINGS: ReadonlySet<string> = new Set(["z2m_base_topic"]);
/** The settings that name what the device controls: they come with the Targets, when asked for. */
const TARGET_SETTINGS: ReadonlySet<string> = new Set(["room_lights"]);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The place a device's page has for it (DeviceDetail's fields). */
export function placeOf(d: {
    name: string;
    model: string;
    buttons: readonly {label: string}[];
    paddle: readonly (boolean | null)[];
    keycaps?: {layout: string | null; numbering: string};
    config: DeviceConfig;
}): CopyPlace {
    return {
        name: d.name,
        model: d.model,
        labels: d.buttons.map((b) => b.label),
        paddle: d.paddle,
        ...(d.keycaps ? {keycaps: {layout: d.keycaps.layout, numbering: d.keycaps.numbering}} : {}),
        config: d.config,
    };
}

/** Whether c4_device drives a model's LEDs. */
const hasLeds = (model: string) => profileOf(model)?.leds ?? false;
/** What a model is, in words with their article ("a 3-button keypad", "an in-wall dimmer"), for a sentence. */
function aModel(model: string): string {
    const words = profileOf(model)?.name.toLowerCase() ?? model;
    return `${/^[aeiou]/.test(words) ? "an" : "a"} ${words}`;
}

/** One button's part of a copy: the button after it, what came over (a few words each) and what didn't (each a clause that follows the button's name). */
interface ButtonCopy {
    button: ButtonConfig;
    came: string[];
    left: string[];
}

/** The LED colours of a button, by day and at night. */
const coloursOf = (b: ButtonConfig) => [b.on, b.off, b.nightOn, b.nightOff];

/**
 * `to` with `from` copied onto it. `fromLeds` and `toLeds` say whether c4_device drives each device's LEDs, `drives`
 * whether the destination is a paddle half that drives its own load, and `fromName` names the source's device.
 */
function copyOne(
    from: ButtonConfig,
    to: ButtonConfig,
    o: {fromLeds: boolean; toLeds: boolean; toModel: string; drives: boolean; fromName: string; targets: boolean},
): ButtonCopy {
    const button = structuredClone(to);
    const came: string[] = [];
    const left: string[] = [];
    /** Sets fields of the button from the source's; says whether any of them changed. */
    const take = (...fields: (keyof ButtonConfig)[]): boolean => {
        let changed = false;
        for (const f of fields) {
            if (same(button[f], from[f])) continue;
            (button as unknown as Record<string, unknown>)[f] = structuredClone(from[f]);
            changed = true;
        }
        return changed;
    };

    // What a tap does. A Scene is its lights, which are its Targets too: it comes whole, or not at all.
    if (o.targets) {
        const scene = from.mode === "scene";
        const tap = take("mode", "tap");
        const targets = take("targets");
        if (scene && (tap || targets)) came.push("its Scene");
        else {
            if (tap) came.push("what a tap does");
            if (targets) came.push("its Targets");
        }
    } else if (from.mode !== "scene") {
        if (take("mode", "tap")) came.push("what a tap does");
    } else if (to.mode !== "scene") {
        left.push("what a tap does stays as it is here, because it is a Scene there and a Scene is its lights: copy what it controls too to bring it");
    } else if (!same(to.tap, from.tap)) {
        left.push("its Scene stays as it is here: a Scene is its lights, and those are this button's own");
    }

    // a style means nothing without the hold: it comes with one, and a button that doesn't hold keeps its own
    if (from.hold && o.drives) {
        if (!to.hold) {
            const drives = POSITIONS_HAVE_BEHAVIOUR.has(o.toModel) ? "the button drives the keypad's own load" : "the paddle drives its own load";
            left.push(`hold to dim is left out: here ${drives}, which a hold ramps by itself`);
        }
    } else if (from.hold ? take("hold", "holdStyle") : take("hold")) came.push("hold to dim");

    if (take("double")) came.push("the double tap");
    if (take("triple")) came.push("the triple tap");
    if (take("quad")) came.push("the quadruple tap");
    if (take("roomNight")) came.push("Room Night Mode's tap");

    const colours = !same(coloursOf(from), coloursOf(to));
    if (o.fromLeds && o.toLeds) {
        if (take("on", "off", "nightOn", "nightOff")) came.push("the LED colours");
        if (o.targets && take("watch")) came.push("its LED watches");
        if (from.led.length && !same(from.led, to.led))
            left.push("the other LEDs it lights there are left out: those LED colour selects are that button's own");
    } else if (o.fromLeds && colours) {
        left.push(`the LED colours are left out, because c4_device drives no LEDs on ${aModel(o.toModel)}`);
    } else if (o.toLeds && colours) {
        left.push(`the LED colours stay as they are here, because ${o.fromName} has no LEDs c4_device drives`);
    }
    return {button, came, left};
}

/**
 * The lines for a device's buttons: each button's name, then what came over or one thing that didn't. Buttons with the
 * same words share a line ("Buttons 1, 2 and 4: hold to dim and the LED colours.").
 */
function lines(parts: readonly [button: number, words: string][], labels: readonly string[]): string[] {
    const by = new Map<string, number[]>();
    for (const [n, words] of parts) by.set(words, [...(by.get(words) ?? []), n]);
    return [...by].map(([words, buttons]) => `${buttonWords(buttons, labels)}: ${words}.`);
}

/**
 * `from`'s button copied onto `buttons` of `to`. `to` may be `from.place` itself, for the device's own other buttons:
 * the button it is copied from is then left out. Refused, with why, when either device has no such button.
 */
export function copyButton(from: {place: CopyPlace; button: number}, to: CopyPlace, buttons: readonly number[], options: CopyOptions): Copied {
    const refuse = (refused: string): Copied => ({config: structuredClone(to.config), came: [], left: [], refused});
    const source = from.place.config.buttons[from.button - 1];
    if (!source || from.button < 1 || from.button > from.place.labels.length) return refuse(`${from.place.name} has no button ${from.button}.`);
    const missing = buttons.find((n) => !Number.isInteger(n) || n < 1 || n > to.labels.length || !to.config.buttons[n - 1]);
    if (missing !== undefined) return refuse(`${to.name} has no button ${missing}.`);
    const config = structuredClone(to.config);
    const came: [number, string][] = [];
    const left: [number, string][] = [];
    for (const n of [...new Set(buttons)].sort((a, b) => a - b)) {
        if (to === from.place && n === from.button) continue;
        const r = copyOne(source, config.buttons[n - 1], {
            fromLeds: hasLeds(from.place.model),
            toLeds: hasLeds(to.model),
            toModel: to.model,
            drives: to.paddle[n - 1] === true,
            fromName: from.place.name,
            targets: options.targets,
        });
        config.buttons[n - 1] = r.button;
        if (r.came.length) came.push([n, listWords(r.came)]);
        for (const l of r.left) left.push([n, l]);
    }
    return {config, came: lines(came, to.labels), left: lines(left, to.labels)};
}

/**
 * Why a KC120277's or KD120's set-up can't go onto another, from their keycaps: a button's number follows from the keycaps
 * fitted, so the same numbers are the same keys only when both have the same ones. With neither's set in
 * Zigbee2MQTT, Studio can't tell: the copy goes ahead, with a note to check.
 */
function keycapsOf(from: CopyPlace, to: CopyPlace): {refused?: string; note?: string} {
    const fitted = (p: CopyPlace) => {
        const positions = parsePositions(p.keycaps?.layout);
        return positions ? {positions, text: positions.join(", "), numbering: numberingOf(p.keycaps?.numbering)} : undefined;
    };
    const a = fitted(from);
    const b = fitted(to);
    if (!a && !b) return {note: "Neither keypad's keycaps are set, so Studio can't check that the two are fitted alike: check each button on its page."};
    if (!a || !b)
        return {
            refused: `${(a ? to : from).name}'s keycaps are not set, so Studio can't tell that the two keypads are fitted alike. Set them on its page (Keycaps, under its drawing), or copy button by button.`,
        };
    if (a.text !== b.text)
        return {
            refused: `Its keycaps are fitted differently (“${b.text}” here, “${a.text}” on ${from.name}), so its buttons are not the same keys. Copy button by button.`,
        };
    if (a.numbering !== b.numbering)
        return {
            refused: `Its buttons are numbered differently (${b.numbering} here, ${a.numbering} on ${from.name}), so its buttons are not the same keys. Copy button by button.`,
        };
    return {};
}

/**
 * `from`'s set-up copied onto `to`, a device of the same model: every button, and the automation's settings (named as
 * `catalogue` names them). Refused, with why, for another model and for a KC120277 or KD120 with other keycaps.
 */
export function copyDevice(from: CopyPlace, to: CopyPlace, options: CopyOptions, catalogue?: Catalogue): Copied {
    const refuse = (refused: string): Copied => ({config: structuredClone(to.config), came: [], left: [], refused});
    if (from.model !== to.model)
        return refuse(`${to.name} is ${aModel(to.model)}, not ${aModel(from.model)}: a device's set-up goes onto the same model only.`);
    const keycaps = HAS_KEYCAPS.has(from.model) ? keycapsOf(from, to) : {};
    if (keycaps.refused) return refuse(keycaps.refused);

    const config = structuredClone(to.config);
    const cameTo: [number, string][] = [];
    const leftAt: [number, string][] = [];
    const leds = hasLeds(to.model);
    for (let n = 1; n <= BUTTONS; n++) {
        const source = from.config.buttons[n - 1];
        if (!source || !config.buttons[n - 1]) continue;
        const r = copyOne(source, config.buttons[n - 1], {
            fromLeds: leds,
            toLeds: leds,
            toModel: to.model,
            drives: to.paddle[n - 1] === true,
            fromName: from.name,
            targets: options.targets,
        });
        config.buttons[n - 1] = r.button;
        if (r.came.length) cameTo.push([n, listWords(r.came)]);
        for (const l of r.left) leftAt.push([n, l]);
    }
    const came = lines(cameTo, to.labels);
    const left = lines(leftAt, to.labels);

    const nameOf = (key: string) => catalogue?.inputs.get(key)?.name ?? key;
    const settings: string[] = [];
    for (const [key, value] of Object.entries(from.config.settings)) {
        if (same(config.settings[key], value)) continue;
        if (OWN_SETTINGS.has(key)) {
            left.push(`${nameOf(key)} stays as it is here: it is this device's own.`);
            continue;
        }
        if (TARGET_SETTINGS.has(key) && !options.targets) continue;
        config.settings[key] = structuredClone(value);
        settings.push(nameOf(key));
    }
    if (options.targets && !same(config.roomExtra, from.config.roomExtra)) {
        config.roomExtra = structuredClone(from.config.roomExtra);
        settings.push(nameOf("room_extra"));
    }
    if (settings.length) came.push(`Automation settings: ${listWords(settings)}.`);
    return {config, came, left, ...(keycaps.note ? {note: keycaps.note} : {})};
}

/** Whether a copy changes anything where it lands. */
export function changes(copied: Copied, to: CopyPlace): boolean {
    return !copied.refused && !same(copied.config, to.config);
}
