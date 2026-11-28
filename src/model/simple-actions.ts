/**
 * The common one-step actions the editor offers as forms instead of YAML: run scripts, activate scenes, turn
 * entities on, off or toggle them. `readSimple` recognises them in an action input as Home Assistant's editor and
 * people write them; `writeSimple` gives the form's own value, which the editor writes only when the form was edited,
 * so an action nobody touched keeps its exact YAML.
 */

/** What a simple action does. */
export type SimpleKind = "script" | "scene" | "turn_on" | "turn_off" | "toggle";

/** A simple action: one kind, the entities it acts on. */
export interface SimpleAction {
    kind: SimpleKind;
    entities: string[];
}

/** What the editor calls each kind. */
export const SIMPLE_LABELS: Readonly<Record<SimpleKind, string>> = {
    script: "Run scripts",
    scene: "Activate scenes",
    turn_on: "Turn on",
    turn_off: "Turn off",
    toggle: "Toggle",
};

/** The entity domains each kind's picker offers (undefined: any that can be switched). */
export const SIMPLE_DOMAINS: Readonly<Record<SimpleKind, string[] | undefined>> = {
    script: ["script"],
    scene: ["scene"],
    turn_on: undefined,
    turn_off: undefined,
    toggle: undefined,
};

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function entitiesOf(step: Record<string, unknown>): string[] | undefined {
    const target = step.target;
    const raw = isRecord(target) ? target.entity_id : undefined;
    if (isRecord(target) && Object.keys(target).some((k) => k !== "entity_id")) return undefined;
    if (typeof raw === "string") return [raw];
    if (Array.isArray(raw) && raw.every((e) => typeof e === "string")) return raw as string[];
    return undefined;
}

/** The simple action an action input is, or undefined when it is anything else (several steps, data, a condition...). */
export function readSimple(value: unknown): SimpleAction | undefined {
    if (!Array.isArray(value) || value.length !== 1 || !isRecord(value[0])) return undefined;
    const step = value[0];
    if (Object.keys(step).some((k) => !["action", "service", "target", "alias"].includes(k))) return undefined;
    const action = step.action ?? step.service;
    if (typeof action !== "string") return undefined;
    const [domain, verb] = action.split(".");
    // `action: script.night_mode` runs that script itself
    if (domain === "script" && verb !== "turn_on" && verb !== "toggle" && verb !== "turn_off" && verb !== "reload") {
        return step.target === undefined ? {kind: "script", entities: [action]} : undefined;
    }
    const entities = entitiesOf(step);
    if (!entities || entities.length === 0) return undefined;
    if (domain === "script" && verb === "turn_on") return {kind: "script", entities};
    if (domain === "scene" && verb === "turn_on") return {kind: "scene", entities};
    if (verb === "turn_on" || verb === "turn_off" || verb === "toggle") {
        // light.turn_on with a light, homeassistant.turn_on with anything: the same action
        if (domain !== "homeassistant" && entities.some((e) => !e.startsWith(`${domain}.`))) return undefined;
        return {kind: verb, entities};
    }
    return undefined;
}

/** The action input for a simple action, as the editor writes it. */
export function writeSimple(a: SimpleAction): unknown[] {
    if (a.entities.length === 0) return [];
    const action = a.kind === "script" ? "script.turn_on" : a.kind === "scene" ? "scene.turn_on" : `homeassistant.${a.kind}`;
    return [{action, target: {entity_id: [...a.entities]}}];
}
