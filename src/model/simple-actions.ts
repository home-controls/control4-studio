/**
 * The common one-step actions the editor offers as forms instead of YAML: run scripts (with variables), activate
 * scenes, turn entities on, off or toggle them, turn lights on at a level with a fade, run a fan at a speed (fixed, or
 * the one a helper remembers), fire an event with data. `readSimple` recognises them in an action input as Home
 * Assistant's editor and people write them; `writeSimple` gives the form's own value, which the editor writes only when
 * the form was edited, so an action nobody touched keeps its exact YAML. Anything with a template (other than a fan's
 * speed from a helper), other data, a condition or several steps stays YAML.
 */

/** What a simple action does. */
export type SimpleKind = "script" | "scene" | "turn_on" | "turn_off" | "toggle" | "light_level" | "fan_speed" | "event";

/** A plain value: what the forms write as data (no template, no list or mapping). */
export type PlainValue = string | number | boolean;

/** A simple action: one kind, the entities it acts on, and what that kind takes. */
export interface SimpleAction {
    kind: SimpleKind;
    /** The entities it acts on; none for an event. */
    entities: string[];
    /** light_level: their brightness, 1-100 %; none: their own last level. */
    level?: number;
    /** light_level: the fade, in seconds. */
    fade?: number;
    /** fan_speed: the speed, 1-100 %; with `speedFrom`, the speed while the helper has no value. */
    speed?: number;
    /** fan_speed: an input_number or number whose value (%) is the speed. */
    speedFrom?: string;
    /** event: its event type. */
    event?: string;
    /** event: its data; script: the variables it is given. */
    data?: Record<string, PlainValue>;
}

/** What the editor calls each kind. */
export const SIMPLE_LABELS: Readonly<Record<SimpleKind, string>> = {
    script: "Run scripts",
    scene: "Activate scenes",
    turn_on: "Turn on",
    turn_off: "Turn off",
    toggle: "Toggle",
    light_level: "Lights on at a level",
    fan_speed: "A fan at a speed",
    event: "Fire an event",
};

/** The entity domains each kind's picker offers (undefined: any that can be switched; [] for none: an event). */
export const SIMPLE_DOMAINS: Readonly<Record<SimpleKind, string[] | undefined>> = {
    script: ["script"],
    scene: ["scene"],
    turn_on: undefined,
    turn_off: undefined,
    toggle: undefined,
    light_level: ["light"],
    fan_speed: ["fan"],
    event: [],
};

/** A new form's starting values, so what it writes reads back as that form (lights at full, a fan at half speed). */
export const SIMPLE_START: Readonly<Partial<Record<SimpleKind, Partial<SimpleAction>>>> = {
    light_level: {level: 100},
    fan_speed: {speed: 50},
};

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** A value the forms can show: a number, a boolean, or text without a template. */
const isPlain = (v: unknown): v is PlainValue =>
    typeof v === "number" || typeof v === "boolean" || (typeof v === "string" && !v.includes("{{") && !v.includes("{%"));

/** A mapping of plain values, or undefined when anything in it isn't one. */
function plainData(x: unknown): Record<string, PlainValue> | undefined {
    if (!isRecord(x) || !Object.values(x).every(isPlain)) return undefined;
    return x as Record<string, PlainValue>;
}

function entitiesOf(step: Record<string, unknown>): string[] | undefined {
    const target = step.target;
    const raw = isRecord(target) ? target.entity_id : undefined;
    if (isRecord(target) && Object.keys(target).some((k) => k !== "entity_id")) return undefined;
    if (typeof raw === "string") return [raw];
    if (Array.isArray(raw) && raw.every((e) => typeof e === "string")) return raw as string[];
    return undefined;
}

