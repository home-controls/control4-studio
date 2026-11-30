/**
 * A device's recent runs, as its page shows them: each of its c4_device automation's runs that Home Assistant still
 * has a trace of, in words. Which button, what it did (tap, double tap, hold, LEDs, ...), what it acted on, and for a
 * run that did nothing or stopped, why.
 *
 * Nothing here works out what a press should do: the run is read from Home Assistant's trace (c4-device-run.ts), and
 * what it acted on is the actions the trace says it called.
 */

import {type ActionCall, type Does, type LedCall, readTrace, type TracedRun} from "./c4-device-run";

/**
 * How many traces Home Assistant keeps for an automation unless its own `trace: stored_traces:` says otherwise
 * (DEFAULT_STORED_TRACES in Home Assistant's trace component). A press is several runs, so that is a press or two.
 */
export const STORED_TRACES = 5;

/** One run as Home Assistant's `trace/list` gives it (a trace's short form). */
export interface TraceSummary {
    run_id: string;
    /** "running" until it ends, then "stopped". */
    state: string;
    /** How it ended: finished, failed_conditions, error, cancelled, aborted, failed_max_runs, ...; null while it runs. */
    script_execution: string | null;
    timestamp: {start: string; finish: string | null};
    domain: string;
    item_id: string;
    last_step?: string | null;
    /** What started it, in Home Assistant's words ("state of light.one"). */
    trigger?: string | null;
    error?: string;
    /** A trigger that looked at a change and did not start the automation: not a run. */
    not_triggered?: boolean;
}

/** One run as a store gives it: Home Assistant's summary of it, and its trace (`trace/get`'s result) as it came. */
export interface StoredRun {
    summary: TraceSummary;
    trace: unknown;
}

/** How a run ended: it acted; it did nothing, as the automation is written; it stopped short; or it is still running. */
export type RunOutcome = "did" | "nothing" | "stopped" | "running";

/** One thing a run did: the words for the action, and the names of what it acted on ("Turned off", ["Hall", "Stairs"]). */
export interface RunAct {
    what: string;
    on: string[];
}

/** One run, as the page shows it. */
export interface RunView {
    /** Home Assistant's id for the run: its trace is /config/automation/trace/<automation id>?run_id=<id>. */
    id: string;
    /** When it started (ISO). */
    at: string;
    /** The Button number; null for a run that is not a button's (the LEDs, its own load). */
    button: number | null;
    /** What the run is, in the reader's words; "unread" for a trace the reader can't read. */
    kind: Does | "unread";
    /** What it did, in a word or two: Tap, Double tap, Hold, LEDs, Nothing. */
    did: string;
    outcome: RunOutcome;
    /** What it acted on: each action it called, in words. */
    acts: RunAct[];
    /** The LED calls it sent. */
    leds: LedCall[];
    /** Whether the automation's condition passed, so its actions started. */
    passed: boolean;
    /** Why it did nothing or stopped, or what it is waiting for, in plain words. */
    why?: string;
}

/** What each kind of run did, in a word or two. */
const DID: Record<Does, string> = {
    nothing: "Nothing",
    tap: "Tap",
    "early commit": "Tap",
    hold: "Hold",
    "fan hold": "Hold",
    double: "Double tap",
    triple: "Triple tap",
    quadruple: "Quadruple tap",
    "room night": "Room Night Mode",
    leds: "LEDs",
    "keep load on": "Load kept on",
    "set on-level": "On level set",
};

/** The device's events by the blueprint's trigger id for each: a press sends several, and the automation acts on one. */
const EVENTS: Record<string, string> = {
    press: "the press itself",
    release: "the release",
    tap: "the tap",
    double: "the double tap",
    triple: "the triple tap",
    quad: "the quadruple tap",
    fast_tap: "the fast tap count",
    fast_double: "the fast double-tap count",
    fast_triple: "the fast triple-tap count",
    fast_quad: "the fast quadruple-tap count",
    known: "the first tap",
    hold: "the hold",
};

/** The words for an action, by its service: what it did to the entities it names. */
const VERBS: Record<string, string> = {
    turn_on: "Turned on",
    turn_off: "Turned off",
    toggle: "Toggled",
    increase_speed: "Sped up",
    decrease_speed: "Slowed down",
    set_percentage: "Set the speed of",
    apply: "Set the scene on",
};

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Whether an mqtt.publish is one of the run's led_status calls (those are the run's `leds`, not an act). */
function isLedPublish(data: Readonly<Record<string, unknown>>): boolean {
    let payload = data.payload;
    if (typeof payload === "string") {
        try {
            payload = JSON.parse(payload);
        } catch {
            return false;
        }
    }
    return isRecord(payload) && "led_status" in payload;
}

