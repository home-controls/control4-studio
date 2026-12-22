/**
 * c4_device's fan hold once the hold is known, as Home Assistant runs it: which
 * way it steps, the fans it starts at their lowest speed, what its first step
 * does, and how many steps and how often at most.
 *
 * Only the step shapes the fan hold has are modelled: variables, a condition,
 * if (then / else), a for_each repeat of fan.turn_on, wait_for_trigger (no
 * release is heard), and the stepping repeat, of which only the first pass is
 * run, and its until, whether it goes on. A condition that isn't met ends the
 * block of steps it is in and no more, as Home Assistant has it. A fan turned on reports the speed it was
 * told at once. Any other step is refused by name, so an edit this does not
 * model fails instead of passing unseen.
 */

import type {Environment} from "minijinja-js";

import {conditionPasses, type HaWorld, isTemplate, renderText, renderValue, renderVariables} from "./engine";

type Step = Record<string, unknown>;

/** What a fan hold does once it is known to be one. */
export interface FanHold {
    /** It goes past its condition: false with no fan that has speeds, or stepping down with every fan off. */
    holds: boolean;
    /** 1 steps up, -1 down. */
    dir: number;
    /** The fans it steps (those with speeds). */
    fans: string[];
    /** The fans it turns on first, each at the speed (%) it starts at. */
    startsAt: Record<string, number>;
    /** Its first step: the action and the fans it names; null when it has none to step. */
    first: {action: string; fans: string[]} | null;
    /** The most steps it takes, in case the release is lost. */
    steps: number;
    /** Seconds between steps. */
    tick: number;
    /** It is over after its first step, with no release heard and more to step: the button was let go meanwhile. */
    overAtOnce?: true;
}

const COMMON = ["alias", "enabled"];
const isMapping = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

function unmodelled(what: string): never {
    throw new Error(`c4-device: the fan hold has a step this harness does not model (${what})`);
}

/** The fan hold's steps (the `then` once the hold is known) run from `vars` in `world`, the one `env` reads; `meanwhile`: what happens while a call is answered. */
export function fanHoldSteps(env: Environment, world: HaWorld, steps: unknown, vars: Record<string, unknown>, meanwhile: () => void): FanHold {
    const out: FanHold = {holds: true, dir: 0, fans: [], startsAt: {}, first: null, steps: 0, tick: 0};
    const templates = (c: unknown) => {
        const list = [c].flat();
        for (const x of list) if (!isTemplate(x)) unmodelled(`condition ${JSON.stringify(x)}`);
        return list as string[];
    };
    const walk = (list: unknown, scope: Record<string, unknown>, pass?: number): Record<string, unknown> => {
        let now = scope;
        for (const step of [list ?? []].flat()) {
            if (!isMapping(step)) unmodelled(`step ${JSON.stringify(step)}`);
            const keys = Object.keys(step).filter((k) => !COMMON.includes(k));
            const has = (...allowed: string[]) => keys.every((k) => allowed.includes(k));
            if ("variables" in step && keys.length === 1) {
                now = renderVariables(env, step.variables as Record<string, unknown>, now, "action step", true);
                if ("fan_steps" in (step.variables as Step)) {
                    out.fans = Object.keys(now.fan_steps as Record<string, unknown>);
                    out.dir = Number(now.fan_dir);
                    out.steps = Number(now.fan_max);
                }
            } else if ("condition" in step && keys.length === 1) {
                if (!templates(step.condition).every((c) => conditionPasses(env, c, now))) {
                    if (pass === undefined && out.first === null && Object.keys(out.startsAt).length === 0) out.holds = false;
                    break;
                }
            } else if ("if" in step && "then" in step && has("if", "then", "else")) {
                now = walk(templates(step.if).every((c) => conditionPasses(env, c, now)) ? step.then : step.else, now, pass);
            } else if ("wait_for_trigger" in step && has("wait_for_trigger", "timeout")) {
                // No release comes: the hold goes on, and the wait ends at its timeout.
                out.tick = Number(renderValue(env, step.timeout, now, "action step", "timeout"));
                now = {...now, wait: {trigger: null, remaining: 0, completed: false}};
            } else if ("repeat" in step && keys.length === 1) {
                const r = step.repeat as Step;
                if (isMapping(r) && "for_each" in r && Object.keys(r).sort().join() === "for_each,sequence") {
                    const items = renderValue(env, r.for_each, now, "action step", "for_each");
                    if (!Array.isArray(items)) unmodelled(`repeat for_each that renders ${JSON.stringify(items)}`);
                    items.forEach((item, i) => {
                        walk(r.sequence, {...now, repeat: {first: i === 0, index: i + 1, last: i === items.length - 1, item}}, pass);
                    });
                } else if (isMapping(r) && Object.keys(r).sort().join() === "sequence,until") {
                    // The stepping loop: its first pass only.
                    now = walk(r.sequence, {...now, repeat: {first: true, index: 1}}, 1);
                    const over = templates(r.until).some((c) => conditionPasses(env, c, now));
                    if (over && out.first && out.steps > 1) out.overAtOnce = true;
                } else unmodelled(`repeat ${JSON.stringify(r)}`);
            } else if (step.action === "fan.turn_on" && has("action", "target", "data")) {
                const target = renderValue(env, step.target, now, "action step", "target") as {entity_id: string};
                const data = renderValue(env, step.data, now, "action step", "data") as {percentage: number};
                if (
                    typeof target.entity_id !== "string" ||
                    !isMapping(data) ||
                    Object.keys(data).join() !== "percentage" ||
                    typeof data.percentage !== "number"
                )
                    unmodelled(`fan.turn_on with ${JSON.stringify({target, data})}`);
                out.startsAt[target.entity_id] = data.percentage;
                const was = world.states[target.entity_id];
                world.states = {
                    ...world.states,
                    [target.entity_id]: {state: "on", attributes: {...(was?.attributes ?? {}), percentage: data.percentage}},
                };
                meanwhile();
            } else if (typeof step.action === "string" && /^fan\./.test(step.action) && has("action", "target")) {
                const action = renderText(env, step.action, now, "action step", "action");
                if (action !== "fan.increase_speed" && action !== "fan.decrease_speed") unmodelled(`action ${action}`);
                const fans = [(renderValue(env, step.target, now, "action step", "target") as {entity_id: unknown}).entity_id].flat() as string[];
                if (pass === 1) out.first = {action, fans};
                meanwhile();
            } else unmodelled(keys.length ? keys.join(", ") : "an empty step");
        }
        return now;
    };
    walk(steps, vars);
    return out;
}
