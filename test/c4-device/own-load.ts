/**
 * c4_device's own-load steps as Home Assistant runs them: the steps after its
 * top-level choose, which keep the device's own load on (Keep its own load on)
 * and set the dimmer's own Default On Brightness (Night dim). What they record
 * is each call they make on the load, and each number they set.
 *
 * Only the step shapes those steps have are modelled: if (then / else),
 * variables, a repeat with while, wait_template, light.turn_on / switch.turn_on
 * on a list of entities, and number.set_value on one number. A number set is
 * reported back at once (the world holds its new value), so a wait for it ends
 * there and then. Any other step is refused by name, so an edit this does not
 * model fails instead of passing unseen.
 */

import type {Environment} from "minijinja-js";

import {conditionPasses, type HaWorld, isTemplate, renderValue, renderVariables} from "./engine";
import type {NumberWrite} from "./led-feedback";

type Step = Record<string, unknown>;

/** One call on the device's own load: the action, the entities it names, and its data when it has any. */
export interface LoadCall {
    action: string;
    entity_id: string[];
    data?: Record<string, unknown>;
}

/** What the own-load steps did. */
export interface OwnLoad {
    loads: LoadCall[];
    numbers: NumberWrite[];
}

/** The turn_on actions modelled, each with the data keys it may take. */
const TURN_ON: Record<string, string[]> = {"light.turn_on": ["brightness_pct"], "switch.turn_on": []};
/** Keys any step may have. */
const COMMON = ["alias", "enabled"];
/** A repeat that runs more passes than this is taken for one that never ends. */
const MAX_PASSES = 10;

function unmodelled(what: string): never {
    throw new Error(`c4-device: the own-load steps have a step this harness does not model (${what})`);
}

function isMapping(x: unknown): x is Record<string, unknown> {
    return !!x && typeof x === "object" && !Array.isArray(x);
}

/** Template conditions only, as a list. */
function templates(conditions: unknown): string[] {
    const list = [conditions].flat();
    for (const c of list) if (!isTemplate(c)) unmodelled(`condition ${JSON.stringify(c)}`);
    return list as string[];
}

/**
 * Run `steps` (a step list) from `vars`, the run's variables, in `world` (the one `env` reads): the calls they make on
 * the device's own load, and the numbers they set. A number set changes `world` for the steps after it.
 */
export function ownLoadSteps(env: Environment, world: HaWorld, steps: unknown[], vars: Record<string, unknown>): OwnLoad {
    const loads: LoadCall[] = [];
    const numbers: NumberWrite[] = [];

    /** The step's keys besides alias and enabled. */
    const keysOf = (step: Step) => Object.keys(step).filter((k) => !COMMON.includes(k));

    /** A turn_on on the entities its target renders to, with the data it takes. */
    const turnOn = (step: Step, now: Record<string, unknown>) => {
        const action = step.action as string;
        const keys = keysOf(step);
        if (keys.some((k) => !["action", "target", "data"].includes(k))) unmodelled(`${action} with ${keys.join(", ")}`);
        if (!isMapping(step.target) || Object.keys(step.target).join() !== "entity_id") unmodelled(`${action} with target ${JSON.stringify(step.target)}`);
        const target = renderValue(env, step.target, now, "action step", "target") as Record<string, unknown>;
        const entities = [target.entity_id].flat();
        if (!entities.length || entities.some((e) => typeof e !== "string" || !/^[a-z_]+\.\w+$/.test(e)))
            throw new Error(`c4-device: Home Assistant refuses ${action} on ${JSON.stringify(target.entity_id)}, and the run ends there`);
        const call: LoadCall = {action, entity_id: entities as string[]};
        if ("data" in step) {
            const data = renderValue(env, step.data, now, "action step", "data");
            if (!isMapping(data) || Object.keys(data).some((k) => !TURN_ON[action].includes(k))) unmodelled(`${action} with data ${JSON.stringify(data)}`);
            call.data = data;
        }
        loads.push(call);
    };

    /** A number.set_value on one number entity, which then reports the value. */
    const setNumber = (step: Step, now: Record<string, unknown>) => {
        const keys = keysOf(step);
        if (keys.some((k) => !["action", "target", "data", "continue_on_error"].includes(k)) || step.continue_on_error !== true)
            unmodelled(`number.set_value with ${keys.join(", ")}, continue_on_error ${JSON.stringify(step.continue_on_error)}`);
        if (!isMapping(step.target) || Object.keys(step.target).join() !== "entity_id" || !isMapping(step.data) || Object.keys(step.data).join() !== "value")
            unmodelled(`number.set_value with ${JSON.stringify({target: step.target, data: step.data})}`);
        const target = renderValue(env, step.target, now, "action step", "target") as Record<string, unknown>;
        const data = renderValue(env, step.data, now, "action step", "data") as Record<string, unknown>;
        if (typeof target.entity_id !== "string" || !target.entity_id.startsWith("number.") || typeof data.value !== "number" || !Number.isFinite(data.value))
            throw new Error(`c4-device: Home Assistant refuses number.set_value with ${JSON.stringify({target, data})}, and the run ends there`);
        numbers.push({entity_id: target.entity_id, value: data.value});
        world.states = {...world.states, [target.entity_id]: {state: String(data.value), attributes: world.states[target.entity_id]?.attributes ?? {}}};
    };

    // A variables step sets its names in the one scope the run's steps share (see ledSteps).
    const walk = (list: unknown, scope: Record<string, unknown>): Record<string, unknown> => {
        let now = scope;
        for (const step of [list ?? []].flat()) {
            if (!isMapping(step)) unmodelled(`step ${JSON.stringify(step)}`);
            if (step.enabled === false) continue;
            const keys = keysOf(step);
            if ("variables" in step && keys.length === 1) {
                if (!isMapping(step.variables)) unmodelled(`variables ${JSON.stringify(step.variables)}`);
                now = renderVariables(env, step.variables, now, "action step", true);
            } else if ("if" in step && keys.every((k) => ["if", "then", "else"].includes(k)) && "then" in step) {
                now = walk(templates(step.if).every((c) => conditionPasses(env, c, now)) ? step.then : step.else, now);
            } else if ("repeat" in step && keys.length === 1) {
                const r = step.repeat;
                if (!isMapping(r) || Object.keys(r).sort().join() !== "sequence,while") unmodelled(`repeat ${JSON.stringify(r)}`);
                const outer = "repeat" in now ? {repeat: now.repeat} : {};
                for (let index = 1; ; index++) {
                    if (index > MAX_PASSES) throw new Error(`c4-device: an own-load repeat ran ${MAX_PASSES} passes and would not stop`);
                    const pass = {...now, repeat: {first: index === 1, index}};
                    if (!templates(r.while).every((c) => conditionPasses(env, c, pass))) break;
                    now = walk(r.sequence, pass);
                }
                const {repeat: _pass, ...after} = now;
                now = {...after, ...outer};
            } else if ("wait_template" in step && keys.every((k) => ["wait_template", "timeout"].includes(k))) {
                // Nothing else happens meanwhile: the wait ends now if it is met, else at its timeout, and the run goes on.
                templates(step.wait_template).every((c) => conditionPasses(env, c, now));
            } else if (typeof step.action === "string" && Object.hasOwn(TURN_ON, step.action)) {
                turnOn(step, now);
            } else if (step.action === "number.set_value") {
                setNumber(step, now);
            } else unmodelled(keys.length ? keys.join(", ") : "an empty step");
        }
        return now;
    };
    walk(steps, vars);
    return {loads, numbers};
}
