/**
 * Test this device: a guided test of a Control4 device Studio can't set up yet, and the device report it files (plan:
 * docs/plans/autonomy.md, "Test this device"; issue #104 was the first, a KD120, tested by hand). The server finds who
 * the device is, asks it read-only questions and listens to its buttons (src/server/device-test.ts); the page walks the
 * person through it (web/src/DeviceTest.tsx). This is what both agree on, and what neither needs a house for: the
 * questions it may ask, the steps in order, and the report.
 *
 * - **Ask it.** A question is control4-z2m's `c4_get`: a read-only Get frame (`0g<seq> <question>`). Studio asks only
 *   the questions in READ_ONLY_QUESTIONS, a fixed list: the server refuses any other. control4-z2m publishes each answer
 *   in the device's state, as `c4_reply` ({sequence, status, namespace, data, raw_text}), on `<base>/<device>`; an answer
 *   is the first new `c4_reply` whose namespace is the question's (answerTo).
 * - **Press each button.** For each button position, a tap, a double-tap and a hold of 3 seconds; for each, what the
 *   device sent while Studio listened: control4-z2m's events on `control4/<ieee>/event` and the presses Home Assistant's
 *   Control4 events entity had. The person says whether the light did anything.
 * - **The report.** Cleaned of private data as Report a problem's is (report-clean.ts), in the Device test issue form's
 *   fields (.github/ISSUE_TEMPLATE/device_test.yml), and as a file to download.
 *
 * Nothing here writes a setting, changes a button's behaviour or sets an LED.
 */

import {formLink, type IssueForm, LINK_MAX} from "./problem-report";
import {cleanText, type NameTable} from "./report-clean";

/**
 * The questions Test this device asks, in order: the ones the KD120's test in #104 asked. The firmware's comes first,
 * with Who it is; the rest are Ask it.
 */
export const QUESTIONS: readonly string[] = [
    "c4.sy.fwv",
    "c4.dmx.btn 00 01",
    "c4.dmx.btn 03 01",
    "c4.dmx.btn 04 01",
    "c4.dmx.btn 05 01",
    ...[0, 1, 2, 3, 4, 5].flatMap((led) => [`c4.dmx.led 0${led} 00`, `c4.dmx.led 0${led} 01`]),
    "c4.dmx.dim",
    "c4.dmx.warn 00",
    "c4.dmx.pwr",
];

/** The firmware's question. */
export const FIRMWARE_QUESTION = "c4.sy.fwv";

const BYTE = "[0-9a-f]{2}";
/**
 * The only questions Studio asks a device: each is a Get of a reading (firmware, a button's or an LED's set-up, the
 * dimmer's level, its warning, its power), never a Set. Two hex bytes where a question names a button or an LED.
 */
export const READ_ONLY_QUESTIONS: readonly RegExp[] = [
    /^c4\.sy\.fwv$/,
    new RegExp(`^c4\\.dmx\\.btn ${BYTE} ${BYTE}$`),
    new RegExp(`^c4\\.dmx\\.led ${BYTE} ${BYTE}$`),
    /^c4\.dmx\.dim$/,
    new RegExp(`^c4\\.dmx\\.warn ${BYTE}$`),
    /^c4\.dmx\.pwr$/,
];

/** Whether Studio may ask a device `q`: one of READ_ONLY_QUESTIONS, exactly. */
export function isReadOnlyQuestion(q: unknown): q is string {
    return typeof q === "string" && q.length <= 40 && READ_ONLY_QUESTIONS.some((r) => r.test(q));
}

/** A question's namespace: its first word (`c4.dmx.led` for `c4.dmx.led 00 01`). */
export const namespaceOf = (q: string) => q.split(" ")[0];

/** A device's answer, as control4-z2m publishes it in the device's state (`c4_reply`). */
export interface C4Reply {
    sequence: string;
    status: string;
    namespace: string;
    data: string[];
    raw_text: string;
}

/** The `c4_reply` in a device's state message, if it has one. */
export function replyIn(statePayload: string): C4Reply | null {
    let state: unknown;
    try {
        state = JSON.parse(statePayload);
    } catch {
        return null;
    }
    const r = (state as {c4_reply?: Partial<C4Reply>} | null)?.c4_reply;
    if (!r || typeof r !== "object" || typeof r.namespace !== "string") return null;
    return {
        sequence: String(r.sequence ?? ""),
        status: String(r.status ?? ""),
        namespace: r.namespace,
        data: Array.isArray(r.data) ? r.data.map(String) : [],
        raw_text: String(r.raw_text ?? ""),
    };
}

