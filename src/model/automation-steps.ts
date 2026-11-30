/**
 * What an automation that isn't Studio's does, read from its stored config without running it: its calls (the steps that
 * do something, nested ones included), the part that decides when they run (its triggers, conditions and variables), the
 * entities it names, and the entities a call's target comes to as far as that can be read. other-automations.ts says with
 * it how an automation uses a device, device-move.ts what of that can move into Studio. Pure.
 */

export type Config = Record<string, unknown>;

/** A value as a list: a list as it is, nothing as none, anything else as a list of one. */
export const asList = (x: unknown): unknown[] => (Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]);

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** What an automation does, as text to search: everything but its name, description and other bookkeeping. */
export function bodyOf(config: Config): string {
    const {id: _id, alias: _alias, description: _description, mode: _mode, max: _max, max_exceeded: _maxExceeded, ...body} = config;
    return JSON.stringify(body);
}

/** One step that does something. */
export interface Call {
    /** The service it calls (`light.turn_on`); `event`, `scene` or `device` (a device action) for the other kinds. */
    service: string;
    /** What it names as its target's entities: an id, a list of them or a template, one for each way it names them. */
    entities: unknown[];
    /** Whether its target names anything wider than entities: areas, devices, floors or labels. */
    wider: boolean;
    /** The whole step as text. */
    text: string;
}

/** The call a step is, or undefined for one that does nothing itself (a delay, a condition, a choose, variables ...). */
function callOf(step: Record<string, unknown>): Call | undefined {
    const text = JSON.stringify(step);
    const service = step.action ?? step.service;
    if (typeof service === "string") {
        const target = isObject(step.target) ? step.target : {};
        const data = isObject(step.data) ? step.data : {};
        const wide = ["area_id", "device_id", "floor_id", "label_id"];
        return {
            service,
            entities: [target.entity_id, data.entity_id, step.entity_id].filter((e) => e !== undefined),
            // a whole target in a template names who knows what
            wider: wide.some((k) => k in target || k in data) || (step.target !== undefined && !isObject(step.target)),
            text,
        };
    }
    if (typeof step.event === "string") return {service: "event", entities: [], wider: false, text};
    if (typeof step.scene === "string") return {service: "scene", entities: [step.scene], wider: false, text};
    // a device action; a device condition or trigger has its own key as well
    if (typeof step.device_id === "string" && typeof step.type === "string" && step.condition === undefined && step.trigger === undefined)
        return {service: "device", entities: [step.entity_id], wider: true, text};
    return undefined;
}

/** The keys of a step (or of a choose's option, or a repeat) that hold more steps. */
const NESTED = ["choose", "sequence", "then", "else", "default", "parallel", "repeat"];

/** Every step in `x`, nested ones (choose, if, repeat, parallel, sequence) included, without those turned off. */
function stepsOf(x: unknown): Record<string, unknown>[] {
    return asList(x).flatMap((step) => (isObject(step) && step.enabled !== false ? [step, ...NESTED.flatMap((k) => stepsOf(step[k]))] : []));
}

const actionsOf = (config: Config) => config.actions ?? config.action;

/** Every call of an automation's actions. */
export function callsOf(config: Config): Call[] {
    return stepsOf(actionsOf(config)).flatMap((s) => callOf(s) ?? []);
}

/** `x` without its calls: what is left of some actions is what decides which of them run. */
function withoutCalls(x: unknown): unknown {
    if (Array.isArray(x)) return x.map(withoutCalls);
    if (!isObject(x)) return x;
    return callOf(x) ? {} : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, NESTED.includes(k) ? withoutCalls(v) : v]));
}

/** A topic a device is sent something on, as a variable may keep it. */
const SENT_ON = /[\w./-]+\/0x[0-9a-f]{16}\/(?:set|get)\b/gi;

/** The part of an automation that decides when its calls run, as text: its triggers, conditions and variables. */
export function heardText(config: Config): string {
    const {action: _action, actions: _actions, ...rest} = config;
    return bodyOf({...rest, actions: withoutCalls(actionsOf(config))}).replace(SENT_ON, "");
}

/** Names with a dot in a text that are not entities: what Home Assistant's templates call the trigger, a repeat ... */
const NOT_ENTITIES = /^(?:trigger|repeat|this|wait|loop)\./;

/** The entities an automation names anywhere, its services left out. */
export function entitiesNamed(config: Config): string[] {
    const text = JSON.stringify(JSON.parse(bodyOf(config)), (k, v) => ((k === "action" || k === "service") && typeof v === "string" ? undefined : v));
    // a template's states.light.hall.state names light.hall; what follows a call or an index names nothing
    const chains = [...text.matchAll(/(?<![\w.\])])[a-z_]+(?:\.[a-z0-9_]+)+/g)].map((m) => m[0].replace(/^states\.(?=[a-z_]+\.)/, ""));
    return [...new Set(chains.filter((c) => !NOT_ENTITIES.test(c)).map((c) => c.split(".").slice(0, 2).join(".")))];
}

/** Every value an automation gives a variable, in its own variables or a variables step. */
function valuesOf(config: Config, variable: string): unknown[] {
    const sets = [config.variables, ...stepsOf(actionsOf(config)).map((s) => s.variables)];
    return sets.flatMap((v) => (isObject(v) && variable in v ? [v[variable]] : []));
}

const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
/** The filters that only choose among a list's entities, or order them. */
const CHOOSES = /^(?:\s*\|\s*(?:select|reject|unique|sort|list)\s*(?:\([^()]*\))?)*$/;

/**
 * The entities a call's target comes to when it runs, or undefined when that can't be read. `watched` is what the
 * automation's triggers watch, which `trigger.entity_id` is one of. A list, a variable or a repeat's list may come to
 * any of its entities.
 */
export function entitiesOf(x: unknown, config: Config, watched: readonly string[], depth = 0): string[] | undefined {
    /** What several values come to, or undefined when one of them (or none of them) can be read. */
    const all = (values: readonly unknown[]): string[] | undefined => {
        const each = values.map((v) => entitiesOf(v, config, watched, depth + 1));
        return each.length && each.every((e) => e !== undefined) ? each.flat() : undefined;
    };
    if (depth > 8) return undefined;
    if (Array.isArray(x)) return all(x);
    if (typeof x !== "string") return undefined;
    const template = /^\s*\{\{-?\s*([^{}]*?)\s*-?\}\}\s*$/.exec(x);
    if (!template) {
        const ids = x.split(",").map((e) => e.trim());
        return ids.every((e) => ENTITY.test(e)) ? ids : undefined;
    }
    const [, source, filters] = /^(\[[^[\]]*\]|[\w.]+)(.*)$/s.exec(template[1]) ?? [];
    if (source === undefined || !CHOOSES.test(filters)) return undefined;
    if (/^trigger\.(?:entity_id|(?:to|from)_state\.entity_id)$/.test(source)) return [...watched];
    if (source === "repeat.item")
        return all(stepsOf(actionsOf(config)).flatMap((s) => (isObject(s.repeat) && "for_each" in s.repeat ? [s.repeat.for_each] : [])));
    // a list written out in the template: of entities, and nothing worked out
    if (source.startsWith("[")) {
        const items = source
            .slice(1, -1)
            .split(",")
            .map((e) => /^\s*(['"])([^'"]*)\1\s*$/.exec(e)?.[2]);
        return items.every((e) => e !== undefined && ENTITY.test(e)) ? (items as string[]) : undefined;
    }
    return /^\w+$/.test(source) ? all(valuesOf(config, source)) : undefined;
}
