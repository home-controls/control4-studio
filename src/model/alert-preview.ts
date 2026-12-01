/**
 * Which LED alert a device shows now, and how it looks, for the drawing. The rules are c4_kp_led_notify's (when an
 * alert shows, and at which brightness) and control4-z2m's (which of several shows): copied here, with a row in
 * test/alert-preview.test.ts that renders the blueprint for each case and compares.
 *
 * An alert shows while its automation is on, it shows until it clears, no mute switch is on and one of its entities is
 * in its state. A device shows one alert at a time: control4-z2m refuses one asked for at a lower priority than the
 * one showing, and an equal or higher one takes its place. So the highest priority shows; of two at the same priority
 * the device shows whichever asked last, which the states alone don't tell.
 *
 * Left out, as they show for a moment: an alert that plays a set number of cycles, and the blinks before an effect
 * (Blink first). An alert that gives up after a time is drawn for as long as its condition holds.
 */

import {alertButtons, colourName, type LedAlert} from "./led-alert";
import type {EntityState} from "./led-preview";
import {PALETTE} from "./profiles";

type States = Readonly<Record<string, EntityState>>;

/** An alert on a device, as far as the drawing reads it (an AlertView is one). */
export interface AlertNow {
    alias: string;
    /** Whether its automation is on. */
    enabled: boolean;
    alert: LedAlert;
}

/** The alert a device shows now. */
export interface ShownAlert {
    name: string;
    effect: string;
    /** Its colour for the drawing: a name from c4_device's palette, or a hex value. A rainbow has none of its own. */
    colour: string;
    /** Its colour in a word, for a sentence ("orange", "#ff8800"). */
    colourWord: string;
    /** Milliseconds per step of its effect. */
    speed: number;
    /** Percent: its night brightness while its Night entity is on. */
    brightness: number;
    /** The Buttons whose LEDs show it: "all", their numbers, or null when its LEDs are slots the drawing can't place. */
    buttons: "all" | number[] | null;
    /** Its LEDs as the alert names them ("all", "2", "button_1, button_3"). */
    leds: string;
    /** The other alerts that would show now at the same priority: the device shows whichever asked last. */
    tied: string[];
    /** The alerts that would show now but for this one: lower in priority. */
    behind: string[];
}

const isOn = (states: States, entity: string) => states[entity]?.state === "on";
const whole = (n: number, fallback: number) => (Number.isFinite(n) ? Math.trunc(n) : fallback);

/** Whether an alert asks its devices to show it now (c4_kp_led_notify's active_now, for one that shows until it clears). */
export function alertHolds(a: AlertNow, states: States): boolean {
    const {alert} = a;
    if (!a.enabled || alert.hold !== "until_clear") return false;
    if (alert.mute.some((e) => isOn(states, e))) return false;
    return alert.watch.some((e) => states[e] !== undefined && states[e].state === alert.state);
}

/** The brightness an alert shows at now: its night brightness while its Night entity is on (0 there is "as by day"). */
export function alertBrightness(alert: LedAlert, states: States): number {
    const night = whole(alert.nightBrightness, 0);
    return alert.night !== "" && isOn(states, alert.night) && night > 0 ? night : whole(alert.brightness, 100);
}

/** An alert's colour for the drawing: the palette's name for it (`warm_white` is "Warm White"), or its hex value. */
export function alertColour(color: string): string {
    const text = color
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_");
    const name = text.replace(/_/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase());
    if (name !== "Off" && PALETTE[name]) return name;
    const hex = text.replace(/^#/, "");
    if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((c) => c + c).join("")}`;
    return /^[0-9a-f]{6}$/.test(hex) ? `#${hex}` : "White";
}

/**
 * The alert a device shows now, of the alerts on it: the one that holds at the highest priority (of several, the first
 * by name, with the others in `tied`); null when none holds. `model` is the device's, for which Buttons its LEDs are.
 */
export function shownAlert(alerts: readonly AlertNow[], states: States, model: string): ShownAlert | null {
    const holding = alerts.filter((a) => alertHolds(a, states));
    if (holding.length === 0) return null;
    // control4-z2m takes a priority of 0 to 255
    const priority = (a: AlertNow) => Math.min(255, Math.max(0, whole(a.alert.priority, 10)));
    const top = Math.max(...holding.map(priority));
    const [first, ...tied] = holding.filter((a) => priority(a) === top).sort((x, y) => x.alias.localeCompare(y.alias));
    const {alert} = first;
    return {
        name: first.alias,
        effect: alert.effect,
        colour: alertColour(alert.color),
        colourWord: colourName(alert.color).toLowerCase(),
        speed: alert.speed,
        brightness: alertBrightness(alert, states),
        buttons: alertButtons(alert.buttons, model),
        leds: alert.buttons,
        tied: tied.map((a) => a.alias),
        behind: holding
            .filter((a) => priority(a) < top)
            .map((a) => a.alias)
            .sort((x, y) => x.localeCompare(y)),
    };
}

/** Each effect as it looks, in a word. */
const EFFECT_WORD: Record<string, string> = {
    blink: "blinking",
    pulse: "pulsing",
    breathe: "breathing",
    strobe: "strobing",
    chase: "chasing",
    bounce: "bouncing",
    fill: "filling",
    alternate: "alternating",
};

const listWords = (words: readonly string[]) => (words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

/**
 * The alert a device shows, in words for beside its drawing: "Washer finished is showing: orange on Bottom." It says
 * so when another alert has the same priority (the device then shows whichever asked last), which alerts wait behind
 * it, and when its LEDs are ones the drawing can't place.
 */
export function shownWords(shown: ShownAlert, labels: readonly string[]): string {
    const look = shown.effect === "rainbow" ? "a rainbow" : EFFECT_WORD[shown.effect] ? `${EFFECT_WORD[shown.effect]} ${shown.colourWord}` : shown.colourWord;
    const where =
        shown.buttons === "all"
            ? "every LED"
            : shown.buttons === null
              ? `LEDs ${shown.leds} (numbered by slot, so not drawn)`
              : listWords(shown.buttons.map((n) => labels[n - 1] ?? `Button ${n}`));
    const tied = shown.tied.length
        ? ` ${listWords(shown.tied)} ${shown.tied.length === 1 ? "has" : "have"} the same priority: the device shows whichever came last.`
        : "";
    const behind = shown.behind.length ? ` Behind it: ${listWords(shown.behind)}.` : "";
    return `${shown.name} is showing: ${look} on ${where}.${tied}${behind}`;
}