/** One action a run called, in words; undefined for an LED call. */
function actOf(call: ActionCall, nameOf: (entity: string) => string): RunAct | undefined {
    const [domain, service] = call.action.split(".");
    if (call.action === "mqtt.publish") return isLedPublish(call.data) ? undefined : {what: "Published to", on: [String(call.data.topic ?? "MQTT")]};
    // a Scene names its lights in its data, each with the state it gets
    const entities = call.action === "scene.apply" && isRecord(call.data.entities) ? Object.keys(call.data.entities) : call.entities;
    const step = Number(call.data.brightness_step_pct ?? call.data.brightness_step ?? 0);
    const verb = service === "turn_on" && step ? (step > 0 ? "Brightened" : "Dimmed") : VERBS[service];
    // a script or a scene is the thing that ran, not something acted on
    if (!verb || ((domain === "script" || domain === "scene") && service === "turn_on"))
        return {what: entities.length ? `Called ${call.action} on` : `Called ${call.action}`, on: entities.map(nameOf)};
    return {what: verb, on: entities.map(nameOf)};
}

/** A run's acts, each once: a hold's ramp calls the same step many times. */
function actsOf(run: TracedRun, nameOf: (entity: string) => string): RunAct[] {
    const seen = new Set<string>();
    return run.actions.flatMap((c) => {
        const act = actOf(c, nameOf);
        const key = JSON.stringify(act);
        if (!act || seen.has(key)) return [];
        seen.add(key);
        return [act];
    });
}

/** Why a run whose condition did not pass did nothing. */
function whyNotPassed(run: TracedRun): string {
    const event = EVENTS[run.trigger];
    if (run.button === null || !event) return "The automation's condition did not pass, so it did nothing.";
    return `The automation's condition did not pass for ${event}: another event of the same press acts, or this button has nothing set for it.`;
}

/** What a run that is still going is doing. */
function whyRunning(run: TracedRun): string {
    if (run.does === "early commit") return "Still running: it is waiting for the tap count.";
    if (run.does === "hold" || run.does === "fan hold") return "Still running: the button is held, or it is waiting to see whether it is a hold.";
    return "Still running.";
}

/** Why a run that passed and called nothing did nothing. */
function whyNoAct(run: TracedRun): string {
    if (run.stop === "Not a single tap") return "The press was not a single tap, so this run left it to the run for its tap count.";
    if (run.stop) return `It stopped itself: ${run.stop}.`;
    if ((run.does === "hold" || run.does === "fan hold") && run.trigger === "press") return "It waited for a hold, and the button was let go first.";
    if (run.does === "leds") return "It sent no LED change.";
    return "It ran, but called no action.";
}

/** A run's outcome and why, once it is read. */
function ending(how: unknown, run: TracedRun, acted: boolean): {outcome: RunOutcome; why?: string} {
    if (!run.passes) return {outcome: "nothing", why: whyNotPassed(run)};
    // an action's step is traced before it is called: one named here may be the one that failed
    if (run.error) return {outcome: "stopped", why: `It stopped on an error, so what it called may not have happened: ${run.error}`};
    if (how === "failed_max_runs" || how === "failed_single")
        return {outcome: "stopped", why: "Too many runs of this automation were going at once, so this one did not start."};
    if (how === "cancelled")
        return {outcome: "stopped", why: "It was cut short: Home Assistant restarted, its automations were reloaded, or the automation was turned off."};
    if (run.running) return {outcome: "running", why: whyRunning(run)};
    if (!acted) return {outcome: "nothing", why: whyNoAct(run)};
    // a boot or reload run also checks that the automation can hear the device at all
    if (run.hears === false) return {outcome: "did", why: "This device has no Control4 events entity, so the automation can't hear its buttons."};
    return {outcome: "did"};
}

/**
 * One run in words, from Home Assistant's summary of it (`trace/list`) and its trace (`trace/get`). `nameOf` names an
 * entity. A trace the reader can't read is still a run, with the reader's reason.
 */