/** A fan's speed from a helper, as a house writes it: `{{ states('input_number.x') | int(17) }}`. */
const SPEED_FROM = /^\{\{\s*states\(\s*['"]((?:input_number|number)\.[a-z0-9_]+)['"]\s*\)\s*\|\s*int(?:\(\s*(\d+)\s*\))?\s*\}\}$/;

const withData = (a: SimpleAction, data: Record<string, PlainValue> | undefined): SimpleAction => (data && Object.keys(data).length ? {...a, data} : a);

/** An event step: `event:` with plain `event_data`. */
function readEvent(step: Record<string, unknown>): SimpleAction | undefined {
    if (Object.keys(step).some((k) => !["event", "event_data", "alias"].includes(k))) return undefined;
    if (typeof step.event !== "string" || !isPlain(step.event) || !step.event) return undefined;
    const data = step.event_data === undefined ? {} : plainData(step.event_data);
    if (!data) return undefined;
    return withData({kind: "event", entities: [], event: step.event}, data);
}

/** The simple action an action input is, or undefined when it is anything else (several steps, a template, a condition...). */
export function readSimple(value: unknown): SimpleAction | undefined {
    if (!Array.isArray(value) || value.length !== 1 || !isRecord(value[0])) return undefined;
    const step = value[0];
    if ("event" in step) return readEvent(step);
    if (Object.keys(step).some((k) => !["action", "service", "target", "alias", "data"].includes(k))) return undefined;
    const action = step.action ?? step.service;
    if (typeof action !== "string") return undefined;
    const [domain, verb] = action.split(".");
    const data = step.data;
    // `action: script.night` runs that script itself; its data are the script's variables
    if (domain === "script" && verb !== "turn_on" && verb !== "toggle" && verb !== "turn_off" && verb !== "reload") {
        if (step.target !== undefined) return undefined;
        const vars = data === undefined ? {} : plainData(data);
        return vars ? withData({kind: "script", entities: [action]}, vars) : undefined;
    }
    const entities = entitiesOf(step);
    if (!entities || entities.length === 0) return undefined;
    if (domain === "script" && verb === "turn_on") {
        // script.turn_on takes the variables under data.variables
        if (data !== undefined && !(isRecord(data) && Object.keys(data).every((k) => k === "variables"))) return undefined;
        const vars = isRecord(data) && data.variables !== undefined ? plainData(data.variables) : {};
        return vars ? withData({kind: "script", entities}, vars) : undefined;
    }
    if (data !== undefined) {
        if (!isRecord(data)) return undefined;
        const keys = Object.keys(data);
        if (domain === "light" && verb === "turn_on" && entities.every((e) => e.startsWith("light."))) {
            if (keys.length === 0 || keys.some((k) => k !== "brightness_pct" && k !== "transition")) return undefined;
            const {brightness_pct: level, transition: fade} = data;
            if (level !== undefined && (typeof level !== "number" || level < 1 || level > 100)) return undefined;
            if (fade !== undefined && (typeof fade !== "number" || fade < 0)) return undefined;
            return {kind: "light_level", entities, ...(level !== undefined ? {level} : {}), ...(fade !== undefined ? {fade} : {})};
        }
        if (domain === "fan" && verb === "turn_on" && entities.every((e) => e.startsWith("fan.")) && keys.length === 1 && keys[0] === "percentage") {
            const pct = data.percentage;
            if (typeof pct === "number" && pct >= 1 && pct <= 100) return {kind: "fan_speed", entities, speed: pct};
            const m = typeof pct === "string" ? SPEED_FROM.exec(pct.trim()) : null;
            if (m) return {kind: "fan_speed", entities, speedFrom: m[1], ...(m[2] !== undefined ? {speed: Number(m[2])} : {})};
        }
        return undefined;
    }
    if (domain === "scene" && verb === "turn_on") return {kind: "scene", entities};
    if (verb === "turn_on" || verb === "turn_off" || verb === "toggle") {
        // light.turn_on with a light, homeassistant.turn_on with anything: the same action
        if (domain !== "homeassistant" && entities.some((e) => !e.startsWith(`${domain}.`))) return undefined;
        return {kind: verb, entities};
    }
    return undefined;
}

/** Whether a form has what it needs to write anything: its entities, or an event's type. */
export function simpleReady(a: SimpleAction): boolean {
    return a.kind === "event" ? !!a.event : a.entities.length > 0;
}

/** The action input for a simple action, as the editor writes it; [] while the form is missing what it needs. */
export function writeSimple(a: SimpleAction): unknown[] {
    if (!simpleReady(a)) return [];
    const target = {entity_id: [...a.entities]};
    const data = a.data && Object.keys(a.data).length ? {...a.data} : undefined;
    switch (a.kind) {
        case "event":
            return [{event: a.event, ...(data ? {event_data: data} : {})}];
        case "script":
            return [{action: "script.turn_on", target, ...(data ? {data: {variables: data}} : {})}];
        case "scene":
            return [{action: "scene.turn_on", target}];
        case "light_level": {
            const d = {...(a.level !== undefined ? {brightness_pct: a.level} : {}), ...(a.fade !== undefined ? {transition: a.fade} : {})};
            return [{action: "light.turn_on", target, ...(Object.keys(d).length ? {data: d} : {})}];
        }
        case "fan_speed": {
            const speed = a.speed ?? 50;
            return [{action: "fan.turn_on", target, data: {percentage: a.speedFrom ? `{{ states('${a.speedFrom}') | int(${speed}) }}` : speed}}];
        }
        default:
            return [{action: `homeassistant.${a.kind}`, target}];
    }
}
