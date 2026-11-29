/**
 * What c4_remote does when its remote sends something, or the world around it changes, as Home Assistant decides it:
 * the committed blueprint (blueprints/c4_remote.yaml) rendered by the engine that stands in for HA's
 * (c4-device/engine.ts), over a fake HA holding the remote and the entities its inputs name. Unlike c4-device.ts, it
 * runs the actions too: choose and if, variables, delays and waits, and each service call a run makes.
 *
 *   const r = c4Remote({inputs: {preset: "apple_tv", remote_target: "remote.apple_tv"}});
 *   r.press("select")    // [{action: "remote.send_command", target: {entity_id: "remote.apple_tv"}, data: {command: ["select"]}}]
 *   r.hold("up")         // the same again: the arrows repeat while held
 *   r.play("sr250_key_press_hold_release")   // what each step of a recorded run made c4_remote do
 *   screenOf(r.change("media_player.tv", "paused"))   // {text_color: "#ffc000"}: what it sent the screen
 *
 * Keys are named as the remote names them (control4-z2m's contract): an SR260's Rewind key is `reverse`.
 */

import type {Environment} from "minijinja-js";

import {committedBlueprint, kindOf, substitute} from "./c4-device/blueprint";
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
    /** Every other input by its blueprint name (preset, remote_target, screen_player, ...). An input left out takes its default. */
    inputs?: Record<string, unknown>;
    /**
     * The world before the event. Every entity an input names exists, "off", unless given here. The remote's own
     * entities are ROOM, LINE2 and (an SR260's) COLOR, with no state unless given.
     */
    states?: Record<string, StateSpec>;
    /** The area registry: each area's name by its id; none unless given. */
    areas?: Record<string, string>;
    /** The remote's area, by id; none unless given. */
    area?: string;
    /** Entity registry areas (an input_text's own area, say); none unless given. */
    entityAreas?: Record<string, string>;
}

/** A service call a run makes. */
export interface Call {
    action: string;
    target?: unknown;
    data?: unknown;
}

/** One run c4_remote starts. */
export interface RemoteRun {
    /** The id of the trigger that started it. */
    trigger: string;
    /** Whether it got past the automation's condition. */
    passes: boolean;
    calls: Call[];
    /** Its top-level variables, as rendered. */
    variables: Record<string, unknown>;
    /** Each delay it waited, in seconds. */
    delays: number[];
    /** Why it stopped early (a stop step's reason, or a wait that timed out); undefined when it ran to its end. */
    stopped?: string;
}

/** What one step of a recorded remote run made c4_remote do. */
export interface PlayedStep {
    /** What the remote sent (or the list it was asked to show). */
    step: string;
    runs: RemoteRun[];
    calls: Call[];
}

export interface RunOptions {
    /** States that change while a run waits: applied when it reaches its first delay. */
    duringDelay?: Record<string, StateSpec>;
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
    runs(payload: Record<string, unknown>, options?: RunOptions): RemoteRun[];
    /** The payload the extension publishes for one of the remote's actions (`select_press`, `motion_wake`). */
    payload(action: string): Record<string, unknown>;
    /** A pick in a list on the remote: the extension's menu_select with this item, at `index` (0 unless given), with the list's `tag` ("" unless given). */
    pick(item: string, options?: RunOptions & {index?: number; tag?: string}): RemoteRun[];
    /** An entity's state changes (from its state in the setup, unless `from` is given): one run per state trigger that fires. */
    change(entity: string, to: StateSpec, options?: RunOptions & {from?: StateSpec}): RemoteRun[];
    /** Home Assistant starts. */
    start(): RemoteRun[];
    /** An event on Home Assistant's bus (area_registry_updated, device_registry_updated): one run per event trigger it matches. */
    event(type: string, data?: Record<string, unknown>): RemoteRun[];
    /** Replays the contract's recorded run: what each step made c4_remote do. Only events from the remote recorded for this model reach it. */
    play(name: string): PlayedStep[];
}

interface Automation {
    variables: Record<string, unknown>;
    condition?: unknown[];
    trigger: Record<string, unknown>[];
    action: Step[];
}

type Step = Record<string, unknown>;

/** The remote's device id, and its own entities. */
export const DEVICE_ID = "c4_remote_under_test";
const DEVICE_NAME = "Test remote";
export const EVENTS_ENTITY = "event.test_remote_control4_events";
/** Its LCD room (line 1), LCD source (line 2) and, on an SR260, text colour: what the remote shows now. */
export const ROOM = "text.test_remote_room_name";
export const LINE2 = "text.test_remote_active_source";
export const COLOR = "text.test_remote_color";
/** Each model's remote at the IEEE the contract's recorded runs use for it. */
export const IEEE: Record<Model, string> = {"C4-SR250B": "0x000fff00000000e1", "C4-SR260": "0x000fff00000000e2"};

