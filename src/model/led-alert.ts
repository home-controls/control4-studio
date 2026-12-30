/**
 * An LED alert: a c4_kp_led_notify automation, as the device page edits it. When any of its entities is in a state,
 * its devices show an effect in a colour on chosen LEDs, until it clears or for a number of cycles, with a priority.
 * The mapping between the editor's model and the automation's `use_blueprint.input` keeps what nobody edited: an input
 * the automation left out stays out, one the blueprint doesn't declare is kept. Pure.
 */

import type {Catalogue} from "./catalogue";
import type {Inputs} from "./device-config";
import {HAS_KEYCAPS} from "./profiles";

/** The blueprint an LED alert is an automation of. */
export const ALERT_BLUEPRINT = "c4_kp_led_notify";

/** Whether a blueprint path is c4_kp_led_notify's (`control4-z2m/c4_kp_led_notify.yaml`, ...). */
export function isLedAlertPath(path: string): boolean {
    return /(^|\/)c4_kp_led_notify\.yaml$/.test(path);
}

/** One LED alert, as the editor shows it. */
export interface LedAlert {
    /** The Control4 devices it shows on, by device id. */
    devices: string[];
    /** It shows while any of these is in `state`. */
    watch: string[];
    /** The state that means "show it" (on, open, unlocked ...); empty in cycles mode means any change. */
    state: string;
    /** Until it clears, or a set number of cycles each time. */
    hold: "until_clear" | "cycles";
    /** Which LEDs, as the input has it: "all", slots ("2"), or Buttons ("button_1, button_3"). */
    buttons: string;
    effect: string;
    /** A palette name (red, warm_white ...) or a hex value. */
    color: string;
    /** Milliseconds per animation step. */
    speed: number;
    /** Cycles, for a set number of cycles. */
    count: number;
    /** Until it clears: blink this many times as it starts first (0: none). */
    leadIn: number;
    /** Give up after this many seconds (0: never). */
    duration: number;
    /** Percent. */
    brightness: number;
    /** Percent while `night` is on; 0 is the same as `brightness`. */
    nightBrightness: number;
    /** An entity that is on at night; empty for none. */
    night: string;
    priority: number;
    /** While any of these is on, nothing shows. */
    mute: string[];
}

/** One LED alert, as a device's page shows it. */
export interface AlertView {
    /** Its automation's config id. */
    id: string;
    entityId: string | null;
    alias: string;
    /** Whether its automation is on. */
    enabled: boolean;
    alert: LedAlert;
    /** The other Control4 devices it shows on, by id and name: an alert shared by several devices. */
    alsoOn: {id: string; name: string}[];
    /** The state of each entity it reads (what it watches, its mute switches, its Night entity), as last read. */
    states?: Record<string, string>;
}

/** Each field's input. */
const INPUT: Record<keyof LedAlert, string> = {
    devices: "keypads",
    watch: "watch_entities",
    state: "trigger_to",
    hold: "hold",
    buttons: "buttons",
    effect: "effect",
    color: "color",
    speed: "speed",
    count: "count",
    leadIn: "lead_in",
    duration: "duration",
    brightness: "brightness",
    nightBrightness: "night_brightness",
    night: "night_entity",
    priority: "priority",
    mute: "mute_entity",
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : typeof v === "string" && v ? [v] : []);
const number = (v: unknown, fallback: number): number => {
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) ? n : fallback;
};

/** An input's value as Home Assistant takes it: the automation's own, else the blueprint's default. */
function effective(inputs: Inputs, catalogue: Catalogue, key: string): unknown {
    return key in inputs ? inputs[key] : catalogue.inputs.get(key)?.default;
}

/** The editor's model of an alert's inputs, with the blueprint's defaults for what they leave out. */
export function readAlert(inputs: Inputs, catalogue: Catalogue): LedAlert {
    const v = (field: keyof LedAlert) => effective(inputs, catalogue, INPUT[field]);
    const night = v("night");
    return {
        devices: list(v("devices")),
        watch: list(v("watch")),
        state: v("state") === null || v("state") === undefined ? "" : String(v("state")),
        hold: v("hold") === "cycles" ? "cycles" : "until_clear",
        buttons: String(v("buttons") ?? "all"),
        effect: String(v("effect") ?? "blink"),
        color: String(v("color") ?? "white"),
        speed: number(v("speed"), 800),
        count: number(v("count"), 3),
        leadIn: number(v("leadIn"), 0),
        duration: number(v("duration"), 0),
        brightness: number(v("brightness"), 100),
        nightBrightness: number(v("nightBrightness"), 0),
        night: typeof night === "string" ? night : (list(night)[0] ?? ""),
        priority: number(v("priority"), 10),
        mute: list(v("mute")),
    };
}

/** The value an input gets for a field: no Night entity is the input's empty default. */
function inputValue(field: keyof LedAlert, alert: LedAlert): unknown {
    if (field === "night") return alert.night ? alert.night : [];
    return alert[field];
}

