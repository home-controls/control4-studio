/**
 * The automations other than c4_device's (and the remote blueprints') that use a Control4 device: a written-out one that
 * hears its buttons (a hold that ramps lights its own way, a fan stepped by a hold), one that sets or flashes its LEDs,
 * or a blueprint's that names it. Studio edits only the c4_device automation, so the editor says where else a button or
 * an LED is handled. Worked out from each automation's stored config, the way it reads, not by running it; pure.
 */

import {asList, bodyOf, type Config, heardText, triggersOf} from "./automation-steps";
import {buttonOfEvent} from "./keycaps";

/** An automation that isn't c4_device's or a remote blueprint's, as Home Assistant's `automation/config` gives it. */
export interface OtherAutomation {
    /** Its config id; null for one without (a YAML automation may have none, and the editor can't open it). */
    id: string | null;
    entityId: string;
    alias: string;
    /** Whether it is on. */
    enabled: boolean;
    /** As stored, and never changed in place: what is read of it is kept (readingOf). */
    config: Config;
    /**
     * The path of the blueprint it is made from, as Home Assistant's search finds it. automation/config gives a
     * blueprint's automation with the blueprint's triggers and actions filled in and no `use_blueprint`, so the config
     * alone reads as one written out. Left out, the config's `use_blueprint` says.
     */
    blueprintPath?: string;
}

export const GESTURES = ["tap", "hold", "double", "triple", "quad"] as const;
/** A button gesture, as c4_device's inputs name them (tap; hold; double, triple and quadruple taps). */
export type Gesture = (typeof GESTURES)[number];

/** How another automation uses a device. */
export interface OtherUse {
    id: string | null;
    entityId: string;
    alias: string;
    enabled: boolean;
    /** The blueprint it uses (its file name, without `.yaml`); null for one written out. */
    blueprint: string | null;
    /**
     * What it hears of the device's buttons: the gestures it names (none: any) and the Button numbers it names (none:
     * any). Null when it hears none Studio can see, which includes every blueprint's (its triggers are in the blueprint).
     */
    hears: {gestures: Gesture[]; buttons: number[]} | null;
    /** What it does to the device's LEDs: sets their colours, or flashes them (an alert); null when neither. */
    leds: "sets" | "flashes" | null;
}

/** What names a device in an automation's config. */
export interface DeviceRefs {
    /** Its device id. */
    id: string;
    /** Its IEEE address, lower case. */
    ieee: string | null;
    /** Its Control4 events entity. */
    eventsEntity: string | null;
    /** Its entities other than its own loads: its settings, LEDs, readings and events entity. */
    entities: readonly string[];
    /** How many buttons it has: a Button number above it is left out. */
    buttons: number;
}

/** The names control4-z2m gives buttons in its events (`button_3`, a paddle's `top`, a fan's `medium_low` ...). */
const BUTTON_NAME = "button_[0-9]+|top|bottom|high|medium_high|medium_low|low|off|outlet_[12]";

/**
 * Each gesture as an automation can name it: control4-z2m's command (`remote_button_long_press`), or the gesture at the
 * end of an action (`button_2_hold`, `top_double`), as Zigbee2MQTT's action and device triggers have it.
 */
const GESTURE_TEXT: Record<Gesture, RegExp> = {
    tap: gestureText(
        "initial_switch_press|remote_button_(?:fast_)?short_(?:press|release)|remote_button_tap_known",
        "press|release|single|fast_single|tap_known",
    ),
    hold: gestureText("remote_button_long_(?:press|release)", "hold|hold_release"),
    double: gestureText("remote_button_(?:fast_)?double_press", "double|fast_double"),
    triple: gestureText("remote_button_(?:fast_)?triple_press", "triple|fast_triple"),
    quad: gestureText("remote_button_(?:fast_)?quadruple_press", "quadruple|fast_quadruple"),
};

function gestureText(commands: string, suffixes: string): RegExp {
    return new RegExp(`\\b(?:${commands})\\b|\\b(?:${BUTTON_NAME})_(?:${suffixes})\\b`);
}

/** The blueprint (file name, no `.yaml`) an automation is made from, or null for one written out. */
export function blueprintOf(a: OtherAutomation): string | null {
    const path = a.blueprintPath ?? (a.config.use_blueprint as {path?: unknown} | undefined)?.path;
    return typeof path === "string" ? (/([^/]+)\.yaml$/.exec(path)?.[1] ?? path) : null;
}