/** An action that does something; what it does is recorded, as any call is. */
export const anyAction: unknown[] = [{action: "script.turn_on", target: {entity_id: "script.any"}}];

/**
 * What the runs sent the remote's screen, by `/set` key (room_name, active_source, text_color); a key sent twice keeps
 * the last. Lists shown or closed (on `/set` itself) are listsOf's.
 */
export function screenOf(runs: RemoteRun[]): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const call of runs.flatMap((r) => r.calls)) {
        if (call.action !== "mqtt.publish") continue;
        const {topic, payload} = call.data as {topic: string; payload: unknown};
        if (/^control4\/0x[0-9a-f]{16}\/set$/.test(topic)) continue;
        const m = /^control4\/0x[0-9a-f]{16}\/set\/(\w+)$/.exec(topic);
        if (!m) throw new Error(`c4-remote: a publish to ${topic}, not to a remote's /set`);
        out[m[1]] = payload;
    }
    return out;
}

/** A list shown on the remote's screen, as c4_remote sends it. */
export interface ShownList {
    title: string;
    items: string[];
    selected_index: number;
    tag: string;
}

/**
 * The lists the runs showed on the remote's screen ({show}) and closed ({close: true}), in order. Home Assistant hands
 * mqtt.publish the JSON text its template wrote; the engine types it, as HA's ResultWrapper does, so either is read.
 */
export function listsOf(runs: RemoteRun[]): ({show: ShownList} | {close: true})[] {
    const out: ({show: ShownList} | {close: true})[] = [];
    for (const call of runs.flatMap((r) => r.calls)) {
        if (call.action !== "mqtt.publish") continue;
        const {topic, payload} = call.data as {topic: string; payload: unknown};
        if (!/^control4\/0x[0-9a-f]{16}\/set$/.test(topic)) continue;
        const body = (typeof payload === "string" ? JSON.parse(payload) : payload) as {show_list?: ShownList; close_list?: boolean};
        if (body.show_list) out.push({show: body.show_list});
        else if (body.close_list) out.push({close: true});
        else throw new Error(`c4-remote: a /set publish this harness doesn't read: ${JSON.stringify(body)}`);
    }
    return out;
}

function haState(spec: Exclude<StateSpec, null>): HaState {
    if (typeof spec === "number") return {state: "on", attributes: {supported_features: spec}};
    if (typeof spec === "string") return {state: spec, attributes: {}};
    return {state: spec.state, attributes: {...spec.attributes}};
}

/** A run under way: the world it reads (a delay can change it), and what it has done so far. */
interface Ctx {
    world: HaWorld;
    env: Environment;
    calls: Call[];
    delays: number[];
    duringDelay?: Record<string, StateSpec>;
}

/** A template condition, as the shorthand string or {condition: template, value_template}. */
function templateOf(condition: unknown): unknown {
    const c = condition as {condition?: unknown; value_template?: unknown} | null;
    return c && typeof c === "object" && c.condition === "template" ? c.value_template : condition;
}

/** A template condition, or a list of them: all must pass. */
function conditionsPass(env: Environment, conditions: unknown, vars: Record<string, unknown>): boolean {
    return [conditions ?? []].flat().every((c) => conditionPasses(env, templateOf(c), vars));
}

/** A delay's length in seconds: a number, {seconds, minutes, hours}, or "HH:MM:SS". */
function seconds(value: unknown): number {
    if (typeof value === "number") return value;
    if (typeof value === "string") return value.split(":").reduce((acc, part) => acc * 60 + Number(part), 0);
    const v = value as {hours?: unknown; minutes?: unknown; seconds?: unknown};
    return Number(v.hours ?? 0) * 3600 + Number(v.minutes ?? 0) * 60 + Number(v.seconds ?? 0);
}

/**
 * Runs `steps` as a script does, adding each service call to the run; the reason it stopped, when a step ended the
 * run. Variables a step sets reach the steps after it in the same sequence.
 */
