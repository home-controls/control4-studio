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
    /** What it sends besides its target. */
    data: Record<string, unknown>;
    /**
     * The conditions it runs under, as stored: the automation's, those before it in its sequence, and those of the choose,
     * if or repeat it is in; OTHERWISE for an else's or a choose's default's.
     */
    when: readonly unknown[];
    /** The whole step as text. */
    text: string;
}

/** What an else's or a default's steps run under: that nothing before them held. */
export const OTHERWISE = "otherwise";

/** The call a step is, or undefined for one that does nothing itself (a delay, a condition, a choose, variables ...). */
function callOf(step: Record<string, unknown>): Omit<Call, "when"> | undefined {
    const text = JSON.stringify(step);
    // one that is on or off by a template may be either
    if (typeof step.enabled === "string") return {service: "template", entities: [], wider: true, data: {}, text};
    const service = step.action ?? step.service ?? step.service_template;
    if (typeof service === "string") {
        const target = isObject(step.target) ? step.target : {};
        // data in a template may be anything
        const sent = [step.data, step.data_template].filter((d) => d !== undefined);
        const data: Record<string, unknown> = Object.assign({}, ...sent.map((d) => (isObject(d) ? d : {template: d})));
        const wide = ["area_id", "device_id", "floor_id", "label_id"];
        return {
            service,
            entities: [target.entity_id, data.entity_id, step.entity_id].filter((e) => e !== undefined),
            // a whole target in a template names who knows what
            wider: wide.some((k) => k in target || k in data) || (step.target !== undefined && !isObject(step.target)),
            data,
            text,
        };
    }
    // what ends it keeps what follows from running
    if (step.stop !== undefined) return {service: "stop", entities: [], wider: false, data: {}, text};
    if (typeof step.event === "string") return {service: "event", entities: [], wider: false, data: {}, text};
    if (typeof step.scene === "string") return {service: "scene", entities: [step.scene], wider: false, data: {}, text};
    // a device action; a device condition or trigger has its own key as well
    if (typeof step.device_id === "string" && typeof step.type === "string" && step.condition === undefined && step.trigger === undefined)
        return {service: "device", entities: [step.entity_id], wider: true, data: {}, text};
    return undefined;
}

/** The keys of a step (or of a choose's option, or a repeat) that hold more steps. */
const NESTED = ["choose", "sequence", "then", "else", "default", "parallel", "repeat"];

/** Every step in `x`, nested ones (choose, if, repeat, parallel, sequence) included, without those turned off. */
function stepsOf(x: unknown): Record<string, unknown>[] {
    return asList(x).flatMap((step) => (isObject(step) && step.enabled !== false ? [step, ...NESTED.flatMap((k) => stepsOf(step[k]))] : []));
}

const actionsOf = (config: Config) => config.actions ?? config.action;

/** Whether a step is a condition: one written out, or a template on its own. */
const isCondition = (step: unknown) => typeof step === "string" || (isObject(step) && ["condition", "and", "or", "not"].some((k) => k in step));

/** Conditions as a list, without those turned off. */
const conditions = (x: unknown) => asList(x).filter((c) => !isObject(c) || c.enabled !== false);

/** The calls of some steps that run under `when`. */
function callsIn(x: unknown, when: readonly unknown[]): Call[] {
    let under = when;
    return asList(x).flatMap((step) => {
        if (isCondition(step)) {
            under = [...under, ...conditions(step)];
            return [];
        }
        if (!isObject(step) || step.enabled === false) return [];
        const call = callOf(step);
        if (call) return [{...call, when: under}];
        const repeat = isObject(step.repeat) ? step.repeat : {};
        const otherwise = [...under, OTHERWISE];
        return [
            ...asList(step.choose).flatMap((o) => (isObject(o) ? callsIn(o.sequence, [...under, ...conditions(o.conditions)]) : [])),
            ...callsIn(step.default, otherwise),
            ...callsIn(step.then, [...under, ...conditions(step.if)]),
            ...callsIn(step.else, otherwise),
            ...callsIn(step.sequence, under),
            ...asList(step.parallel).flatMap((s) => callsIn(s, under)),
            ...callsIn(repeat.sequence, [...under, ...conditions(repeat.while)]),
        ];
    });
}

/** Every call of an automation's actions. */
export function callsOf(config: Config): Call[] {
    return callsIn(actionsOf(config), conditions(config.conditions ?? config.condition));
}