/** An automation's config as text, and the entities the text names: read once, however many devices ask. */
interface Reading {
    body: string;
    /** The body, and the part of it that decides when its calls run (automation-steps.ts), in lower case. */
    lower: string;
    heard: string;
    entities: ReadonlySet<string>;
    heardEntities: ReadonlySet<string>;
}

const readings = new WeakMap<Config, Reading>();

function readingOf(config: Config): Reading {
    let r = readings.get(config);
    if (!r) {
        const names = (text: string) => new Set([...text.matchAll(/\b[a-z_]+\.[a-z0-9_]+\b/g)].map((m) => m[0]));
        const body = bodyOf(config);
        const heard = heardText(config);
        r = {body, lower: body.toLowerCase(), heard: heard.toLowerCase(), entities: names(body), heardEntities: names(heard)};
        readings.set(config, r);
    }
    return r;
}

/** Whether a text (in lower case) or the entities it names name a device. */
const names = (text: string, entities: ReadonlySet<string>, refs: DeviceRefs) =>
    text.includes(refs.id) || (!!refs.ieee && text.includes(refs.ieee)) || refs.entities.some((e) => entities.has(e));

/**
 * What a trigger hears of a device's buttons: "own" for this device's alone, "shared" for a topic or event several devices
 * share, null for nothing (or nothing Studio can see).
 */
export function triggerHears(t: Record<string, unknown>, refs: DeviceRefs): "own" | "shared" | null {
    const kind = t.trigger ?? t.platform;
    const text = JSON.stringify(t).toLowerCase();
    const told = (text.includes(refs.id) || (!!refs.ieee && text.includes(refs.ieee))) && !/!=|\b(?:not|or|else)\b/.test(text);
    const events = (e: unknown) => e === refs.eventsEntity || (typeof e === "string" && e.endsWith("_action") && refs.entities.includes(e));
    if (kind === "mqtt") {
        const topic = String(t.topic ?? "");
        // one that names the device, control4-z2m's shared topic, or a Zigbee2MQTT action topic
        if (refs.ieee && topic.toLowerCase().includes(refs.ieee)) return "own";
        if (topic.includes("control4/event")) return told ? "own" : "shared";
        return topic.endsWith("/action") ? "shared" : null;
    }
    // the event dispatcher's control4_event (packages/control4_event_dispatcher.yaml)
    if (kind === "event") return String(t.event_type ?? "").startsWith("control4") ? (told ? "own" : "shared") : null;
    if (kind === "state") return asList(t.entity_id).length && asList(t.entity_id).every(events) ? "own" : asList(t.entity_id).some(events) ? "shared" : null;
    if (kind === "event.received") {
        const target = (t.target ?? {}) as Record<string, unknown>;
        const all = [...asList(target.entity_id), ...asList(target.device_id)];
        const mine = all.filter((x) => x === refs.eventsEntity || x === refs.id);
        const only = mine.length === all.length && Object.keys(target).every((k) => k === "entity_id" || k === "device_id");
        return mine.length ? (only ? "own" : "shared") : null;
    }
    return kind === "device" && t.device_id === refs.id ? "own" : null;
}

/**
 * Whether a written-out automation has a trigger that hears this device's buttons. A topic or event several devices share
 * is heard for the devices the automation tells apart (in its triggers, conditions, variables and tests), not the ones it
 * only sends something to.
 */
export function hearsButtons(config: Config, refs: DeviceRefs): boolean {
    const hears = triggersOf(config).map((t) => triggerHears(t, refs));
    if (hears.includes("own")) return true;
    if (!hears.includes("shared")) return false;
    const r = readingOf(config);
    return names(r.heard, r.heardEntities, refs);
}

