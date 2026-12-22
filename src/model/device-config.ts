/**
 * The visual editor's model of one c4_device automation, and the mapping between it and the automation's
 * `use_blueprint.input`. Reading then writing an automation nobody edited gives it back unchanged: an input the
 * automation left out stays out, an input the blueprint no longer declares is kept, and an action the editor has no
 * form for is kept as YAML.
 */

import type {Catalogue, CatalogueInput} from "./catalogue";

/** A c4_device automation's `use_blueprint.input`. */
export type Inputs = Record<string, unknown>;

/** c4_device's buttons, numbered 1-6 in its inputs (`b1_` to `b6_`). */
export const BUTTONS = 6;

/** Each button's inputs, by the name after its `b<N>_` prefix. */
export const BUTTON_FIELDS = [
    "targets",
    "mode",
    "hold",
    "hold_style",
    "action",
    "double",
    "triple",
    "quad",
    "room_night",
    "led",
    "watch",
    "on",
    "off",
    "night_on",
    "night_off",
] as const;

/** The device-wide inputs the editor has its own controls for; every other one is a setting. */
const DEVICE_INPUTS = ["c4_device", "room_extra"] as const;

/** The selectors a setting can have: the editor draws these from the catalogue alone. */
const SETTING_KINDS = new Set(["select", "number", "boolean", "time", "entity", "text"]);

/** One light of a Scene, as scene.apply takes it: a state, and a brightness (0-255) or brightness_pct when on. */
export interface SceneLight {
    entity: string;
    state: "on" | "off";
    brightness?: number;
    brightness_pct?: number;
}

/**
 * An action input as the editor shows it: none, a Scene (one scene.apply the editor would write the same way), or
 * anything else as YAML, kept as it was.
 */
export type Action = {kind: "none"} | {kind: "scene"; lights: SceneLight[]} | {kind: "yaml"; value: unknown};

/** One button's inputs. */
export interface ButtonConfig {
    targets: string[];
    /** The Tap mode: toggle, on, off, brighten, dim, room_off, room_master or scene. */
    mode: string;
    hold: boolean;
    /** How a hold ramps: stepped (a new brightness every Hold tick) or smooth (a Zigbee2MQTT level move). */
    holdStyle: string;
    tap: Action;
    double: Action;
    triple: Action;
    quad: Action;
    /** The tap count that does Room Night Mode instead of its action: none, double, triple or quad. */
    roomNight: string;
    /** LED colour selects, when the button lights other LEDs than its own. */
    led: string[];
    /** LED watches, when the LED follows other entities than Targets. */
    watch: string[];
    on: string;
    off: string;
    nightOn: string;
    nightOff: string;
}

/** One c4_device automation's inputs, as the editor shows them. */
export interface DeviceConfig {
    /** The Control4 device's HA device id. */
    device: string | null;
    roomExtra: string[];
    /** Buttons 1-6, in order. */
    buttons: ButtonConfig[];
    /** Every other input, by its key, from the Response, Dimming, LED, Night and Night Dim sections. */
    settings: Record<string, unknown>;
}

const ACTION_FIELDS = new Set<string>(["action", "double", "triple", "quad"]);

/** What the editor model calls a button field. */
const MODEL_FIELD: Record<(typeof BUTTON_FIELDS)[number], keyof ButtonConfig> = {
    targets: "targets",
    mode: "mode",
    hold: "hold",
    hold_style: "holdStyle",
    action: "tap",
    double: "double",
    triple: "triple",
    quad: "quad",
    room_night: "roomNight",
    led: "led",
    watch: "watch",
    on: "on",
    off: "off",
    night_on: "nightOn",
    night_off: "nightOff",
};

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
/** The button fields that are lists of entities. */
const LIST_FIELDS = new Set<string>(["targets", "led", "watch"]);
/**
 * An entity list as the editor holds it. An automation written by hand may have one entity, or nothing, where the
 * blueprint takes a list; it is shown as the list it means, and stays as written until it is edited (writeConfig).
 */
const entityList = (x: unknown): string[] => (Array.isArray(x) ? x.filter((e): e is string => typeof e === "string") : typeof x === "string" && x ? [x] : []);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What stops the editor from showing or keeping every input of a blueprint: a button input it doesn't know, one it
 * expects that is missing, or a setting whose selector it can't draw. Empty for the blueprint it was written for.
 */
