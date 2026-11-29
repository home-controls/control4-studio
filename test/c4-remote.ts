/**
 * What c4_remote does when its remote sends something, as Home Assistant decides it: the committed blueprint
 * (blueprints/c4_remote.yaml) rendered by the engine that stands in for HA's (c4-device/engine.ts), over a fake HA
 * holding the remote and the entities its inputs name. Unlike c4-device.ts, it runs the actions too: the choose
 * branches, and each service call a run makes.
 *
 *   const r = c4Remote({inputs: {preset: "apple_tv", remote_target: "remote.apple_tv"}});
 *   r.press("select")    // [{action: "remote.send_command", target: {entity_id: "remote.apple_tv"}, data: {command: ["select"]}}]
 *   r.hold("up")         // the same again: the arrows repeat while held
 *   r.play("sr250_key_press_hold_release")   // what each step of a recorded run made c4_remote do
 *
 * Keys are named as the remote names them (control4-z2m's contract): an SR260's Rewind key is `reverse`.
 */

import {c4RemoteBlueprint, kindOf, substitute} from "./c4-device/blueprint";
import {conditionPasses, type HaState, type HaWorld, haEnvironment, renderText, renderValue, renderVariables} from "./c4-device/engine";
import {actionsOf, commandOf, declaredEventTypes, eventTypeOf, modelInfo, remoteRun} from "./contract";

export type Model = "C4-SR250B" | "C4-SR260";
/** number = a media player with those supported_features; string = the state; null = no such entity. */
export type StateSpec = number | string | null | {state: string; attributes?: Record<string, unknown>};

/** A key's inputs, by their names without the key's prefix. */
export interface KeyInputs {
    command?: string;
    action?: unknown[];
}

export interface RemoteSetup {
    /** Its model_id. Default C4-SR260. */
    model?: Model;
    /** Each key's command and action, by c4_remote's name for the key (`rewind`, not the SR260's `reverse`). */
    keys?: Record<string, KeyInputs>;
    /** Every other input by its blueprint name (preset, remote_target, volume_target, ...). An input left out takes its default. */
    inputs?: Record<string, unknown>;
    /** The world before the event. Every entity an input names exists, "off", unless given here. */
    states?: Record<string, StateSpec>;
}

/** A service call a run makes. */
export interface Call {
    action: string;
    target?: unknown;
    data?: unknown;
}

/** One run c4_remote starts. */
export interface RemoteRun {
    /** The trigger that started it. */
    trigger: string;
    /** Whether it got past the automation's condition. */
    passes: boolean;
    calls: Call[];
    /** Its variables, as rendered. */
    variables: Record<string, unknown>;
}

/** What one step of a recorded remote run made c4_remote do. */
export interface PlayedStep {
    /** What the remote sent (or the list it was asked to show). */
    step: string;
    runs: RemoteRun[];
    calls: Call[];
}

export interface C4Remote {
    readonly model: Model;
    /** The calls the key's press makes. */
    press(key: string): Call[];
    /** The calls one tick of the key held down makes. */
    hold(key: string): Call[];
    /** The calls the key's release makes. */
    release(key: string): Call[];
    /** Every run an event the remote's events entity reports starts, in trigger order. */
    runs(payload: Record<string, unknown>): RemoteRun[];
    /** The payload the extension publishes for one of the remote's actions (`select_press`, `motion_wake`). */
    payload(action: string): Record<string, unknown>;
    /**
     * Replays the contract's recorded run: what each step made c4_remote do, each from the setup's world. Only events
     * from the remote recorded for this model reach it.
     */
    play(name: string): PlayedStep[];
}

interface Automation {
    variables: Record<string, unknown>;
    condition?: unknown[];
    trigger: Record<string, unknown>[];
    action: Step[];
}

type Step = Record<string, unknown>;