/** The Button numbers a text names (`button_3`, `'top'`, `bottom_hold` ...), up to the device's last. */
export function buttonsIn(text: string, count: number): number[] {
    const found = new Set<number>();
    for (const m of text.matchAll(/\bbutton_([0-9]+)\b/g)) found.add(Number(m[1]));
    // a paddle's and outlet's own names, quoted or before a gesture; a fan's (high, low, off ...) only before a gesture
    for (const m of text.matchAll(/(?:\\?"|')(top|bottom|outlet_[12])(?:\\?"|')/g)) found.add(buttonOfEvent(m[1]));
    for (const m of text.matchAll(new RegExp(`\\b(${BUTTON_NAME})_(?:press|release|single|double|triple|quadruple|hold|fast_[a-z]+|tap_known)\\b`, "g")))
        found.add(buttonOfEvent(m[1]));
    return [...found].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
}

/** An entity that sets an LED: a Control4 device's LED colour, mode or brightness select or number, or its backlight. */
const LED_SETTING = /^(?:select|number)\..*(?:_led_|_led$|backlight)/;

/** How `a` uses the device `refs` names, or undefined when it doesn't name the device at all. */
export function useOf(a: OtherAutomation, refs: DeviceRefs): OtherUse | undefined {
    const {body, lower, entities} = readingOf(a.config);
    if (!names(lower, entities, refs)) return undefined;
    const blueprint = blueprintOf(a);
    let hears: OtherUse["hears"] = null;
    let leds: OtherUse["leds"] = null;
    if (blueprint === null) {
        if (hearsButtons(a.config, refs)) hears = {gestures: GESTURES.filter((g) => GESTURE_TEXT[g].test(body)), buttons: buttonsIn(body, refs.buttons)};
        const setsLeds = /\bled_status\b/.test(body) || refs.entities.some((e) => LED_SETTING.test(e) && body.includes(e));
        leds = setsLeds ? "sets" : /\bled_(?:effect|stop)\b/.test(body) ? "flashes" : null;
    } else if (blueprint === "c4_kp_led_notify") {
        // this repository's LED notification blueprint
        leds = "flashes";
    }
    return {id: a.id, entityId: a.entityId, alias: a.alias, enabled: a.enabled, blueprint, hears, leds};
}

/** Every automation in `others` that uses the device, by name. */
export function usesOf(refs: DeviceRefs, others: readonly OtherAutomation[]): OtherUse[] {
    return others.flatMap((a) => useOf(a, refs) ?? []).sort((x, y) => x.alias.localeCompare(y.alias));
}

/** The uses that run on gesture `g` of Button `n`: they name the gesture, and name that button or none. */
export function runsOn(uses: readonly OtherUse[], n: number, g: Gesture): OtherUse[] {
    return uses.filter((u) => u.hears?.gestures.includes(g) && (u.hears.buttons.length === 0 || u.hears.buttons.includes(n)));
}

const GESTURE_WORD: Record<Gesture, string> = {tap: "Tap", hold: "Hold", double: "Double tap", triple: "Triple tap", quad: "Quadruple tap"};

/** `a`, `a and b`, `a, b and c`. */
export function listWords(words: readonly string[]): string {
    return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** Buttons by name: "Top and Bottom", or "Buttons 1, 2 and 4" for numbered ones ("Button 3" alone). */
export function buttonWords(numbers: readonly number[], labels: readonly string[]): string {
    const names = numbers.map((n) => labels[n - 1] ?? `Button ${n}`);
    if (names.length > 1 && names.every((x) => /^Button \d+$/.test(x))) return `Buttons ${listWords(names.map((x) => x.slice(7)))}`;
    return listWords(names);
}

/** What a use does, in a few words: "Hold on Buttons 1, 2 and 4", "Flashes its LEDs", "Uses it (room_activity blueprint)". */
export function useSummary(u: OtherUse, labels: readonly string[]): string {
    const parts: string[] = [];
    if (u.hears) {
        const what = u.hears.gestures.length ? listWords(u.hears.gestures.map((g, i) => (i ? GESTURE_WORD[g].toLowerCase() : GESTURE_WORD[g]))) : "Any press";
        const on = u.hears.buttons.length ? ` on ${buttonWords(u.hears.buttons, labels)}` : "";
        parts.push(`${what}${on}`);
    }
    if (u.leds === "sets") parts.push(parts.length ? "sets its LEDs" : "Sets its LEDs");
    if (u.leds === "flashes") parts.push(parts.length ? "flashes its LEDs" : "Flashes its LEDs");
    if (parts.length === 0) return u.blueprint ? `Uses it (${u.blueprint} blueprint)` : "Names it";
    return parts.join("; ");
}
