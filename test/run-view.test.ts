// A run in words (src/model/run-view.ts): what the device page's Recent list says of each kind of run, and how the
// runs fold into its lines. The traces are the real ones of test/c4-device-trace.test.ts (a tap that committed early,
// a fast count whose condition failed, an LED run); the other kinds are one of those with its variables changed, in
// the layout Home Assistant gives them.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {actWords, foldRuns, lastPressOf, ledWords, type RunView, runView, type TraceSummary} from "../src/model/run-view";

type Step = {path: string; timestamp: string; changed_variables?: Record<string, unknown>; result?: Record<string, unknown>; error?: string};
type Trace = TraceSummary & {trace: Record<string, Step[]>};

const fixture = (name: string): Trace => JSON.parse(fs.readFileSync(path.resolve(__dirname, "fixtures", `c4-device-trace-${name}.json`), "utf8")) as Trace;

const NAMES: Record<string, string> = {"light.one": "Hall", "light.two": "Stairs"};
const nameOf = (entity: string) => NAMES[entity] ?? entity;
/** A trace in words, as the server makes it: its own short form is what trace/list gave. */
const view = (t: Trace) => runView(t, t, nameOf);

/** The trace with its top-level variables changed. */
function saying(t: Trace, variables: Record<string, unknown>): Trace {
    const key = Object.keys(t.trace).find((k) => k.startsWith("trigger/")) as string;
    const [first, ...rest] = t.trace[key];
    return {...t, trace: {...t.trace, [key]: [{...first, changed_variables: {...first.changed_variables, ...variables}}, ...rest]}};
}
/** The trace without the steps that called an action. */
function callingNothing(t: Trace): Trace {
    return {...t, trace: Object.fromEntries(Object.entries(t.trace).map(([k, steps]) => [k, steps.filter((s) => !s.result?.params)]))};
}
/** The trace with one more step, where Home Assistant would put it. */
const withStep = (t: Trace, step: string, more: Partial<Step>): Trace => ({
    ...t,
    trace: {...t.trace, [step]: [{path: step, timestamp: "2026-11-25T04:00:04.900000+00:00", ...more}]},
});
/** A run of the tap fixture's button as another kind: the flags the blueprint would set for it. */
const as = (variables: Record<string, unknown>) => saying(fixture("tap"), {early: false, ...variables});