function runSteps(ctx: Ctx, steps: Step[], start: Record<string, unknown>): string | undefined {
    let vars = start;
    for (const step of steps) {
        if ("choose" in step) {
            const branch = (step.choose as Step[]).find((o) => conditionsPass(ctx.env, o.conditions, vars));
            const sequence = (branch ? branch.sequence : step.default) as Step[] | undefined;
            const stopped = sequence && runSteps(ctx, sequence, vars);
            if (stopped) return stopped;
        } else if ("if" in step) {
            const sequence = (conditionsPass(ctx.env, step.if, vars) ? step.then : step.else) as Step[] | undefined;
            const stopped = sequence && runSteps(ctx, sequence, vars);
            if (stopped) return stopped;
        } else if ("variables" in step) {
            vars = renderVariables(ctx.env, step.variables as Record<string, unknown>, vars, "variable", true);
        } else if ("delay" in step) {
            ctx.delays.push(seconds(renderValue(ctx.env, step.delay, vars, "action step", "delay")));
            if (ctx.duringDelay) {
                for (const [entity, spec] of Object.entries(ctx.duringDelay)) {
                    if (spec === null) delete ctx.world.states[entity];
                    else ctx.world.states[entity] = haState(spec);
                }
                ctx.duringDelay = undefined;
                ctx.env = haEnvironment(ctx.world);
            }
        } else if ("wait_template" in step) {
            // The world doesn't change while a run waits here: a wait that isn't met at once times out.
            if (!conditionPasses(ctx.env, step.wait_template, vars) && step.continue_on_timeout === false) return "the wait timed out";
        } else if ("action" in step) {
            const {action, target, data, ...rest} = step;
            const unknownKeys = Object.keys(rest).filter((k) => !["continue_on_error", "alias", "enabled"].includes(k));
            if (unknownKeys.length) throw new Error(`c4-remote: a service call with ${unknownKeys.join(", ")} is not modelled`);
            const call: Call = {action: renderText(ctx.env, String(action), vars, "action step", "action")};
            if (target !== undefined) call.target = renderValue(ctx.env, target, vars, "action step", "target");
            if (data !== undefined) call.data = renderValue(ctx.env, data, vars, "action step", "data");
            ctx.calls.push(call);
        } else if ("condition" in step) {
            if (!conditionsPass(ctx.env, step, vars)) return "a condition step failed";
        } else if ("wait_for_trigger" in step) {
            // What comes after depends on what the remote sends next: the run is taken to stop here.
            return "waits for a trigger";
        } else if ("stop" in step) return String(step.stop);
        else throw new Error(`c4-remote: a step this harness doesn't model: ${JSON.stringify(step)}`);
    }
    return undefined;
}

export function c4Remote(setup: RemoteSetup = {}): C4Remote {
    return remoteAutomation("c4_remote.yaml", setup);
}

/**
 * The same, for any remote blueprint in blueprints/ (c4_remote, or one of the older ones it replaces): its inputs are
 * given under `inputs` by their names in that blueprint, and the remote goes in the one that picks a device. A run
 * that reaches a wait_for_trigger stops there.
 */