const DEVICE_ID = "c4_remote_under_test";
const DEVICE_NAME = "Test remote";
const EVENTS_ENTITY = "event.test_remote_control4_events";
/** Each model's remote at the IEEE the contract's recorded runs use for it. */
const IEEE: Record<Model, string> = {"C4-SR250B": "0x000fff00000000e1", "C4-SR260": "0x000fff00000000e2"};

/** An action that does something; what it does is recorded, as any call is. */
export const anyAction: unknown[] = [{action: "script.turn_on", target: {entity_id: "script.any"}}];

function haState(spec: Exclude<StateSpec, null>): HaState {
    if (typeof spec === "number") return {state: "on", attributes: {supported_features: spec}};
    if (typeof spec === "string") return {state: spec, attributes: {}};
    return {state: spec.state, attributes: {...spec.attributes}};
}

/** A template condition, or a list of them: all must pass. */
function conditionsPass(env: ReturnType<typeof haEnvironment>, conditions: unknown, vars: Record<string, unknown>): boolean {
    return [conditions ?? []].flat().every((c) => conditionPasses(env, c, vars));
}

/** Runs `steps` as a script does, adding each service call to `calls`; "stop" when a step ended the run. */
function runSteps(env: ReturnType<typeof haEnvironment>, steps: Step[], vars: Record<string, unknown>, calls: Call[]): "stop" | undefined {
    for (const step of steps) {
        if ("choose" in step) {
            const branch = (step.choose as Step[]).find((o) => conditionsPass(env, o.conditions, vars));
            const sequence = (branch ? branch.sequence : step.default) as Step[] | undefined;
            if (sequence && runSteps(env, sequence, vars, calls) === "stop") return "stop";
        } else if ("action" in step) {
            const {action, target, data, ...rest} = step;
            const unknownKeys = Object.keys(rest).filter((k) => !["continue_on_error", "alias", "enabled"].includes(k));
            if (unknownKeys.length) throw new Error(`c4-remote: a service call with ${unknownKeys.join(", ")} is not modelled`);
            const call: Call = {action: renderText(env, String(action), vars, "action step", "action")};
            if (target !== undefined) call.target = renderValue(env, target, vars, "action step", "target");
            if (data !== undefined) call.data = renderValue(env, data, vars, "action step", "data");
            calls.push(call);
        } else if ("stop" in step) return "stop";
        else throw new Error(`c4-remote: a step this harness doesn't model: ${JSON.stringify(step)}`);
    }
    return undefined;
}