/**
 * The alert's inputs after the edits in `alert`, starting from `base` (the inputs it was read from, `{}` for a new
 * one): an input whose value is what `base` already gives (its own, or the default) is left as `base` has it, present
 * or absent; one that changed is written. Inputs the editor doesn't know stay as they are.
 */
export function writeAlert(alert: LedAlert, base: Inputs, catalogue: Catalogue): Inputs {
    const out: Inputs = structuredClone(base);
    for (const field of Object.keys(INPUT) as (keyof LedAlert)[]) {
        const key = INPUT[field];
        const next = inputValue(field, alert);
        if (!same(next, effective(base, catalogue, key))) out[key] = structuredClone(next);
    }
    return out;
}

/** A new alert for one device: the blueprint's defaults, shown on that device. */
export function newAlert(device: string, catalogue: Catalogue): LedAlert {
    return {...readAlert({}, catalogue), devices: [device]};
}

/** What is wrong with an alert before it can be saved, in plain words; empty when nothing is. */
export function alertProblems(alert: LedAlert): string[] {
    const problems: string[] = [];
    if (alert.devices.length === 0) problems.push("Pick a device to show it on.");
    if (alert.watch.length === 0) problems.push("Pick what it watches.");
    if (alert.hold === "until_clear" && !alert.state.trim()) problems.push("Say which state shows it.");
    if (!alert.buttons.trim()) problems.push("Pick its LEDs.");
    return problems;
}

/**
 * The Buttons an alert's LEDs are, as a device's page shows them: "all", Button numbers, or null when the text says
 * something the page can't pick (a KC120277's or KD120's LED slots, which aren't its Button numbers). A paddle's `top` and
 * `bottom` are Buttons 1 and 2; a bare number is an LED slot, which is the Button on every model but those two.
 */
export function alertButtons(text: string, model: string): "all" | number[] | null {
    const tokens = text
        .replace(/,/g, " ")
        .split(/\s+/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
    if (tokens.length === 0) return null;
    if (tokens.some((t) => t === "all" || t === "*")) return "all";
    const out = new Set<number>();
    for (const t of tokens) {
        const named = /^button_([1-9]\d*)$/.exec(t);
        if (named) out.add(Number(named[1]));
        else if (t === "top") out.add(1);
        else if (t === "bottom") out.add(2);
        else if (/^[1-9]\d*$/.test(t) && !HAS_KEYCAPS.has(model)) out.add(Number(t));
        else return null;
    }
    return [...out].sort((a, b) => a - b);
}

/** The LEDs input for Buttons picked on a device's page: "all", or the Buttons by name (as control4-z2m and c4_device number them). */
export function buttonsText(picked: "all" | readonly number[]): string {
    return picked === "all"
        ? "all"
        : [...picked]
              .sort((a, b) => a - b)
              .map((n) => `button_${n}`)
              .join(", ");
}

/** A palette name as the page shows it (`warm_white` is "Warm white"); a hex value as written. */
export function colourName(color: string): string {
    if (color.startsWith("#")) return color;
    const words = color.replace(/_/g, " ").trim();
    return words ? words[0].toUpperCase() + words.slice(1) : color;
}

/** `a`, `a and b`, `a, b and c` (or `or`). */
function listWords(words: readonly string[], joiner = "and"): string {
    return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} ${joiner} ${words[words.length - 1]}`;
}

/** Each effect as a verb, for the summary; rainbow has no colour of its own. */
const EFFECT_VERB: Record<string, string> = {
    solid: "Shows",
    blink: "Blinks",
    pulse: "Pulses",
    breathe: "Breathes",
    strobe: "Strobes",
    chase: "Chases",
    bounce: "Bounces",
    fill: "Fills",
    alternate: "Alternates",
};

/**
 * What an alert does, in a sentence for a device's page: "Shows red on Button 2 while Garage door is on". `labels`
 * are the device's button names, `nameOf` gives an entity's friendly name.
 */
export function alertSummary(alert: LedAlert, labels: readonly string[], model: string, nameOf: (entity: string) => string): string {
    const picked = alertButtons(alert.buttons, model);
    const where = picked === "all" ? "every LED" : picked === null ? `LEDs ${alert.buttons}` : listWords(picked.map((n) => labels[n - 1] ?? `Button ${n}`));
    const what =
        alert.effect === "rainbow"
            ? `Shows a rainbow on ${where}`
            : `${EFFECT_VERB[alert.effect] ?? alert.effect} ${colourName(alert.color).toLowerCase()} on ${where}`;
    const watched = alert.watch.length ? listWords(alert.watch.map(nameOf), "or") : "nothing yet";
    if (alert.hold === "cycles")
        return `${what} ${alert.count} time${alert.count === 1 ? "" : "s"} when ${watched} ${alert.state ? `turns ${alert.state}` : "changes"}`;
    const shown = `${what} while ${watched} is ${alert.state}`;
    return alert.leadIn > 0 ? `Blinks ${alert.leadIn} time${alert.leadIn === 1 ? "" : "s"}, then ${shown[0].toLowerCase()}${shown.slice(1)}` : shown;
}
