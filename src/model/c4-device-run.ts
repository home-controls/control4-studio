/**
 * One c4_device run (blueprints/c4_device.yaml) in the domain's words: what the run does, for which button, on which
 * targets. The local render (test/c4-device.ts) reads its runs through this, and so does anything that has a run's
 * top-level variables: Studio's server reads Home Assistant's traces with it (src/server/runs.ts), and so does the
 * live runner (tools/c4-scenarios.mjs).
 *
 * This is the one copy. The server is bundled from it; the tools import this file as it is, and Node takes its types
 * off as it loads it (Node 22.18 or later). So it imports nothing, and keeps to what Node can take off: types and
 * interfaces, no enums, no namespaces.
 */

export type ButtonNumber = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * What a run does: nothing; a button's single tap; an early commit (ADR 0002), the run of a sequence's first known tap
 * that owns its single tap, which taps at once toward ON and waits for the fast count toward OFF (Direction decides,
 * in the actions); a hold it owns if one comes, or a fan hold (Targets with a fan and no light); a multi-tap action,
 * by its Tap count, or Room Night Mode on the tap count the button gives it; the LEDs; keeping the device's own load
 * on, once it has been off; or setting the dimmer's own Default On Brightness to the level Night dim wants.
 */
export type Does =
    | "nothing"
    | "tap"
    | "early commit"
    | "hold"
    | "fan hold"
    | "double"
    | "triple"
    | "quadruple"
    | "room night"
    | "leds"
    | "keep load on"
    | "set on-level";

export interface Run {
    /** The top-level condition passed. */
    passes: boolean;
    /** "nothing" unless it passes. */
    does: Does;
    /** The blueprint's trigger id for it (`tid`): known, fast_tap, fast_double, tap, press, hold, led, led_bri, boot, reload, keep_on, on_level, ... */
    trigger: string;
    /** The Button number (`bi` + 1); null for a run that is not a button's. */
    button: ButtonNumber | null;
    /** `tgt`: the button's targets, or the whole room for the Room modes. */
    targets: string[];
    /** Every top-level variable under its blueprint name, typed as Home Assistant holds it. */
    variables: Readonly<Record<string, unknown>>;
}

/** One led_status call an LED run sends: the LEDs it names (button names or LED numbers, comma-separated) and their look. */
export interface LedCall {
    buttons: string;
    color: string;
    brightness: number;
    pressed_color?: string;
    pressed_brightness?: number;
}
export type LedLook = Omit<LedCall, "buttons">;

/** One action a run called, as Home Assistant traced it: `light.turn_on`, the entities it named, and its data. */
export interface ActionCall {
    /** The action, `domain.service`. */
    action: string;
    /** The entity ids it named, in its target or its data; [] when it named none (an mqtt.publish). */
    entities: string[];
    /** Its data, as it was sent (templates already rendered). */
    data: Readonly<Record<string, unknown>>;
}

/** A run as Home Assistant traced it: the decision, plus what the run did and how it ended. */
export interface TracedRun extends Run {
    /** The led_status calls it sent; [] when none. */
    leds: LedCall[];
    /** Every action it called, in the order it called them; [] when none (an LED run's publishes are here too). */
    actions: ActionCall[];
    /** Boot / reload only: whether the device has a Control4 events entity, so the automation hears its buttons. */
    hears?: boolean;
    /** The reason of the `stop` step the run ended itself on ("Not a single tap"), if it did. */
    stop?: string;
    /** The error the run stopped on, if it did. */
    error?: string;
    /** Still running when the trace was read (an early commit waiting for its count, a hold ramp). */
    running: boolean;
}

/** The trigger ids (`tid`) of the runs that paint the LEDs or check the device on boot / reload. */
const LED_RUNS = ["led", "led_bri", "boot", "reload"];
/** The trigger id of the run that turns the device's own load back on (Keep its own load on). */
const KEEP_ON = "keep_on";
/** The trigger id of the run that sets the dimmer's own Default On Brightness (Night dim). */
const ON_LEVEL = "on_level";
/** The blueprint's multi-tap `gesture`s, by the Tap count each is. */
const MULTI_TAPS: Readonly<Record<string, Does>> = {double: "double", triple: "triple", quad: "quadruple"};

/**
 * One run's decision from its top-level variables, under the blueprint's own names, and whether its condition passed.
 * Throws when a passing run's variables say two things at once, or nothing: the blueprint's condition and its flags
 * then disagree, and a tap could run twice or not at all.
 */