/** An automation's triggers, without those turned off. */
export function triggersOf(config: Config): Record<string, unknown>[] {
    return asList(config.triggers ?? config.trigger).filter((t): t is Record<string, unknown> => isObject(t) && t.enabled !== false);
}

/** "HH:MM:SS" or "HH:MM" in seconds: Home Assistant reads two parts as hours and minutes. Undefined for anything else. */
export function clockSeconds(x: string): number | undefined {
    const m = /^(\d+):(\d+)(?::(\d+(?:\.\d+)?))?$/.exec(x.trim());
    return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0) : undefined;
}

/** A time as Home Assistant takes it (seconds, "HH:MM:SS", or its parts) in seconds; undefined for one that can't be read. */
function secondsOf(x: unknown): number | undefined {
    if (typeof x === "number") return x;
    if (typeof x === "string") return clockSeconds(x);
    if (!isObject(x)) return undefined;
    const each: Record<string, number> = {days: 86400, hours: 3600, minutes: 60, seconds: 1, milliseconds: 0.001};
    const parts = Object.entries(x).map(([k, v]) => (k in each && /^\d+(\.\d+)?$/.test(String(v)) ? Number(v) * each[k] : Number.NaN));
    const sum = parts.reduce((a, b) => a + b, 0);
    return Number.isNaN(sum) ? undefined : sum;
}

/** The longest an automation waits, in its triggers (`for`) and its delays; undefined when one of them can't be read. */
export function longestWait(config: Config): number | undefined {
    const waits = [...triggersOf(config).map((t) => t.for), ...stepsOf(actionsOf(config)).map((s) => s.delay)].filter((w) => w !== undefined);
    const each = waits.map(secondsOf);
    return each.includes(undefined) ? undefined : Math.max(0, ...(each as number[]));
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
const NOT_ENTITIES = /^(?:trigger|repeat|this|wait|loop|value_json)\./;

/** The keys that name a service or a kind of trigger, which read like an entity (light.turn_on, event.received). */
const KINDS = new Set(["action", "service", "trigger", "platform"]);

/** Entity domains a variable is never taken for, whatever an automation calls its variables. */
const DOMAINS =
    /^(?:alarm_control_panel|automation|binary_sensor|button|calendar|camera|climate|counter|cover|date|datetime|device_tracker|event|fan|group|humidifier|image|input_\w+|lawn_mower|light|lock|media_player|notify|number|person|plant|proximity|remote|scene|schedule|script|select|sensor|siren|sun|switch|tag|text|time|timer|todo|update|vacuum|valve|water_heater|weather|zone)$/;

/** The entities an automation names anywhere, its services left out. What can't be told from one counts as one. */
export function entitiesNamed(config: Config): string[] {
    const text = JSON.stringify(JSON.parse(bodyOf(config)), (k, v) => (KINDS.has(k) && typeof v === "string" ? undefined : v));
    // a template's states.light.hall.state names light.hall; what follows a call or an index names nothing
    const chains = [...text.matchAll(/(?<![\w.\])])[a-z_]+(?:\.[a-z0-9_]+)+/g)].map((m) => m[0].replace(/^states\.(?=[a-z_]+\.)/, ""));
    const variables = [config.variables, ...stepsOf(actionsOf(config)).map((s) => s.variables)].flatMap((v) => (isObject(v) ? Object.keys(v) : []));
    const isVariable = (c: string) => variables.some((v) => c.startsWith(`${v}.`) && !DOMAINS.test(v));
    return [...new Set(chains.filter((c) => !NOT_ENTITIES.test(c) && !isVariable(c)).map((c) => c.split(".").slice(0, 2).join(".")))];
}

/** Every value an automation gives a variable, in its own variables or a variables step. */
function valuesOf(config: Config, variable: string): unknown[] {
    const sets = [config.variables, ...stepsOf(actionsOf(config)).map((s) => s.variables)];
    return sets.flatMap((v) => (isObject(v) && variable in v ? [v[variable]] : []));
}

/** Every text in an automation's variables and the lists its repeats go through. */
export function variableTexts(config: Config): string[] {
    const steps = stepsOf(actionsOf(config));
    const texts = (x: unknown): string[] =>
        typeof x === "string" ? [x] : Array.isArray(x) ? x.flatMap(texts) : isObject(x) ? Object.values(x).flatMap(texts) : [];
    return texts([config.variables, ...steps.map((s) => s.variables), ...steps.map((s) => (isObject(s.repeat) ? s.repeat.for_each : undefined))]);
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
    if (depth > 4) return undefined;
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
