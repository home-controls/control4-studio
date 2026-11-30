/**
 * The demo house's runs: traces made up in the shape Home Assistant gives them (test/fixtures/c4-device-trace-*.json
 * are real ones), so the demo's Recent list is read by the same reader as a real house's. A device's automation starts
 * with five, as many as Home Assistant keeps: a tap that stopped on an error, a double tap or a hold, a tap, the run of
 * the same press whose condition did not pass, and an LED run. A simulated press then adds its own.
 */

import {randomUUID} from "node:crypto";

import type {LedCall} from "../model/c4-device-run";
import type {Inputs} from "../model/device-config";
import type {StoredRun, TraceSummary} from "../model/run-view";

/** One action a made-up run calls. */
interface DemoCall {
    action: string;
    entities: string[];
    data?: Record<string, unknown>;
}

/** One made-up run: when, the blueprint's trigger id and flags for it, and what it did. */
interface DemoRun {
    at: number;
    tid: string;
    /** The Button number; null for a run that is no button's. */
    button: number | null;
    targets?: string[];
    /** The blueprint's variables that say what the run is (is_tap, early, hold_candidate, gesture, ...). */
    says?: Record<string, unknown>;
    /** The top-level condition did not pass. */
    fails?: boolean;
    calls?: DemoCall[];
    leds?: LedCall[];
    error?: string;
}

/** A button of a demo automation, as far as its made-up runs need it. */
interface DemoButton {
    n: number;
    targets: string[];
    hold: boolean;
    /** What a tap calls; [] when the button has nothing set for a tap. */
    tap: DemoCall[];
    /** What a double tap calls; [] when it has no double-tap action. */
    double: DemoCall[];
    on: string;
    off: string;
}

const list = (x: unknown): string[] => (Array.isArray(x) ? x.filter((e): e is string => typeof e === "string") : typeof x === "string" ? [x] : []);

/** An action input (a list of actions) as the calls it makes. */
function callsOf(actions: unknown): DemoCall[] {
    return (Array.isArray(actions) ? actions : []).flatMap((a: {action?: unknown; target?: {entity_id?: unknown}; data?: Record<string, unknown>}) =>
        typeof a?.action === "string" ? [{action: a.action, entities: list(a.target?.entity_id), ...(a.data ? {data: a.data} : {})}] : [],
    );
}

/** The automation's buttons, from its inputs: what a tap of each calls, by its mode. */
function buttonsOf(inputs: Inputs): DemoButton[] {
    const targetsOf = (n: number) => list(inputs[`b${n}_targets`]);
    const room = [...new Set([1, 2, 3, 4, 5, 6].flatMap(targetsOf))];
    return [1, 2, 3, 4, 5, 6].map((n) => {
        const mode = String(inputs[`b${n}_mode`] ?? "toggle");
        const targets = mode === "room_off" || mode === "room_master" ? room : targetsOf(n);
        const custom = callsOf(inputs[`b${n}_action`]);
        const service = mode === "on" ? "turn_on" : mode === "off" || mode === "room_off" ? "turn_off" : "toggle";
        const tap = custom.length ? custom : targets.length ? [{action: `homeassistant.${service}`, entities: targets}] : [];
        return {
            n,
            targets,
            hold: inputs[`b${n}_hold`] === true,
            tap,
            double: callsOf(inputs[`b${n}_double`]),
            on: String(inputs[`b${n}_on`] ?? "Cyan"),
            off: String(inputs[`b${n}_off`] ?? "Off"),
        };
    });
}

const iso = (ms: number) => new Date(ms).toISOString().replace("Z", "+00:00");

/** One made-up run as Home Assistant would list it and trace it. */
function demoTrace(automationId: string, r: DemoRun): StoredRun {
    let tick = r.at;
    const step = (path: string, more: Record<string, unknown>) => ({path, timestamp: iso(tick++), ...more});
    const trace: Record<string, unknown[]> = {
        "trigger/0": [
            step("trigger/0", {
                changed_variables: {
                    // Home Assistant's own two, which the reader leaves out, then the blueprint's
                    this: {entity_id: `automation.${automationId}`, state: "on"},
                    trigger: {id: r.button === null ? r.tid : "event", platform: r.button === null ? "state" : "event.received"},
                    tid: r.tid,
                    bi: r.button === null ? -1 : r.button - 1,
                    tgt: r.targets ?? [],
                    is_tap: false,
                    early: false,
                    hold_candidate: false,
                    fan_hold: false,
                    gesture: "",
                    night_tap: false,
                    ...r.says,
                },
            }),
        ],
        "condition/0": [step("condition/0", {result: {result: !r.fails, entities: []}})],
    };
    const branch = `action/0/choose/${r.button === null ? 1 : 0}`;
    if (!r.fails) {
        trace["action/0"] = [step("action/0", {result: {choice: r.button === null ? 1 : 0}})];
        if (r.leds) trace[`${branch}/sequence/2`] = [step(`${branch}/sequence/2`, {changed_variables: {calls: r.leds}})];
        const calls: DemoCall[] = [
            ...(r.calls ?? []),
            ...(r.leds ?? []).map((led) => ({
                action: "mqtt.publish",
                entities: [],
                data: {topic: "control4/0x000fff0000000001/set", payload: {led_status: led}},
            })),
        ];
        calls.forEach((c, i) => {
            const [domain, service] = c.action.split(".");
            const path = `${branch}/sequence/${3 + i}`;
            const failed = r.error && i === calls.length - 1;
            trace[path] = [
                step(path, {
                    result: {
                        params: {domain, service, service_data: c.data ?? {}, target: c.entities.length ? {entity_id: c.entities} : {}},
                        running_script: false,
                    },
                    ...(failed ? {error: r.error} : {}),
                }),
            ];
        });
    }
    const summary: TraceSummary = {
        last_step: Object.keys(trace).at(-1) ?? null,
        run_id: randomUUID().replace(/-/g, ""),
        state: "stopped",
        script_execution: r.fails ? "failed_conditions" : r.error ? "error" : "finished",
        timestamp: {start: iso(r.at), finish: iso(tick + 40)},
        domain: "automation",
        item_id: automationId,
        trigger: r.button === null ? `state of ${r.targets?.[0] ?? "light.light_1"}` : "state of event.control4_events",
        ...(r.error ? {error: r.error} : {}),
    };
    return {summary, trace: {...summary, trace}};
}

