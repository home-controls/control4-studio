/**
 * c4_device's TAP branch as Home Assistant runs it: the service calls a button's
 * single tap makes on its targets, from the targets' states when it runs.
 *
 * Only the step shapes the branch has are modelled: variables, choose (template
 * conditions, a sequence, a default), if (then / else), and the service calls
 * light.turn_on, homeassistant.turn_on and homeassistant.turn_<want> (its name
 * may be a template), each with a target of entity ids and optional data. Any
 * other step is refused by name, so an edit this does not model fails instead
 * of passing unseen.
 */

import type {Environment} from "minijinja-js";

import {conditionPasses, isTemplate, renderText, renderValue, renderVariables} from "./engine";

type Step = Record<string, unknown>;

/** One service call a tap makes. */
export interface TapCall {
    /** The service, rendered: "light.turn_on", "homeassistant.turn_off", ... */
    action: string;
    entities: string[];
    /** Its data, rendered; {} when it has none. */
    data: Record<string, unknown>;
}

const COMMON = ["alias", "enabled"];
const SERVICES = ["light.turn_on", "homeassistant.turn_on", "homeassistant.turn_off"];

function unmodelled(what: string): never {
    throw new Error(`c4-device: the TAP branch has a step this harness does not model (${what})`);
}

const isMapping = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

/** Whether every one of a choose option's or an if's conditions passes; each must be a template. */
function allPass(env: Environment, conditions: unknown, now: Record<string, unknown>): boolean {
    const list = [conditions].flat();
    for (const c of list) if (!isTemplate(c)) unmodelled(`condition ${JSON.stringify(c)}`);
    return list.every((c) => conditionPasses(env, c, now));
}

/** The TAP branch's steps run from `vars`, the run's variables: the calls the tap makes, in order. */
export function tapSteps(env: Environment, steps: unknown, vars: Record<string, unknown>): TapCall[] {
    const out: TapCall[] = [];
    const walk = (list: unknown, scope: Record<string, unknown>): Record<string, unknown> => {
        let now = scope;
        for (const step of [list ?? []].flat()) {
            if (!isMapping(step)) unmodelled(`step ${JSON.stringify(step)}`);
            if (step.enabled === false) continue;
            const keys = Object.keys(step).filter((k) => !COMMON.includes(k));
            const has = (...allowed: string[]) => keys.every((k) => allowed.includes(k));
            if ("variables" in step && keys.length === 1) {
                if (!isMapping(step.variables)) unmodelled(`variables ${JSON.stringify(step.variables)}`);
                now = renderVariables(env, step.variables, now, "action step", true);
            } else if ("choose" in step && has("choose", "default")) {
                const options = step.choose;
                if (!Array.isArray(options)) unmodelled(`choose ${JSON.stringify(options)}`);
                const picked = options.find((o) => {
                    if (!isMapping(o) || !("conditions" in o) || !Array.isArray(o.sequence)) unmodelled(`choose option ${JSON.stringify(o)}`);
                    return allPass(env, o.conditions, now);
                }) as Step | undefined;
                walk(picked ? picked.sequence : step.default, now);
            } else if ("if" in step && "then" in step && has("if", "then", "else")) {
                walk(allPass(env, step.if, now) ? step.then : step.else, now);
            } else if (typeof step.action === "string" && has("action", "target", "data")) {
                const action = renderText(env, step.action, now, "action step", "action");
                if (!SERVICES.includes(action)) unmodelled(`action ${action}`);
                if (!isMapping(step.target) || Object.keys(step.target).join() !== "entity_id") unmodelled(`target ${JSON.stringify(step.target)}`);
                const entities = [(renderValue(env, step.target, now, "action step", "target") as {entity_id: unknown}).entity_id].flat();
                if (entities.some((e) => typeof e !== "string")) unmodelled(`target ${JSON.stringify(entities)}`);
                const data = step.data === undefined ? {} : renderValue(env, step.data, now, "action step", "data");
                if (!isMapping(data)) unmodelled(`data ${JSON.stringify(step.data)}`);
                out.push({action, entities: entities as string[], data});
            } else unmodelled(keys.length ? keys.join(", ") : "an empty step");
        }
        return now;
    };
    walk(steps, vars);
    return out;
}
