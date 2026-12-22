/**
 * c4_device's hold-to-dim once the hold is known, as Home Assistant runs it: the
 * direction, the Smooth hold's level moves and stops (each publish on a
 * Zigbee2MQTT topic), and the lights the stepped loop ramps, each from its level.
 *
 * Only the step shapes the hold has are modelled: variables, its condition, a
 * for_each repeat that publishes once per topic, and the if that runs the
 * stepped loop (ramp_from, when it has lights) or else waits for the release.
 * The loop itself is not run: ramp_from says what it ramps and from where, and
 * its until, after a first step with no release heard, whether it goes on. Any
 * other step is refused by name, so an edit this does not model fails instead
 * of passing unseen.
 */

import type {Environment} from "minijinja-js";

import {conditionPasses, renderText, renderValue, renderVariables} from "./engine";

type Step = Record<string, unknown>;

/** What a hold does once it is known to be one. */
export interface Ramp {
    /** It goes past its condition: false when dimming lights that are all off, or with no light to ramp. */
    ramps: boolean;
    /** 1 brightens, -1 dims. */
    dir: number;
    /** Smooth: the payload each Zigbee2MQTT topic gets as the hold starts, by topic; {} for none. */
    moves: Record<string, unknown>;
    /** Smooth: the payload each of those topics gets on release. */
    stops: Record<string, unknown>;
    /** The lights that step, each with the level (0-255) it steps from; {} for none. */
    steps: Record<string, number>;
    /** It is over once its first calls are answered, with no release heard: the button was let go meanwhile. */
    overAtOnce?: true;
}

function unmodelled(what: string): never {
    throw new Error(`c4-device: the hold has a step this harness does not model (${what})`);
}

const isMapping = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

/**
 * The topic and payload of each publish a for_each repeat makes: its sequence is
 * one mqtt.publish with a topic and a payload, run once per item.
 */
function publishes(env: Environment, repeat: unknown, vars: Record<string, unknown>): Record<string, unknown> {
    if (!isMapping(repeat) || !("for_each" in repeat) || !Array.isArray(repeat.sequence) || repeat.sequence.length !== 1)
        unmodelled(`repeat ${JSON.stringify(repeat)}`);
    const step = repeat.sequence[0] as Step;
    const data = step.data as Step | undefined;
    if (step.action !== "mqtt.publish" || !isMapping(data) || typeof data.topic !== "string" || typeof data.payload !== "string")
        unmodelled(`repeat of ${JSON.stringify(step)}`);
    const items = renderValue(env, repeat.for_each, vars, "action step", "for_each");
    if (!Array.isArray(items)) unmodelled(`repeat for_each that renders ${JSON.stringify(items)}`);
    const out: Record<string, unknown> = {};
    items.forEach((item, i) => {
        const now = {...vars, repeat: {first: i === 0, index: i + 1, last: i === items.length - 1, item}};
        const topic = renderText(env, data.topic as string, now, "action step", "topic");
        out[topic] = JSON.parse(renderText(env, data.payload as string, now, "action step", "payload"));
    });
    return out;
}

/** Whether the hold goes on after its first calls: the stepped loop's until, or the if around the Smooth hold's wait. */
function goesOn(env: Environment, steps: unknown, vars: Record<string, unknown>): boolean {
    const [step, ...more] = (steps ?? []) as Step[];
    if (more.length) unmodelled(`more than one step in the if's then or else`);
    if (isMapping(step?.repeat) && Array.isArray(step.repeat.until)) {
        const after = {...vars, wait: {trigger: null, remaining: 0, completed: false}, repeat: {first: true, index: 1}};
        return !step.repeat.until.every((c) => conditionPasses(env, c, after));
    }
    if (step && "wait_for_trigger" in step) return true;
    if (step && "if" in step && !("else" in step) && Array.isArray(step.then) && step.then.length === 1 && "wait_for_trigger" in (step.then[0] as Step))
        return conditionPasses(env, step.if, vars);
    return unmodelled(`if around ${JSON.stringify(step)}`);
}

/** The hold's steps (`then`, once the hold is known) run from `vars`, the run's variables; `meanwhile`: what happens while its first calls are answered. */
export function holdRamp(env: Environment, steps: Step[], vars: Record<string, unknown>, meanwhile: () => void): Ramp {
    let now = vars;
    let stepped = false;
    const ramp: Ramp = {ramps: true, dir: 0, moves: {}, stops: {}, steps: {}};
    for (const step of steps) {
        if (isMapping(step.variables)) {
            now = renderVariables(env, step.variables, now, "action step", true);
            ramp.dir = Number(now.dir);
        } else if ("condition" in step) {
            if (!conditionPasses(env, step.condition, now)) return {...ramp, ramps: false};
        } else if ("repeat" in step) {
            // The publishes before the stepped loop start the moves; those after it stop them.
            Object.assign(stepped ? ramp.stops : ramp.moves, publishes(env, step.repeat, now));
        } else if ("if" in step && "then" in step && "else" in step) {
            meanwhile();
            const steps = conditionPasses(env, step.if, now);
            if (steps) ramp.steps = {...(now.ramp_from as Record<string, number>)};
            if (!goesOn(env, steps ? step.then : step.else, now)) ramp.overAtOnce = true;
            stepped = true;
        } else unmodelled(Object.keys(step).join(", "));
    }
    return ramp;
}