describe("a run in words", () => {
    it("says a tap, the button, and what it acted on by name", () => {
        expect(view(fixture("tap"))).toEqual({
            id: "557462034ab2f6f66d3d4b89eeb4fa7a",
            at: "2026-11-25T04:00:03.844Z",
            button: 3,
            kind: "early commit",
            did: "Tap",
            outcome: "did",
            acts: [{what: "Turned off", on: ["Hall", "Stairs"]}],
            leds: [],
            passed: true,
        });
    });

    it("says a run whose condition did not pass did nothing, and why: which of the press's events it was", () => {
        expect(view(fixture("failed"))).toMatchObject({
            button: 3,
            did: "Nothing",
            outcome: "nothing",
            passed: false,
            acts: [],
            why: "The automation's condition did not pass for the fast tap count: another event of the same press acts, or this button has nothing set for it.",
        });
        // a run that is no button's has no press to speak of
        const led = saying(fixture("led"), {});
        led.trace["condition/0"] = [{...led.trace["condition/0"][0], result: {result: false}}];
        expect(view(led)).toMatchObject({button: null, did: "Nothing", outcome: "nothing", why: "The automation's condition did not pass, so it did nothing."});
    });

    it("says an LED run by the LED calls it sent, which are not acts", () => {
        const run = view(fixture("led"));
        expect(run).toMatchObject({button: null, kind: "leds", did: "LEDs", outcome: "did", acts: []});
        expect(run.leds.map(ledWords)).toEqual(["LED 1 Red, 7%", "LEDs 3 and 5 off"]);
        expect(run.why).toBeUndefined();
    });

    it("says each tap count, a hold and Room Night Mode by name", () => {
        expect(view(as({tid: "fast_double", gesture: "double"})).did).toBe("Double tap");
        expect(view(as({tid: "fast_triple", gesture: "triple"})).did).toBe("Triple tap");
        expect(view(as({tid: "fast_quad", gesture: "quad"})).did).toBe("Quadruple tap");
        expect(view(as({tid: "fast_double", gesture: "double", night_tap: true})).did).toBe("Room Night Mode");
        expect(view(as({tid: "fast_tap", is_tap: true})).did).toBe("Tap");
        expect(view(as({tid: "press", hold_candidate: true})).did).toBe("Hold");
        expect(view(as({tid: "press", hold_candidate: false, fan_hold: true})).did).toBe("Hold");
    });

    it("says the runs that are no button's: its own load kept on, its on level set, the LEDs on a start or a reload", () => {
        const own = (tid: string) => view(saying(fixture("tap"), {tid, bi: -1, early: false}));
        expect(own("keep_on")).toMatchObject({button: null, did: "Load kept on", outcome: "did"});
        expect(own("on_level")).toMatchObject({button: null, did: "On level set", outcome: "did"});
        expect(view(saying(fixture("led"), {tid: "boot"})).did).toBe("LEDs, as Home Assistant started");
        expect(view(saying(fixture("led"), {tid: "reload"})).did).toBe("LEDs, as automations reloaded");
    });

    it("says a reload run found no Control4 events entity, so the automation can't hear the device", () => {
        const reload = withStep(saying(fixture("led"), {tid: "reload"}), "action/0/choose/1/sequence/1", {changed_variables: {hears: false}});
        expect(view(reload)).toMatchObject({outcome: "did", why: "This device has no Control4 events entity, so the automation can't hear its buttons."});
    });

    it("says a run that stopped on an error stopped, with the error", () => {
        const failed: Trace = {...fixture("tap"), script_execution: "error", error: "Error talking to MQTT: The client is not currently connected."};
        expect(view(failed)).toMatchObject({
            did: "Tap",
            outcome: "stopped",
            why: "It stopped on an error, so what it called may not have happened: Error talking to MQTT: The client is not currently connected.",
        });
    });

    it("says a run is still running, and what it waits for", () => {
        const running = (t: Trace): Trace => ({...t, state: "running", script_execution: null});
        expect(view(running(fixture("tap")))).toMatchObject({did: "Tap", outcome: "running", why: "Still running: it is waiting for the tap count."});
        expect(view(running(as({tid: "press", hold_candidate: true})))).toMatchObject({
            did: "Hold",
            outcome: "running",
            why: "Still running: the button is held, or it is waiting to see whether it is a hold.",
        });
        expect(view(running(fixture("led"))).why).toBe("Still running.");
    });

    it("says a run that was cut short, or never started for too many runs, stopped", () => {
        expect(view({...fixture("tap"), script_execution: "cancelled"})).toMatchObject({
            outcome: "stopped",
            why: "It was cut short: Home Assistant restarted, its automations were reloaded, or the automation was turned off.",
        });
        expect(view({...callingNothing(fixture("tap")), script_execution: "failed_max_runs"})).toMatchObject({
            outcome: "stopped",
            why: "Too many runs of this automation were going at once, so this one did not start.",
        });
    });

    it("says a run that passed and called nothing did nothing, and why", () => {
        // an early commit whose press was not a single tap stops itself (the blueprint's `stop: Not a single tap`)
        const notSingle = withStep(callingNothing(fixture("tap")), "action/0/choose/0/sequence/0/then/1/then/3/then/0", {
            result: {stop: "Not a single tap", error: false},
        });
        expect(view(notSingle)).toMatchObject({
            did: "Tap",
            outcome: "nothing",
            why: "The press was not a single tap, so this run left it to the run for its tap count.",
        });
        // a paddle-down run owns a hold if one comes: the button let go first is a tap, which another run handles
        expect(view(callingNothing(as({tid: "press", hold_candidate: true})))).toMatchObject({
            did: "Hold",
            outcome: "nothing",
            why: "It waited for a hold, and the button was let go first.",
        });
        expect(view(callingNothing(as({tid: "fast_tap", is_tap: true})))).toMatchObject({outcome: "nothing", why: "It ran, but called no action."});
    });

    it("takes how a run ended from its trace, read after the list: a run that ended in between is not still running", () => {
        const t = fixture("tap");
        expect(runView({...t, state: "running", script_execution: null}, t, nameOf).outcome).toBe("did");
    });

    it("keeps a trace the reader can't read as a run, with why and its link", () => {
        const t = fixture("tap");
        expect(runView(t, {...t, trace: {}}, nameOf)).toMatchObject({
            id: t.run_id,
            kind: "unread",
            did: "A run Studio can't read",
            outcome: "stopped",
            why: "c4_device trace: it has no trigger step, so no top-level variables. Its trace in Home Assistant has it all.",
        });
    });

    it("says what an action did to what it named, each once", () => {
        const called = (domain: string, service: string, target: unknown, data: Record<string, unknown> = {}) =>
            withStep(callingNothing(as({tid: "fast_tap", is_tap: true})), "action/0/choose/0/sequence/9", {
                result: {params: {domain, service, service_data: data, target}, running_script: false},
            });
        const acts = (t: Trace) => view(t).acts.map(actWords);
        expect(acts(called("light", "turn_on", {entity_id: ["light.one", "light.two"]}))).toEqual(["Turned on Hall and Stairs"]);
        expect(acts(called("homeassistant", "toggle", {entity_id: "light.one"}))).toEqual(["Toggled Hall"]);
        expect(acts(called("light", "turn_on", {entity_id: ["light.one"]}, {brightness_step_pct: 5}))).toEqual(["Brightened Hall"]);
        expect(acts(called("light", "turn_on", {entity_id: ["light.one"]}, {brightness_step_pct: -5}))).toEqual(["Dimmed Hall"]);
        expect(acts(called("fan", "increase_speed", {entity_id: "fan.attic"}))).toEqual(["Sped up fan.attic"]);
        expect(acts(called("scene", "apply", {}, {entities: {"light.one": {state: "on"}, "light.two": "off"}}))).toEqual(["Set the scene on Hall and Stairs"]);
        expect(acts(called("script", "night_mode", {}))).toEqual(["Called script.night_mode"]);
        expect(acts(called("script", "turn_on", {entity_id: "script.goodnight"}))).toEqual(["Called script.turn_on on script.goodnight"]);
        expect(acts(called("mqtt", "publish", {}, {topic: "zigbee2mqtt/group_1/set", payload: '{"brightness_move": 70}'}))).toEqual([
            "Published to zigbee2mqtt/group_1/set",
        ]);
        // a hold's ramp calls the same step over and over: said once
        const ramp = called("light", "turn_on", {entity_id: ["light.one"]}, {brightness_step_pct: 5});
        ramp.trace["action/0/choose/0/sequence/9"].push(ramp.trace["action/0/choose/0/sequence/9"][0]);
        expect(acts(ramp)).toEqual(["Brightened Hall"]);
    });

    it("puts an LED call in words by its LEDs, whether numbers or button names", () => {
        expect(ledWords({buttons: "button_1,button_2", color: "Cyan", brightness: 60})).toBe("LEDs 1 and 2 Cyan, 60%");
        expect(ledWords({buttons: "4", color: "Red", brightness: 0})).toBe("LED 4 off");
    });
});