export function c4Remote(setup: RemoteSetup = {}): C4Remote {
    const bp = c4RemoteBlueprint();
    const model = setup.model ?? "C4-SR260";
    const info = modelInfo(model);
    if (!info || info.model !== model) throw new Error(`c4-remote: '${model}' is not a model_id Home Assistant shows for a Control4 remote`);
    const offered = bp.inputs.get("remote")?.models ?? [];
    if (!offered.includes(model)) throw new Error(`c4-remote: c4_remote's remote selector does not offer '${model}'; it takes ${offered.join(", ")}`);

    const given: Record<string, unknown> = {...setup.inputs};
    for (const [key, inputs] of Object.entries(setup.keys ?? {})) {
        for (const [k, v] of Object.entries(inputs)) {
            const name = `${key}_${k}`;
            if (name in given) throw new Error(`c4-remote: ${name} is given twice, under keys and in inputs`);
            given[name] = v;
        }
    }
    for (const name of Object.keys(given)) {
        if (!bp.inputs.has(name) || name === "remote") throw new Error(`c4-remote: c4_remote has no input '${name}' to set`);
    }
    const inputs: Record<string, unknown> = {};
    for (const [name, decl] of bp.inputs) inputs[name] = decl.default;
    Object.assign(inputs, given, {remote: DEVICE_ID});
    const automation = substitute(bp.automation, inputs) as Automation;

    const states: Record<string, HaState> = {};
    for (const [name, decl] of bp.inputs) {
        if (!decl.entity) continue;
        for (const e of [inputs[name]].flat()) if (typeof e === "string" && e) states[e] = {state: "off", attributes: {}};
    }
    states[EVENTS_ENTITY] = {state: "2026-11-29T12:00:00.000+00:00", attributes: {event_types: declaredEventTypes(model)}};
    for (const [entity, spec] of Object.entries(setup.states ?? {})) {
        if (spec === null) delete states[entity];
        else states[entity] = haState(spec);
    }
    const ieee = IEEE[model];
    const world: HaWorld = {
        devices: {
            [DEVICE_ID]: {identifiers: [["mqtt", `zigbee2mqtt_${ieee}`]], model_id: model, name: DEVICE_NAME, entities: [EVENTS_ENTITY]},
        },
        states,
        time: "12:00:00",
    };

    const run = (trigger: Record<string, unknown>, now: Record<string, HaState>): RemoteRun => {
        const env = haEnvironment({...world, states: now});
        const vars = renderVariables(env, automation.variables, {this: null, trigger});
        const passes = conditionsPass(env, automation.condition, vars);
        const calls: Call[] = [];
        if (passes) runSteps(env, automation.action, vars, calls);
        const {this: _this, trigger: _trigger, ...variables} = vars;
        return {trigger: String(trigger.id), passes, calls, variables};
    };

    /**
     * The remote's events entity reports the event: event.received, for each trigger that listens for its type, when
     * the entity declares the type (Home Assistant drops any other).
     */
    const runs = (payload: Record<string, unknown>): RemoteRun[] => {
        if (payload.model !== undefined && payload.model !== model) throw new Error(`c4-remote: a ${payload.model} event, but the remote is a ${model}`);
        const before = states[EVENTS_ENTITY];
        const type = eventTypeOf(model, String(payload.command));
        if (!before || !(before.attributes.event_types as string[]).includes(type)) return [];
        const after: HaState = {
            state: "2026-11-29T12:00:01.000+00:00",
            attributes: {...payload, event_type: type, event_types: before.attributes.event_types},
        };
        const now = {...states, [EVENTS_ENTITY]: after};
        const out: RemoteRun[] = [];
        automation.trigger.forEach((t, idx) => {
            if (kindOf(t) !== "event.received" || !(t.options as {event_type: string[]}).event_type.includes(type)) return;
            out.push(
                run(
                    {
                        platform: "event.received",
                        id: t.id,
                        idx: String(idx),
                        entity_id: EVENTS_ENTITY,
                        from_state: {entity_id: EVENTS_ENTITY, ...before},
                        to_state: {entity_id: EVENTS_ENTITY, ...after},
                    },
                    now,
                ),
            );
        });
        return out;
    };

    const payload = (action: string): Record<string, unknown> => {
        if (!actionsOf(model).includes(action)) throw new Error(`c4-remote: a ${model} never sends '${action}'`);
        const m = /^(.+)_(press|hold|release)$/.exec(action);
        const base = {ieee, device: DEVICE_NAME, model, action, command: commandOf(model, action)};
        return m ? {...base, button: m[1], gesture: m[2]} : base;
    };
    const callsOf = (action: string) => runs(payload(action)).flatMap((r) => r.calls);

    return {
        model,
        press: (key) => callsOf(`${key}_press`),
        hold: (key) => callsOf(`${key}_hold`),
        release: (key) => callsOf(`${key}_release`),
        runs,
        payload,
        play(name) {
            return remoteRun(name).map((step) => {
                // The remote under test is the one recorded at its IEEE; another remote's events reach another device's entity.
                const played = step.published.filter((e) => e.ieee === ieee).flatMap((e) => runs(e));
                const what = "frame" in step ? step.frame : `show_list ${JSON.stringify(step.showList)}`;
                return {step: what, runs: played, calls: played.flatMap((r) => r.calls)};
            });
        },
    };
}
