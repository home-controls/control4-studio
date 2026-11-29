/**
 * c4_device's own-load steps as Home Assistant runs them: the steps after its
 * top-level choose, which keep the device's own load on (Keep its own load on).
 * What they record is each call they make on the load.
 *
 * Only the step shapes those steps have are modelled: if (then / else),
 * variables, and light.turn_on / switch.turn_on on a list of entities. Any
 * other step is refused by name, so an edit this does not model fails instead
 * of passing unseen.
 */

import type {Environment} from "minijinja-js";

import {conditionPasses, isTemplate, renderValue, renderVariables} from "./engine";

type Step = Record<string, unknown>;

/** One call on the device's own load: the action, the entities it names, and its data when it has any. */
export interface LoadCall {
    action: string;
    entity_id: string[];
    data?: Record<string, unknown>;
}

/** The actions modelled, each with the data keys it may take. */
const TURN_ON: Record<string, string[]> = {"light.turn_on": ["brightness_pct"], "switch.turn_on": []};
/** Keys any step may have. */
const COMMON = ["alias", "enabled"];

function unmodelled(what: string): never {
    throw new Error(`c4-device: the own-load steps have a step this harness does not model (${what})`);
}

function isMapping(x: unknown): x is Record<string, unknown> {
    return !!x && typeof x === "object" && !Array.isArray(x);
}

/** Run `steps` (a step list) from `vars`, the run's variables: the calls they make on the device's own load. */
export function ownLoadSteps(env: Environment, steps: unknown[], vars: Record<string, unknown>): LoadCall[] {
    const calls: LoadCall[] = [];

    /** A turn_on on the entities its target renders to, with the data it takes. */
    const turnOn = (step: Step, now: Record<string, unknown>) => {
        const action = step.action as string;
        const keys = Object.keys(step).filter((k) => !COMMON.includes(k));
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
        calls.push(call);
    };

    // A variables step sets its names in the one scope the run's steps share (see ledSteps).
    const walk = (list: unknown, scope: Record<string, unknown>): Record<string, unknown> => {
        let now = scope;
        for (const step of [list ?? []].flat()) {
            if (!isMapping(step)) unmodelled(`step ${JSON.stringify(step)}`);
            if (step.enabled === false) continue;
            const keys = Object.keys(step).filter((k) => !COMMON.includes(k));
            if ("variables" in step && keys.length === 1) {
                if (!isMapping(step.variables)) unmodelled(`variables ${JSON.stringify(step.variables)}`);
                now = renderVariables(env, step.variables, now, "action step", true);
            } else if ("if" in step && keys.every((k) => ["if", "then", "else"].includes(k)) && "then" in step) {
                const conditions = [step.if].flat();
                for (const c of conditions) if (!isTemplate(c)) unmodelled(`if condition ${JSON.stringify(c)}`);
                now = walk(conditions.every((c) => conditionPasses(env, c, now)) ? step.then : step.else, now);
            } else if (typeof step.action === "string" && Object.hasOwn(TURN_ON, step.action)) {
                turnOn(step, now);
            } else unmodelled(keys.length ? keys.join(", ") : "an empty step");
        }
        return now;
    };
    walk(steps, vars);
    return calls;
}