describe("the Recent list's lines", () => {
    /** A run at `seconds` past the hour. */
    const run = (id: string, seconds: number, more: Partial<RunView>): RunView => ({
        id,
        at: new Date(Date.UTC(2026, 10, 25, 4, 0, 0) + seconds * 1000).toISOString(),
        button: 3,
        kind: "tap",
        did: "Tap",
        outcome: "did",
        acts: [],
        leds: [],
        passed: true,
        ...more,
    });
    const nothing: Partial<RunView> = {kind: "nothing", did: "Nothing", outcome: "nothing", passed: false};
    const leds: Partial<RunView> = {button: null, kind: "leds", did: "LEDs"};

    it("makes one line of a press: the run that acted, with the press's other runs under it", () => {
        // newest first, as the server gives them: the LEDs repaint between the press's own runs
        const groups = foldRuns([run("tap-event", 5.5, nothing), run("led", 4.7, leds), run("fast", 4.2, nothing), run("known", 3.8, {})]);
        expect(groups.map((g) => [g.head.id, g.runs.map((r) => r.id)])).toEqual([
            ["known", ["tap-event", "fast", "known"]],
            ["led", ["led"]],
        ]);
    });

    it("keeps two presses of one button apart, and each button's press its own", () => {
        const groups = foldRuns([run("b", 20, {}), run("other", 19.5, {button: 1}), run("a", 3.8, {})]);
        expect(groups.map((g) => g.head.id)).toEqual(["b", "other", "a"]);
    });

    it("makes one line of a burst of LED runs, and another of the next burst", () => {
        const groups = foldRuns([run("l4", 400, leds), run("l3", 62, leds), run("l2", 30, leds), run("l1", 1, leds)]);
        expect(groups.map((g) => [g.head.id, g.runs.length])).toEqual([
            ["l4", 1],
            ["l3", 3],
        ]);
    });

    it("shows a press by the run that says most: one that stopped, before one that acted, before one that did nothing", () => {
        const stopped: Partial<RunView> = {outcome: "stopped", why: "It stopped on an error: x"};
        expect(foldRuns([run("n", 5, nothing), run("did", 4.5, {}), run("err", 4, stopped)])[0].head.id).toBe("err");
        expect(foldRuns([run("n2", 5, nothing), run("n1", 4, nothing)])[0].head.id).toBe("n2");
    });

    it("finds a button's last press", () => {
        const groups = foldRuns([run("led", 30, leds), run("one", 20, {button: 1}), run("late", 12, {}), run("early", 3, {})]);
        expect(lastPressOf(groups, 3)?.head.id).toBe("late");
        expect(lastPressOf(groups, 1)?.head.id).toBe("one");
        expect(lastPressOf(groups, 2)).toBeUndefined();
    });
});