export function runView(summary: TraceSummary, trace: unknown, nameOf: (entity: string) => string): RunView {
    // to the millisecond, as every browser reads it (Home Assistant gives microseconds)
    const started = Date.parse(summary.timestamp.start);
    const base = {id: summary.run_id, at: Number.isNaN(started) ? summary.timestamp.start : new Date(started).toISOString()};
    let run: TracedRun;
    try {
        run = readTrace(trace);
    } catch (e) {
        return {
            ...base,
            button: null,
            kind: "unread",
            did: "A run Studio can't read",
            outcome: "stopped",
            acts: [],
            leds: [],
            passed: false,
            why: `${(e as Error).message}. Its trace in Home Assistant has it all.`,
        };
    }
    const acts = actsOf(run, nameOf);
    // how it ended, from the trace itself when it says (it is read after the list, and a run may have ended in between)
    const how = isRecord(trace) && "script_execution" in trace ? trace.script_execution : summary.script_execution;
    const {outcome, why} = ending(how, run, acts.length > 0 || run.leds.length > 0);
    const did = run.trigger === "boot" ? "LEDs, as Home Assistant started" : run.trigger === "reload" ? "LEDs, as automations reloaded" : DID[run.does];
    return {
        ...base,
        button: run.button,
        kind: run.does,
        did: run.passes ? did : "Nothing",
        outcome,
        acts,
        leds: run.leds,
        passed: run.passes,
        ...(why ? {why} : {}),
    };
}

/** A device's recent runs, as api/devices/<id>/runs answers them. */
export interface RecentRuns {
    /** The device's c4_device automation, by its id: a run's trace is /config/automation/trace/<it>?run_id=<the run's id>. Null when it has none. */
    automation: string | null;
    /** Its runs, newest first. */
    runs: RunView[];
    /** How many runs Home Assistant keeps for an automation, unless the automation asks for more. */
    kept: number;
}

/** One line of the Recent list: a press, or a burst of LED runs. Its head is the run that says most; `runs` is all of them, newest first. */
export interface RunGroup {
    head: RunView;
    runs: RunView[];
}

/** A press sends its events within this long, each a run: runs of one button this close together are one press. */
const PRESS_WINDOW_MS = 3_000;
/** Runs that are no button's (LED repaints, mostly) this close together are one line. */
const QUIET_WINDOW_MS = 60_000;
/** Which run of a group says most: one that stopped short, then one that acted or still runs, then one that did nothing. */
const TELLS: Record<RunOutcome, number> = {stopped: 3, did: 2, running: 2, nothing: 1};

/**
 * The runs (newest first) as the Recent list's lines. A press is several runs, most of which do nothing by design
 * (each event of the press starts one, and the automation acts on one), and the LEDs repaint in bursts: so a button's
 * runs within a few seconds are one line, and so are the runs that are no button's within a minute, by what they are.
 * A line shows the run that says most, and keeps the rest under it.
 */
export function foldRuns(runs: readonly RunView[]): RunGroup[] {
    const groups: (RunGroup & {key: string; oldest: number})[] = [];
    for (const run of runs) {
        const key = run.button === null ? run.kind : `button ${run.button}`;
        const at = Date.parse(run.at);
        const window = run.button === null ? QUIET_WINDOW_MS : PRESS_WINDOW_MS;
        const group = groups.find((g) => g.key === key && g.oldest - at <= window);
        if (!group) {
            groups.push({key, oldest: at, head: run, runs: [run]});
            continue;
        }
        group.runs.push(run);
        group.oldest = Math.min(group.oldest, at);
        if (TELLS[run.outcome] > TELLS[group.head.outcome]) group.head = run;
    }
    return groups.map(({head, runs: all}) => ({head, runs: all}));
}

/** A button's last press: the newest line that is that button's. */
export function lastPressOf(groups: readonly RunGroup[], button: number): RunGroup | undefined {
    return groups.find((g) => g.head.button === button);
}

/** `a`, `a and b`, `a, b and c`. */
const listed = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** One act in words: "Turned off Hall and Stairs". */
export function actWords(act: RunAct): string {
    return act.on.length ? `${act.what} ${listed(act.on)}` : act.what;
}

/** One LED call in words: "LED 1 Red, 7%", "LEDs 3 and 5 off". */
export function ledWords(call: LedCall): string {
    const leds = String(call.buttons)
        .split(",")
        .map((b) => b.trim().replace(/^button_/, ""));
    const look = call.color === "Off" || call.brightness <= 0 ? "off" : `${call.color}, ${call.brightness}%`;
    return `${leds.length > 1 ? "LEDs" : "LED"} ${listed(leds)} ${look}`;
}