/** A reply's identity: Zigbee2MQTT repeats the last one in every state message after it, until the next. */
export const replyKey = (r: C4Reply) => `${r.sequence} ${r.raw_text}`;

/**
 * Whether a state message answers `question`: a `c4_reply` not `seen` before the question was asked, in the question's
 * namespace. Two questions in one namespace are told apart only by being asked one at a time.
 */
export function answerTo(question: string, statePayload: string, seen: ReadonlySet<string>): C4Reply | null {
    const r = replyIn(statePayload);
    return r && !seen.has(replyKey(r)) && r.namespace === namespaceOf(question) ? r : null;
}

/** What a question got: the device's answer, or none in time (or why it couldn't be asked). */
export interface Answer {
    question: string;
    reply: C4Reply | null;
    /** How long the answer took, or how long Studio waited for none. */
    ms: number;
    error?: string;
}

/** The answer's words: its status and data, as the device sent them. */
export function answerWords(a: Answer): string {
    if (a.error) return `not asked: ${a.error}`;
    if (!a.reply) return `no answer in ${(a.ms / 1000).toFixed(0)} s`;
    const data = a.reply.data.join(" ");
    return `status ${a.reply.status}${data ? `, ${data}` : ""} (sequence ${a.reply.sequence}, ${a.ms} ms)`;
}

/** The firmware, from its question's answer: its data as the device gave it. */
export function firmwareOf(a: Answer | undefined): string | null {
    return a?.reply?.data.length ? a.reply.data.join(" ") : null;
}

/** The three presses asked of each button, with what the person is told, how long Studio listens, and the action that ends one. */
export const GESTURES = {
    tap: {label: "Tap", say: "Tap it once", waitMs: 8_000, ends: "single"},
    double: {label: "Double-tap", say: "Double-tap it", waitMs: 8_000, ends: "double"},
    hold: {label: "Hold", say: "Hold it for 3 seconds, then let go", waitMs: 12_000, ends: "hold_release"},
} as const;
export type Gesture = keyof typeof GESTURES;
export const GESTURE_ORDER: readonly Gesture[] = ["tap", "double", "hold"];
/** The longest Studio listens for one press. */
export const LONGEST_LISTEN = 15_000;
/** How long Studio goes on listening after the action that ends a press, for what follows it. */
export const AFTER_END = 600;

export function isGesture(g: unknown): g is Gesture {
    return typeof g === "string" && Object.hasOwn(GESTURES, g);
}

/** Whether a press is over: control4-z2m's action that ends the gesture, for that button, has come (`button_4_hold_release`). */
export function endsPress(gesture: Gesture, button: number, h: Heard): boolean {
    return h.source === "zigbee2mqtt" && h.action === `button_${button}_${GESTURES[gesture].ends}`;
}

/** One thing that arrived while Studio listened: an event control4-z2m published, or a press Home Assistant's events entity had. */
export interface Heard {
    /** When, in ms after Studio started listening. */
    at: number;
    source: "zigbee2mqtt" | "home-assistant";
    /** control4-z2m's action (`button_4_single`). */
    action?: string;
    /** Home Assistant's event type (`remote_button_short_press`). */
    event?: string;
    /** The button, as it was said: control4-z2m's name (`button_4`) or Home Assistant's number. */
    button?: string | number;
    /** The rest of control4-z2m's event, without the device's name, IEEE address and base topic. */
    payload?: Record<string, unknown>;
}

/** What the person saw: nothing, or the light doing something; null before they say. */
export type Saw = "nothing" | "light" | null;

/** One press asked for, and what came of it. */
export interface Press {
    button: number;
    gesture: Gesture;
    heard: Heard[];
    saw: Saw;
}

/** The keys of control4-z2m's event that say who the device is: left out of what is kept. */
const WHO_KEYS = new Set(["ieee", "device", "base", "friendly_name"]);

/** control4-z2m's event, as kept: without who the device is. */
export function heardFrom(payload: string, at: number): Heard | null {
    let e: unknown;
    try {
        e = JSON.parse(payload);
    } catch {
        return null;
    }
    if (!e || typeof e !== "object" || Array.isArray(e)) return null;
    const kept = Object.fromEntries(Object.entries(e).filter(([k]) => !WHO_KEYS.has(k)));
    const action = typeof kept.action === "string" ? kept.action : undefined;
    const button = typeof kept.button === "string" || typeof kept.button === "number" ? kept.button : undefined;
    return {at, source: "zigbee2mqtt", action, button, payload: kept};
}

/**
 * What a press heard, in words: control4-z2m's actions, each with when it came after Studio started listening, then
 * the events Home Assistant's events entity had, and the buttons it said they were.
 */