export function catalogueGaps(catalogue: Catalogue): string[] {
    const gaps: string[] = [];
    for (const input of catalogue.inputs.values()) {
        const field = buttonField(input.key);
        if (field === undefined) {
            if (!(DEVICE_INPUTS as readonly string[]).includes(input.key) && !SETTING_KINDS.has(input.selectorKind))
                gaps.push(`${input.key}: a ${input.selectorKind || "missing"} selector the editor cannot draw`);
        } else if (field === null) gaps.push(`${input.key}: a button input the editor does not know`);
    }
    for (let n = 1; n <= BUTTONS; n++)
        for (const f of BUTTON_FIELDS) if (!catalogue.inputs.has(`b${n}_${f}`)) gaps.push(`b${n}_${f}: missing from the blueprint`);
    return gaps.sort();
}

/** A button input's field name; null for a `b<N>_` input the editor doesn't know; undefined for a device-wide one. */
function buttonField(key: string): (typeof BUTTON_FIELDS)[number] | null | undefined {
    const m = /^b(\d+)_(.+)$/.exec(key);
    if (!m) return undefined;
    return (BUTTON_FIELDS as readonly string[]).includes(m[2]) && Number(m[1]) <= BUTTONS ? (m[2] as (typeof BUTTON_FIELDS)[number]) : null;
}

/** An input's value as HA would take it: the automation's own, else the blueprint's default. */
function effective(inputs: Inputs, input: CatalogueInput): unknown {
    return input.key in inputs ? inputs[input.key] : input.default;
}

/** The editor's model of an automation's inputs. */
export function readConfig(inputs: Inputs, catalogue: Catalogue): DeviceConfig {
    const value = (key: string): unknown => {
        const input = catalogue.inputs.get(key);
        return structuredClone(input ? effective(inputs, input) : inputs[key]);
    };
    const buttons: ButtonConfig[] = [];
    for (let n = 1; n <= BUTTONS; n++) {
        const b: Record<string, unknown> = {};
        for (const f of BUTTON_FIELDS) {
            const v = value(`b${n}_${f}`);
            b[MODEL_FIELD[f]] = ACTION_FIELDS.has(f) ? readAction(v) : LIST_FIELDS.has(f) ? entityList(v) : v;
        }
        buttons.push(b as unknown as ButtonConfig);
    }
    const settings: Record<string, unknown> = {};
    for (const input of catalogue.inputs.values())
        if (buttonField(input.key) === undefined && !(DEVICE_INPUTS as readonly string[]).includes(input.key)) settings[input.key] = value(input.key);
    return {device: (value("c4_device") as string | undefined) ?? null, roomExtra: entityList(value("room_extra")), buttons, settings};
}

/**
 * The automation's inputs after the edits in `config`, starting from `base` (the inputs `config` was read from). An
 * input whose value is what `base` already gives (its own, or the default) is left as `base` has it, present or
 * absent; one that changed is written. Inputs the catalogue doesn't declare stay as they are. New keys follow the
 * blueprint's order.
 */
export function writeConfig(config: DeviceConfig, base: Inputs, catalogue: Catalogue): Inputs {
    const out: Inputs = structuredClone(base);
    const put = (input: CatalogueInput, next: unknown) => {
        const field = buttonField(input.key);
        const isList = input.key === "room_extra" || (!!field && LIST_FIELDS.has(field));
        const now = effective(base, input);
        if (!same(next, isList ? entityList(now) : now)) out[input.key] = structuredClone(next);
    };
    for (const input of catalogue.inputs.values()) {
        const field = buttonField(input.key);
        if (field === null) continue;
        if (field !== undefined) {
            const b = config.buttons[Number(/^b(\d+)_/.exec(input.key)?.[1]) - 1];
            if (!b) continue;
            const v = b[MODEL_FIELD[field]];
            put(input, ACTION_FIELDS.has(field) ? writeAction(v as Action) : v);
        } else if (input.key === "c4_device") put(input, config.device);
        else if (input.key === "room_extra") put(input, config.roomExtra);
        else if (input.key in config.settings) put(input, config.settings[input.key]);
    }
    return out;
}

/** An action input as the editor shows it; a Scene only when writing it back gives the very same value. */
function readAction(value: unknown): Action {
    if (Array.isArray(value) && value.length === 0) return {kind: "none"};
    const lights = readScene(value);
    if (lights && same(writeScene(lights), value)) return {kind: "scene", lights};
    return {kind: "yaml", value};
}

