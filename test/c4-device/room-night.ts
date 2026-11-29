/**
 * c4_device's Room Night Mode tap as Home Assistant runs it: the room switches it
 * toggles, the button's lights it turns off, the blink it asks the extension for
 * and the c4_led_refresh it fires so the room's devices repaint.
 *
 * Only the step shapes the branch has are modelled: variables, if (then / else),
 * light.turn_off on a list of lights, input_boolean.turn_on / turn_off (its name
 * may be a template) on a list of switches, the c4_led_refresh event, and an
 * led_effect request published to the extension. Any other step is refused by
 * name, so an edit this does not model fails instead of passing unseen.
 */

import type {Environment} from "minijinja-js";

import {conditionPasses, isTemplate, renderText, renderValue, renderVariables} from "./engine";

type Step = Record<string, unknown>;

/** What a Room Night Mode tap does. */
export interface RoomNight {
    /** The room switches it toggles, in the order it names them. */
    switches: string[];
    /** Where it turns them: "on" into night, "off" back to normal; null when it has none to turn. */
    to: "on" | "off" | null;
    /** The lights it turns off. */
    lightsOff: string[];
    /** The colour the device's LEDs blink to confirm; null when it asks for no blink. */
    blink: string | null;
    /** It fires c4_led_refresh, so the devices in those rooms repaint. */
    refresh: boolean;
}

const COMMON = ["alias", "enabled"];

function unmodelled(what: string): never {
    throw new Error(`c4-device: Room Night Mode has a step this harness does not model (${what})`);
}

const isMapping = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

/** The entity ids a step's target names: target {entity_id}, rendered to a list. */
function targetOf(env: Environment, step: Step, now: Record<string, unknown>): string[] {
    if (!isMapping(step.target) || Object.keys(step.target).join() !== "entity_id") unmodelled(`target ${JSON.stringify(step.target)}`);
    const entities = [(renderValue(env, step.target, now, "action step", "target") as {entity_id: unknown}).entity_id].flat();
    if (entities.some((e) => typeof e !== "string")) unmodelled(`target ${JSON.stringify(entities)}`);
    return entities as string[];
}

/**
 * The Room Night Mode branch's steps run from `vars`, the run's variables, for the device at `ieee`: what the tap does.
 * A blink must be one led_effect request naming only this device.
 */
export function roomNightSteps(env: Environment, steps: unknown, vars: Record<string, unknown>, ieee: string): RoomNight {
    const out: RoomNight = {switches: [], to: null, lightsOff: [], blink: null, refresh: false};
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
            } else if ("if" in step && "then" in step && has("if", "then", "else")) {
                const conditions = [step.if].flat();
                for (const c of conditions) if (!isTemplate(c)) unmodelled(`if condition ${JSON.stringify(c)}`);
                now = walk(conditions.every((c) => conditionPasses(env, c, now)) ? step.then : step.else, now);
            } else if (step.action === "light.turn_off" && has("action", "target", "continue_on_error")) {
                out.lightsOff.push(...targetOf(env, step, now));
            } else if (typeof step.action === "string" && /^input_boolean\.turn_/.test(step.action) && has("action", "target")) {
                const action = renderText(env, step.action, now, "action step", "action");
                if (action !== "input_boolean.turn_on" && action !== "input_boolean.turn_off") unmodelled(`action ${action}`);
                out.switches.push(...targetOf(env, step, now));
                out.to = action === "input_boolean.turn_on" ? "on" : "off";
            } else if (step.event === "c4_led_refresh" && has("event", "event_data")) {
                renderValue(env, step.event_data, now, "action step", "event_data");
                out.refresh = true;
            } else if (step.action === "mqtt.publish" && has("action", "data")) {
                const data = step.data as Record<string, unknown>;
                if (!isMapping(data) || Object.keys(data).sort().join() !== "payload,topic") unmodelled(`mqtt.publish with ${JSON.stringify(data)}`);
                const topic = renderText(env, String(data.topic), now, "action step", "topic");
                const payload = JSON.parse(renderText(env, String(data.payload), now, "action step", "payload"));
                if (topic !== "control4/request/led_effect" || JSON.stringify(payload.devices) !== JSON.stringify([ieee]) || payload.effect !== "blink")
                    unmodelled(`mqtt.publish of ${JSON.stringify(payload)} on ${topic}`);
                out.blink = String(payload.color);
            } else unmodelled(keys.length ? keys.join(", ") : "an empty step");
        }
        return now;
    };
    walk(steps, vars);
    return out;
}