export function heardWords(heard: Heard[]): string {
    if (!heard.length) return "nothing arrived";
    const z2m = heard.filter((h) => h.source === "zigbee2mqtt").map((h) => `${h.action ?? "an event"} +${(h.at / 1000).toFixed(1)} s`);
    const ha = heard.filter((h) => h.source === "home-assistant");
    const buttons = [...new Set(ha.map((h) => h.button ?? "?"))];
    return [
        z2m.length ? z2m.join(", ") : "nothing from control4-z2m",
        ha.length ? `Home Assistant: ${ha.map((h) => h.event ?? "an event").join(", ")} (button ${buttons.join(", ")})` : "nothing in Home Assistant",
    ].join("; ");
}

/** Who the device is, as the server finds it. */
export interface WhoItIs {
    /** Its model in Home Assistant, and the model its check-in named when that is control4-z2m's generic one. */
    model: string;
    reportedModel: string | null;
    /** Zigbee2MQTT's definition for it, and what it exposes, in short (`light (state, brightness)`, `action: 78 values`). */
    definition: {model: string; vendor: string; description: string} | null;
    exposes: string[];
    /** The firmware Zigbee2MQTT read from it (its software build), if any. */
    softwareBuild: string | null;
    /** The versions: Studio's, Home Assistant's, its Zigbee2MQTT's and the control4-z2m release that runs there. */
    studio: string;
    homeAssistant: string | null;
    zigbee2mqtt: string | null;
    control4z2m: string | null;
    /** Its button positions, and where they came from: its button_layout, its actions, or (not known) 1 to 6. */
    positions: number[];
    positionsFrom: "layout" | "actions" | "unknown";
    /** The names the report must not show, and what replaces each (report-clean.ts). Only for the page. */
    names: NameTable;
}

/** Positions 1 to 6, for a device that says nothing of its own. */
export const ANY_POSITIONS = [1, 2, 3, 4, 5, 6];

/** The positions a device has: its `button_layout` ("1, 4, 5, 6"), else the buttons its actions name, else 1 to 6. */
export function positionsOf(layout: unknown, actions: readonly string[]): {positions: number[]; from: WhoItIs["positionsFrom"]} {
    const sorted = (ns: number[]) => [...new Set(ns)].filter((n) => Number.isInteger(n) && n >= 1 && n <= 16).sort((a, b) => a - b);
    if (typeof layout === "string") {
        const ns = sorted(
            layout
                .split(/[\s,]+/)
                .filter(Boolean)
                .map(Number),
        );
        if (ns.length) return {positions: ns, from: "layout"};
    }
    const named = sorted(actions.flatMap((a) => /^button_(\d+)_/.exec(a)?.slice(1).map(Number) ?? []));
    if (named.length) return {positions: named, from: "actions"};
    return {positions: ANY_POSITIONS, from: "unknown"};
}

/** One step of the test, in the order the page takes them. */
export type Step = {kind: "who"} | {kind: "ask"} | {kind: "press"; button: number; gesture: Gesture} | {kind: "report"};

/** Every step, in order, for a device with `positions`: who it is, ask it, each button's three presses, the report. */
export function stepsFor(positions: readonly number[]): Step[] {
    return [
        {kind: "who"},
        {kind: "ask"},
        ...positions.flatMap((button) => GESTURE_ORDER.map((gesture): Step => ({kind: "press", button, gesture}))),
        {kind: "report"},
    ];
}

/** The step after `at` that isn't one of button `button`'s: where skipping a button goes. */
export function afterButton(steps: readonly Step[], at: number, button: number): number {
    let i = at + 1;
    while (i < steps.length && steps[i].kind === "press" && (steps[i] as {button: number}).button === button) i++;
    return i;
}

/** `presses` with `p` in place of an earlier try at the same button and gesture, in the steps' order. */
export function recordPress(presses: readonly Press[], p: Press): Press[] {
    const rank = (x: Press) => x.button * 10 + GESTURE_ORDER.indexOf(x.gesture);
    return [...presses.filter((x) => x.button !== p.button || x.gesture !== p.gesture), p].sort((a, b) => rank(a) - rank(b));
}

/** Everything a test found, as the page holds it and the download saves it. */
export interface TestResult {
    who: WhoItIs;
    answers: Answer[];
    presses: Press[];
    /** The positions the person skipped. */
    skipped: number[];
}

/** The Device test form's fields, by their ids (.github/ISSUE_TEMPLATE/device_test.yml). */
export interface DeviceTestFields {
    model: string;
    firmware: string;
    versions: string;
    answers: string;
    presses: string;
    notes: string;
}