/** The value an action input gets for an Action: what c4_device reads as the button's action. */
export function writeAction(action: Action): unknown {
    if (action.kind === "none") return [];
    if (action.kind === "scene") return writeScene(action.lights);
    return action.value;
}

/**
 * The lights of an action that is one scene.apply, or undefined, read as c4_device reads them: `service:` for
 * `action:`, and a YAML boolean for on / off. readAction shows only the form writeScene gives as a Scene.
 */
function readScene(value: unknown): SceneLight[] | undefined {
    if (!Array.isArray(value) || value.length !== 1 || !isRecord(value[0]) || (value[0].action ?? value[0].service) !== "scene.apply") return undefined;
    const entities = isRecord(value[0].data) ? value[0].data.entities : undefined;
    if (!isRecord(entities) || Object.keys(entities).length === 0) return undefined;
    const stateOf = (s: unknown) => (s === true || s === "on" ? "on" : s === false || s === "off" ? "off" : undefined);
    const lights: SceneLight[] = [];
    for (const [entity, spec] of Object.entries(entities)) {
        const state = stateOf(isRecord(spec) ? spec.state : spec);
        if (state === undefined) return undefined;
        const light: SceneLight = {entity, state};
        if (isRecord(spec) && typeof spec.brightness === "number") light.brightness = spec.brightness;
        if (isRecord(spec) && typeof spec.brightness_pct === "number") light.brightness_pct = spec.brightness_pct;
        lights.push(light);
    }
    return lights;
}

/** One scene.apply for these lights: a bare "on" / "off" for a light with no brightness. */
function writeScene(lights: SceneLight[]): unknown[] {
    const entities: Record<string, unknown> = {};
    for (const {entity, state, brightness, brightness_pct} of lights) {
        if (brightness === undefined && brightness_pct === undefined) entities[entity] = state;
        else entities[entity] = {state, ...(brightness !== undefined ? {brightness} : {}), ...(brightness_pct !== undefined ? {brightness_pct} : {})};
    }
    return [{action: "scene.apply", data: {entities}}];
}

/** What button `n`'s hold works on: its Targets, or every button's and the Room extras for a Room off / Room master button. */
export function holdTargets(config: DeviceConfig, n: number): string[] {
    const b = config.buttons[n - 1];
    if (!b) return [];
    return b.mode === "room_off" || b.mode === "room_master" ? [...config.buttons.flatMap((x) => x.targets), ...config.roomExtra] : b.targets;
}

/**
 * What button `n`'s hold does, as c4_device decides it: ramps its lights; else, with a fan among them and no light,
 * steps the fan's speed; else nothing.
 */
export function holdWorks(config: DeviceConfig, n: number): "lights" | "fan" | "nothing" {
    const targets = holdTargets(config, n);
    if (targets.some((e) => e.startsWith("light."))) return "lights";
    return targets.some((e) => e.startsWith("fan.")) ? "fan" : "nothing";
}

/**
 * `config` with button `n` (1-6) made a Scene of these lights: its Tap action, its Targets (the same lights, so the
 * two can't disagree) and its Tap mode.
 */
export function setScene(config: DeviceConfig, n: number, lights: SceneLight[]): DeviceConfig {
    if (!Number.isInteger(n) || n < 1 || n > BUTTONS) throw new Error(`no button ${n}`);
    const next = structuredClone(config);
    const b = next.buttons[n - 1];
    b.mode = "scene";
    b.tap = {kind: "scene", lights: structuredClone(lights)};
    b.targets = lights.map((l) => l.entity);
    return next;
}

/**
 * Why a Scene button won't show its Scene: what makes c4_device show the Fault colour (no single scene.apply, or other
 * lights than Targets), and an LED watch, which the LED follows instead. Empty for a button that isn't a Scene.
 */
export function sceneProblems(b: ButtonConfig): string[] {
    if (b.mode !== "scene") return [];
    const problems: string[] = [];
    const lights =
        b.tap.kind === "scene" ? b.tap.lights.map((l) => l.entity) : (readScene(b.tap.kind === "yaml" ? b.tap.value : undefined) ?? []).map((l) => l.entity);
    if (lights.length === 0) problems.push("The Tap action is not one scene.apply.");
    else if (!same([...new Set(lights)].sort(), [...new Set(b.targets)].sort())) problems.push("The Scene and Targets name different lights.");
    if (b.watch.length > 0) problems.push("LED watches is set, so the LED follows those entities, not the Scene.");
    return problems;
}