export function remoteAutomation(file: string, setup: RemoteSetup = {}): C4Remote {
    const bp = committedBlueprint(file);
    const model = setup.model ?? "C4-SR260";
    const info = modelInfo(model);
    if (!info || info.model !== model) throw new Error(`c4-remote: '${model}' is not a model_id Home Assistant shows for a Control4 remote`);
    const remoteInput = [...bp.inputs].find(([, d]) => d.device)?.[0] ?? "remote";
    const offered = bp.inputs.get(remoteInput)?.models ?? [];
    if (offered.length && !offered.includes(model))
        throw new Error(`c4-remote: ${file}'s remote selector does not offer '${model}'; it takes ${offered.join(", ")}`);

    const given: Record<string, unknown> = {...setup.inputs};
    for (const [key, inputs] of Object.entries(setup.keys ?? {})) {
        for (const [k, v] of Object.entries(inputs)) {
            const name = `${key}_${k}`;
            if (name in given) throw new Error(`c4-remote: ${name} is given twice, under keys and in inputs`);
            given[name] = v;
        }
    }
    for (const name of Object.keys(given)) {
        if (!bp.inputs.has(name) || name === remoteInput) throw new Error(`c4-remote: ${file} has no input '${name}' to set`);
    }
    const inputs: Record<string, unknown> = {};
    for (const [name, decl] of bp.inputs) inputs[name] = decl.default;
    Object.assign(inputs, given, {[remoteInput]: DEVICE_ID});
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
    // The remote's entities, as control4-z2m exposes them: only an SR260 has a text colour.
    const entities = ["sensor.test_remote_battery", EVENTS_ENTITY, ROOM, LINE2, ...(model === "C4-SR260" ? [COLOR] : [])];
    const worldOf = (now: Record<string, HaState>): HaWorld => ({
        devices: {
            [DEVICE_ID]: {identifiers: [["mqtt", `zigbee2mqtt_${ieee}`]], model_id: model, name: DEVICE_NAME, entities, area_id: setup.area ?? null},
        },
        states: now,
        registry: Object.fromEntries(Object.entries(setup.entityAreas ?? {}).map(([e, a]) => [e, {area_id: a}])),
        areas: setup.areas,
        time: "12:00:00",
    });

    /** One run for one trigger variable, in a world holding `now`. */
    const run = (trigger: Record<string, unknown>, now: Record<string, HaState>, options: RunOptions = {}): RemoteRun => {
        const world = worldOf({...now});
        const env = haEnvironment(world);
        const vars = renderVariables(env, automation.variables, {this: null, trigger});
        const passes = conditionsPass(env, automation.condition, vars);
        const ctx: Ctx = {world, env, calls: [], delays: [], duringDelay: options.duringDelay};
        const stopped = passes ? runSteps(ctx, automation.action, vars) : undefined;
        const {this: _this, trigger: _trigger, ...variables} = vars;
        return {trigger: String(trigger.id), passes, calls: ctx.calls, variables, delays: ctx.delays, ...(stopped ? {stopped} : {})};
    };
    const triggers = (kind: string) => automation.trigger.map((t, idx) => ({t, idx})).filter(({t}) => kindOf(t) === kind);

    /**
     * The remote's events entity reports the event: event.received, for each trigger that listens for its type, when
     * the entity declares the type (Home Assistant drops any other).
     */
    const runs = (payload: Record<string, unknown>, options: RunOptions = {}): RemoteRun[] => {
        if (payload.model !== undefined && payload.model !== model) throw new Error(`c4-remote: a ${payload.model} event, but the remote is a ${model}`);
        const before = states[EVENTS_ENTITY];
        const type = eventTypeOf(model, String(payload.command));
        if (!before || !(before.attributes.event_types as string[]).includes(type)) return [];
        const after: HaState = {
            state: "2026-11-29T12:00:01.000+00:00",
            attributes: {...payload, event_type: type, event_types: before.attributes.event_types},
        };
        const now = {...states, [EVENTS_ENTITY]: after};
        return triggers("event.received")
            .filter(({t}) => (t.options as {event_type: string[]}).event_type.includes(type))
            .map(({t, idx}) =>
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
                    options,
                ),
            );
    };

    const payload = (action: string): Record<string, unknown> => {
        if (!actionsOf(model).includes(action)) throw new Error(`c4-remote: a ${model} never sends '${action}'`);
        const m = /^(.+)_(press|hold|release)$/.exec(action);
        const base = {ieee, device: DEVICE_NAME, model, action, command: commandOf(model, action)};
        return m ? {...base, button: m[1], gesture: m[2]} : base;
    };
    const callsOf = (action: string) => runs(payload(action)).flatMap((r) => r.calls);

    /** A state change: the state triggers it fires, as Home Assistant fires them. */
    const change = (entity: string, to: StateSpec, options: RunOptions & {from?: StateSpec} = {}): RemoteRun[] => {
        const before = options.from === undefined ? states[entity] : options.from === null ? undefined : haState(options.from);
        const after = to === null ? undefined : haState(to);
        const now = {...states};
        if (after) now[entity] = after;
        else delete now[entity];
        const stateObject = (s: HaState | undefined) => (s ? {entity_id: entity, ...s} : null);
        return triggers("state")
            .filter(({t}) => [t.entity_id ?? []].flat().includes(entity))
            .filter(({t}) => {
                const attribute = t.attribute as string | undefined;
                // An attribute trigger fires when that attribute changes; `to: ~` on a change of the state itself, and a
                // trigger with neither on any change at all.
                if (attribute) return JSON.stringify(before?.attributes[attribute] ?? null) !== JSON.stringify(after?.attributes[attribute] ?? null);
                if ("to" in t) return (before?.state ?? null) !== (after?.state ?? null);
                return JSON.stringify(before ?? null) !== JSON.stringify(after ?? null);
            })
            .map(({t, idx}) =>
                run(
                    {
                        platform: "state",
                        entity_id: entity,
                        from_state: stateObject(before),
                        to_state: stateObject(after),
                        attribute: t.attribute ?? null,
                        id: t.id,
                        idx: String(idx),
                    },
                    now,
                    options,
                ),
            );
    };

    const event = (type: string, data: Record<string, unknown> = {}): RemoteRun[] =>
        triggers("event")
            .filter(({t}) => t.event_type === type && Object.entries((t.event_data ?? {}) as Record<string, unknown>).every(([k, v]) => data[k] === v))
            .map(({t, idx}) => run({platform: "event", event: {event_type: type, data}, id: t.id, idx: String(idx)}, states));

    return {
        model,
        press: (key) => callsOf(`${key}_press`),
        hold: (key) => callsOf(`${key}_hold`),
        release: (key) => callsOf(`${key}_release`),
        runs,
        payload,
        pick: (item, options = {}) =>
            runs({...payload("menu_select"), list_id: 2, selected_index: options.index ?? 0, item, title: "Menu", tag: options.tag ?? ""}, options),
        change,
        start: () =>
            triggers("homeassistant")
                .filter(({t}) => t.event === "start")
                .map(({t, idx}) => run({platform: "homeassistant", event: "start", id: t.id, idx: String(idx)}, states)),
        event,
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