/** A tap of `b` that the automation acted on at its first known tap (an early commit, as most taps are). */
const tapRun = (b: DemoButton, at: number, error?: string): DemoRun => ({
    at,
    tid: "known",
    button: b.n,
    targets: b.targets,
    says: {early: true},
    calls: b.tap,
    ...(error ? {error} : {}),
});
/** The same press's fast tap count: its condition does not pass, since the first tap acted. */
const passedBy = (b: DemoButton, at: number): DemoRun => ({at, tid: "fast_tap", button: b.n, targets: b.targets, fails: true});
const doubleRun = (b: DemoButton, at: number): DemoRun => ({
    at,
    tid: "fast_double",
    button: b.n,
    targets: b.targets,
    says: {gesture: "double"},
    calls: b.double,
});
/** A hold of `b`: the run its paddle-down starts, which ramps its lights up while it is held. */
const holdRun = (b: DemoButton, at: number): DemoRun => ({
    at,
    tid: "press",
    button: b.n,
    targets: b.targets,
    says: {hold_candidate: true},
    calls: Array.from({length: 4}, () => ({
        action: "light.turn_on",
        entities: b.targets.filter((t) => t.startsWith("light.")),
        data: {brightness_step_pct: 5},
    })),
});
/** The LEDs repainted: the first button's in its On colour, the rest in their Off colour. */
function ledRun(inputs: Inputs, buttons: DemoButton[], lit: DemoButton | undefined, at: number): DemoRun {
    const shown = buttons.filter((b) => inputs[`b${b.n}_on`] !== undefined);
    const rest = shown.filter((b) => b !== lit);
    const leds: LedCall[] = [
        ...(lit ? [{buttons: String(lit.n), color: lit.on, brightness: Number(inputs.led_on_brightness ?? 75)}] : []),
        ...(rest.length ? [{buttons: rest.map((b) => b.n).join(","), color: rest[0].off, brightness: Number(inputs.led_off_brightness ?? 15)}] : []),
    ];
    return {at, tid: "led", button: null, targets: lit?.targets, leds};
}

/** What a real house sees when the broker drops: the tap's action fails, and the run stops there. */
const MQTT_DOWN = "Error talking to MQTT: The client is not currently connected.";

/** Whether a hold of the button ramps anything: Hold to dim, with a light among its targets. */
const holds = (b: DemoButton) => b.hold && b.targets.some((t) => t.startsWith("light."));

/** The five runs a demo automation starts with, in no order: Home Assistant would have kept these as its last five. */
export function demoRuns(automationId: string, inputs: Inputs, now: number): StoredRun[] {
    const buttons = buttonsOf(inputs);
    const taps = buttons.filter((b) => b.tap.length);
    const first = taps[0];
    const second = taps[1] ?? first;
    const other = buttons.find((b) => b.double.length) ?? buttons.find(holds);
    const pressed = now - 2 * 60_000;
    const runs: DemoRun[] = [
        ...(first ? [tapRun(first, now - 14 * 60_000, MQTT_DOWN)] : []),
        ...(other ? [other.double.length ? doubleRun(other, now - 9 * 60_000) : holdRun(other, now - 9 * 60_000)] : []),
        ...(second ? [tapRun(second, pressed)] : []),
        passedBy(second ?? buttons[0], pressed + 350),
        ledRun(inputs, buttons, second, pressed + 900),
    ];
    return runs.map((r) => demoTrace(automationId, r));
}

/**
 * The runs a simulated press of `button` adds: by turns a tap (and the LED run that follows it), a double tap or a
 * hold where the button has one, and now and then a tap that stops on an error. A button with nothing set gives the
 * run whose condition does not pass.
 */
export function demoPress(automationId: string, inputs: Inputs, button: number, turn: number, now: number): StoredRun[] {
    const buttons = buttonsOf(inputs);
    const b = buttons[button - 1];
    const made = (...runs: DemoRun[]) => runs.map((r) => demoTrace(automationId, r));
    if (!b?.tap.length) return made(passedBy(b ?? {...buttons[0], n: button, targets: []}, now));
    if (turn % 6 === 5) return made(tapRun(b, now, MQTT_DOWN));
    if (turn % 3 === 2 && b.double.length) return made(doubleRun(b, now));
    if (turn % 3 === 2 && holds(b)) return made(holdRun(b, now));
    return made(tapRun(b, now), passedBy(b, now + 350), ledRun(inputs, buttons, b, now + 900));
}