/** The Device test form: a link too long cuts the presses first, then the answers. */
export const DEVICE_TEST_FORM: IssueForm<DeviceTestFields> = {
    template: "device_test.yml",
    cut: ["presses", "answers"],
    pasteTheRest: "[The rest didn't fit in the link: paste it here, from Copy the rest in Studio's Test this device.]",
};

const SAW_WORDS: Record<Exclude<Saw, null>, string> = {nothing: "the light did nothing", light: "the light did something"};

/** The versions line: Studio's, Home Assistant's, Zigbee2MQTT's and control4-z2m's. */
export function testVersions(w: WhoItIs): string {
    return [
        `Control4 Studio ${w.studio}`,
        w.homeAssistant ? `Home Assistant ${w.homeAssistant}` : "Home Assistant unknown",
        `Zigbee2MQTT ${w.zigbee2mqtt ?? "unknown"}`,
        `control4-z2m ${w.control4z2m ?? "unknown"}`,
    ].join(", ");
}

/**
 * The report, in the form's fields, cleaned with the server's names (report-clean.ts): what the device is, what each
 * question got, and what each press sent. The person reads it and may change it before it goes.
 */
export function testFields(t: TestResult): DeviceTestFields {
    const w = t.who;
    const firmware = firmwareOf(t.answers.find((a) => a.question === FIRMWARE_QUESTION));
    const model = w.reportedModel ? `${w.model} (checked in as ${w.reportedModel})` : w.model;
    const definition = w.definition ? `${w.definition.vendor} ${w.definition.model}: ${w.definition.description}` : "none found";
    const answers = [
        `Zigbee2MQTT's definition: ${definition}`,
        `Exposes: ${w.exposes.join("; ") || "nothing"}`,
        `Button positions: ${w.positions.join(", ")} (${w.positionsFrom === "layout" ? "its button_layout" : w.positionsFrom === "actions" ? "its actions" : "not known: 1 to 6"})`,
        "",
        ...(t.answers.length ? t.answers.map((a) => `${a.question}: ${answerWords(a)}`) : ["Not asked."]),
    ];
    // a button skipped part way keeps the presses it had, then says the rest were skipped
    const presses = w.positions.flatMap((button) => {
        const lines = GESTURE_ORDER.map((gesture) => {
            const p = t.presses.find((x) => x.button === button && x.gesture === gesture);
            const what = `Button ${button}, ${GESTURES[gesture].label}`;
            return p ? `${what}: ${heardWords(p.heard)}${p.saw ? `; ${SAW_WORDS[p.saw]}` : ""}` : t.skipped.includes(button) ? null : `${what}: not tried`;
        });
        const tried = lines.filter((l) => l !== null);
        if (!t.skipped.includes(button)) return tried;
        return [...tried, tried.length ? `Button ${button}, the rest: skipped` : `Button ${button}: skipped`];
    });
    return {
        model: cleanText(model, w.names),
        firmware: cleanText(firmware ?? (w.softwareBuild ? `${w.softwareBuild} (Zigbee2MQTT's software build)` : "unknown"), w.names),
        versions: cleanText(testVersions(w), w.names),
        answers: cleanText(answers.join("\n"), w.names),
        presses: cleanText(presses.join("\n"), w.names),
        notes: "",
    };
}

/** The link that opens the Device test form with `fields`, and what didn't fit in it (formLink). */
export function testLink(fields: DeviceTestFields, max = LINK_MAX): {url: string; rest: string} {
    return formLink(DEVICE_TEST_FORM, fields, max);
}

/** Every string in `v` cleaned with `names`, keys and all; the rest as it is. */
function cleaned(v: unknown, names: NameTable): unknown {
    if (typeof v === "string") return cleanText(v, names);
    if (Array.isArray(v)) return v.map((x) => cleaned(x, names));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [cleanText(k, names), cleaned(x, names)]));
    return v;
}

/** The download: everything the test found, cleaned as the report is, and the report as the person left it. */
export function testFile(t: TestResult, report: DeviceTestFields, at: string): Record<string, unknown> {
    const {names, ...who} = t.who;
    return {
        format: "control4-studio-device-test",
        formatVersion: 1,
        at,
        ...(cleaned({who, answers: t.answers, presses: t.presses, skipped: t.skipped}, names) as Record<string, unknown>),
        report,
    };
}

/** The download's file name: the model and the day. */
export const testFileName = (model: string, at: string) => `control4-device-test-${model.replace(/[^\w.-]+/g, "_")}-${at.slice(0, 10)}.json`;