export function readRun(variables: Record<string, unknown>, passes: boolean): Run {
    const bi = typeof variables.bi === "number" ? variables.bi : -1;
    const run: Run = {
        passes,
        does: "nothing",
        trigger: String(variables.tid ?? ""),
        button: bi >= 0 ? ((bi + 1) as ButtonNumber) : null,
        targets: Array.isArray(variables.tgt) ? [...(variables.tgt as string[])] : [],
        variables,
    };
    if (!passes) return run;
    if (LED_RUNS.includes(run.trigger)) return {...run, does: "leds"};
    if (run.trigger === KEEP_ON) return {...run, does: "keep load on"};
    if (run.trigger === ON_LEVEL) return {...run, does: "set on-level"};
    const gesture = typeof variables.gesture === "string" && Object.hasOwn(MULTI_TAPS, variables.gesture) ? MULTI_TAPS[variables.gesture] : undefined;
    const says: Does[] = [];
    if (variables.is_tap === true) says.push("tap");
    if (variables.early === true) says.push("early commit");
    if (variables.hold_candidate === true) says.push("hold");
    if (variables.fan_hold === true) says.push("fan hold");
    // A tap count the button gives Room Night Mode does that instead of its action.
    if (gesture) says.push(variables.night_tap === true ? "room night" : gesture);
    if (says.length !== 1)
        throw new Error(`c4_device: a run on '${run.trigger}' passes, but its variables say ${says.length ? says.join(" and ") : "nothing to do"}`);
    return {...run, does: says[0]};
}

/** One entry of a trace's step, as far as this reads it. */
interface StepEntry {
    timestamp?: unknown;
    changed_variables?: Record<string, unknown>;
    result?: Record<string, unknown>;
    error?: unknown;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** A trace's step entries in the order Home Assistant ran them. */
function stepEntries(steps: Record<string, unknown>): StepEntry[] {
    return (Object.values(steps).flat() as unknown[])
        .filter((e): e is StepEntry => isRecord(e))
        .sort((a, b) => String(a.timestamp ?? "").localeCompare(String(b.timestamp ?? "")));
}

/** The entity ids one value names: one id, or a list of them. */
const entityIds = (x: unknown): string[] => (typeof x === "string" ? [x] : Array.isArray(x) ? x.filter((e): e is string => typeof e === "string") : []);

/** A step's result as the action it called (`params`, which Home Assistant keeps for every action step), or undefined. */
function actionCall(result: Record<string, unknown> | undefined): ActionCall | undefined {
    const params = result?.params;
    if (!isRecord(params) || typeof params.domain !== "string" || typeof params.service !== "string") return undefined;
    const data = isRecord(params.service_data) ? params.service_data : {};
    const target = isRecord(params.target) ? params.target : {};
    return {action: `${params.domain}.${params.service}`, entities: [...new Set([...entityIds(target.entity_id), ...entityIds(data.entity_id)])], data};
}

/**
 * One c4_device run as Home Assistant traced it: a `trace/get` result (or the extended_dict of a saved trace), read
 * into the same shape as the local render's runs. The top-level variables come from the trigger step, whether it
 * passed from `condition/0`, and the LED calls, `hears`, the actions it called and the `stop` it ended on from
 * whichever action step has them, found by content rather than by path, so a change to the blueprint's action layout
 * doesn't break it. Throws when the trace has no trigger step, or when a passing run's variables say two things at
 * once (as readRun does).
 */
export function readTrace(trace: unknown): TracedRun {
    const whole = isRecord(trace) ? trace : {};
    const steps = isRecord(whole.trace) ? whole.trace : {};
    const triggerKey = Object.keys(steps).find((k) => /^trigger(\/\d+)?$/.test(k));
    if (!triggerKey) throw new Error("c4_device trace: it has no trigger step, so no top-level variables");
    const first = (key: string): StepEntry | undefined => (steps[key] as StepEntry[] | undefined)?.[0];
    const {this: _this, trigger: _trigger, context: _context, ...variables} = first(triggerKey)?.changed_variables ?? {};
    const passes = first("condition/0")?.result?.result === true;
    const entries = stepEntries(steps);
    const set = (name: string) => entries.find((e) => e.changed_variables && Object.hasOwn(e.changed_variables, name))?.changed_variables?.[name];
    const calls = set("calls");
    const hears = set("hears");
    const stop = entries.find((e) => typeof e.result?.stop === "string")?.result?.stop;
    const stepError = entries.find((e) => typeof e.error === "string")?.error;
    const error = typeof whole.error === "string" ? whole.error : stepError;
    return {
        ...readRun(variables, passes),
        leds: Array.isArray(calls) ? (calls as LedCall[]) : [],
        actions: entries.flatMap((e) => actionCall(e.result) ?? []),
        ...(typeof hears === "boolean" ? {hears} : {}),
        ...(typeof stop === "string" ? {stop} : {}),
        ...(typeof error === "string" && error ? {error} : {}),
        running: whole.state === "running",
    };
}

/** The look one LED gets from a run's led_status calls, by its name ("button_3") or number ("5"); undefined when no call names it. */
export function ledLook(calls: LedCall[], name: string): LedLook | undefined {
    const call = calls.find((c) => String(c.buttons).split(",").includes(String(name)));
    if (!call) return undefined;
    const {buttons: _buttons, ...look} = call;
    return look;
}
