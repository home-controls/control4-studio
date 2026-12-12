/**
 * The visual editor's model of one c4_remote automation, and the mapping between it and the automation's
 * `use_blueprint.input`, by c4_device's rules (device-config.ts): reading then writing an automation nobody edited gives
 * it back unchanged, an input the automation left out stays out, and an input the blueprint no longer declares is kept.
 * The tables c4_remote's rules use (each preset's commands, the keys that repeat, the transport keys) are read from the
 * blueprint itself (blueprints/c4_remote.yaml), so the editor and the automation can't disagree on them.
 */

import {parseDocument} from "yaml";

import {type Catalogue, type CatalogueInput, INPUT_TAG, readCatalogue} from "./catalogue";
import type {EntityState} from "./led-preview";
import {REMOTE_PROFILES, remoteKeys} from "./profiles";

/** A c4_remote automation's `use_blueprint.input`. */
export type Inputs = Record<string, unknown>;

/** c4_remote's inputs, and the tables its rules use. */
export interface RemoteRules {
    catalogue: Catalogue;
    /** Each preset's command for each key it has one for. */
    presets: Readonly<Record<string, Readonly<Record<string, string>>>>;
    /** The keys that repeat while held. */
    repeatKeys: readonly string[];
    /** The keys that go to the transport player when Transport says so, and the media_player action each runs. */
    transportKeys: Readonly<Record<string, string>>;
    /** The remotes' own names for keys whose c4_remote name differs (the SR260's `reverse` is `rewind`). */
    renamed: Readonly<Record<string, string>>;
}

/** The keys that go to the volume player when they have no command, and the media_player action each runs. */
export const VOLUME_KEYS: Readonly<Record<string, string>> = {volume_up: "volume_up", volume_down: "volume_down", mute: "volume_mute"};

/** The input that picks the remote; every input but it and the keys' is a setting. */
const REMOTE_INPUT = "remote";

/** The selectors a setting can have: the editor draws these from the catalogue alone. */
const SETTING_KINDS = new Set(["select", "number", "boolean", "entity", "text", "color_rgb"]);

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** c4_remote's rules, from its blueprint's YAML text. Throws when a table is missing or isn't the shape the rules use. */
export function readRemoteRules(blueprintYaml: string): RemoteRules {
    const catalogue = readCatalogue(blueprintYaml);
    const doc = parseDocument(blueprintYaml, {customTags: [INPUT_TAG as never], uniqueKeys: true});
    const v = (doc.toJS() as {variables?: Record<string, unknown>}).variables ?? {};
    const table = (name: string): Record<string, unknown> => {
        if (!isRecord(v[name])) throw new Error(`c4_remote: no ${name} table in its variables`);
        return v[name] as Record<string, unknown>;
    };
    const strings = (name: string, x: unknown): Record<string, string> => {
        if (!isRecord(x) || !Object.values(x).every((s) => typeof s === "string")) throw new Error(`c4_remote: ${name} is not a table of text`);
        return x as Record<string, string>;
    };
    const presets = Object.fromEntries(Object.entries(table("presets")).map(([p, cmds]) => [p, strings(`presets.${p}`, cmds)]));
    if (!Array.isArray(v.repeat_keys) || !v.repeat_keys.every((x) => typeof x === "string")) throw new Error("c4_remote: repeat_keys is not a list of keys");
    return {
        catalogue,
        presets,
        repeatKeys: v.repeat_keys as string[],
        transportKeys: strings("transport_keys", table("transport_keys")),
        renamed: strings("renamed", table("renamed")),
    };
}

/** A key's action as the editor shows it: none, or anything else as YAML, kept as it was. */
export type KeyAction = {kind: "none"} | {kind: "yaml"; value: unknown};

/** One key's inputs. */
export interface KeyConfig {
    /** Its command: blank for the preset's, `none` for nothing. */
    command: string;
    action: KeyAction;
}

/** One custom menu item: its label on the screen, and the action a pick runs. */
export interface MenuItem {
    label: string;
    action: KeyAction;
}

/** One menu's inputs (`menu_<n>_...`). */
export interface MenuConfig {
    /** The key that shows it, or "none". */
    key: string;
    title: string;
    /** custom, sources, entities or rooms. */
    kind: string;
    /** Custom menus: its items, empty ones included, in order. */
    items: MenuItem[];
    /** Sources menus: the media player, as its input holds it (an entity id, or [] when empty). */
    player: unknown;
    /** Sources menus: the sources left out, separated by |. */
    exclude: string;
    /** Entities menus: the entities, and whether to list the room the room helper names instead. */
    entities: string[];
    followRoom: boolean;
    /** Rooms menus: the areas, by id. */
    areas: string[];
    /** Whether the key's action runs as well, before the menu shows (else only while the menu has nothing to list). */
    actionFirst: boolean;
}

/** One c4_remote automation's inputs, as the editor shows them. */
export interface RemoteConfig {
    /** The remote's HA device id. */
    remote: string | null;
    /** Each key's inputs, by c4_remote's name for the key. */
    keys: Record<string, KeyConfig>;
    /** The menus, menu 1 first. */
    menus: MenuConfig[];
    /** Every other input by its key: the player, the screen, the text colour and the menu timeout. */
    settings: Record<string, unknown>;
}

/** The fields of a menu's inputs, and what the model calls each (`item_<i>` and `action_<i>` are its items). */
const MENU_FIELDS: Record<string, keyof MenuConfig> = {
    key: "key",
    title: "title",
    kind: "kind",
    player: "player",
    exclude: "exclude",
    entities: "entities",
    follow_room: "followRoom",
    areas: "areas",
    action_first: "actionFirst",
};

/** A menu input's menu number and field (`menu_2_item_3` is menu 2, item_3); undefined for any other input. */
function menuInput(input: string): {n: number; field: string} | undefined {
    const m = /^menu_(\d+)_(.+)$/.exec(input);
    return m ? {n: Number(m[1]), field: m[2]} : undefined;
}

/** How many menus c4_remote has, and how many items each: from its inputs (`menu_<n>_key`, `menu_1_item_<i>`). */
export function menuShape(catalogue: Catalogue): {menus: number; items: number} {
    const keys = [...catalogue.inputs.keys()];
    return {menus: keys.filter((k) => /^menu_\d+_key$/.test(k)).length, items: keys.filter((k) => /^menu_1_item_\d+$/.test(k)).length};
}

/** Whether a menu has anything to list, as c4_remote decides it: an item, a player, entities of its own, rooms. */
export function menuHasContent(m: MenuConfig): boolean {
    if (m.kind === "custom") return m.items.some((i) => i.label.trim() !== "");
    if (m.kind === "sources") return entityOf(m.player) !== "";
    if (m.kind === "entities") return m.entities.length > 0;
    if (m.kind === "rooms") return m.areas.length > 0;
    return false;
}

/** The menu a key shows (1-6): the first on it that has anything to list; 0 for none. */
export function menuOfKey(config: RemoteConfig, key: string): number {
    return config.menus.findIndex((m) => m.key === key && menuHasContent(m)) + 1;
}

/** The keys c4_remote has inputs for: each `<key>_command` that has a `<key>_action`, in the blueprint's order. */
export function remoteKeyNames(catalogue: Catalogue): string[] {
    return [...catalogue.inputs.keys()]
        .filter((k) => k.endsWith("_command") && catalogue.inputs.has(`${k.slice(0, -"_command".length)}_action`))
        .map((k) => k.slice(0, -"_command".length));
}

/** The key an input belongs to, or undefined for the remote and the settings. */
function keyOf(input: string, keys: ReadonlySet<string>): string | undefined {
    const m = /^(.+)_(command|action)$/.exec(input);
    return m && keys.has(m[1]) ? m[1] : undefined;
}

/**
 * What stops the editor from showing or keeping every input of c4_remote: a key one of the remotes has with no
 * inputs, a key input for a key neither remote has, a setting whose selector it can't draw, or a table naming a key
 * c4_remote has no inputs for. Empty for the blueprint it was written for.
 */
export function remoteCatalogueGaps(rules: RemoteRules): string[] {
    const {catalogue} = rules;
    const gaps: string[] = [];
    const onRemotes = new Set(Object.values(REMOTE_PROFILES).flatMap((p) => remoteKeys(p).map((k) => k.key)));
    const keys = new Set(remoteKeyNames(catalogue));
    for (const key of onRemotes)
        for (const f of ["command", "action"]) if (!catalogue.inputs.has(`${key}_${f}`)) gaps.push(`${key}_${f}: missing from the blueprint`);
    const shape = menuShape(catalogue);
    for (const input of catalogue.inputs.values()) {
        const key = keyOf(input.key, keys);
        const menu = menuInput(input.key);
        if (key !== undefined) {
            if (!onRemotes.has(key)) gaps.push(`${input.key}: a key neither remote has`);
        } else if (menu) {
            const item = /^(item|action)_(\d+)$/.exec(menu.field);
            if (menu.n < 1 || menu.n > shape.menus) gaps.push(`${input.key}: a menu c4_remote has no key input for`);
            else if (item ? Number(item[2]) < 1 || Number(item[2]) > shape.items : !(menu.field in MENU_FIELDS))
                gaps.push(`${input.key}: a menu input the editor does not know`);
        } else if (input.key !== REMOTE_INPUT && !SETTING_KINDS.has(input.selectorKind))
            gaps.push(`${input.key}: a ${input.selectorKind || "missing"} selector the editor cannot draw`);
    }
    for (let n = 1; n <= shape.menus; n++)
        for (const f of [...Object.keys(MENU_FIELDS), ...Array.from({length: shape.items}, (_, i) => [`item_${i + 1}`, `action_${i + 1}`]).flat()])
            if (!catalogue.inputs.has(`menu_${n}_${f}`)) gaps.push(`menu_${n}_${f}: missing from the blueprint`);
    const tables = {
        ...Object.fromEntries(Object.entries(rules.presets).map(([p, cmds]) => [`presets.${p}`, Object.keys(cmds)])),
        repeat_keys: rules.repeatKeys,
        transport_keys: Object.keys(rules.transportKeys),
        renamed: Object.values(rules.renamed),
    };
    for (const [name, named] of Object.entries(tables)) for (const key of named) if (!keys.has(key)) gaps.push(`${name}: names '${key}', which has no inputs`);
    return gaps.sort();
}

/** An input's value as HA would take it: the automation's own, else the blueprint's default. */
function effective(inputs: Inputs, input: CatalogueInput): unknown {
    return input.key in inputs ? inputs[input.key] : input.default;
}

/** The editor's model of an automation's inputs. */
export function readRemoteConfig(inputs: Inputs, rules: RemoteRules): RemoteConfig {
    const {catalogue} = rules;
    const value = (key: string): unknown => {
        const input = catalogue.inputs.get(key);
        return structuredClone(input ? effective(inputs, input) : inputs[key]);
    };
    const names = remoteKeyNames(catalogue);
    const keySet = new Set(names);
    const keys: Record<string, KeyConfig> = {};
    for (const key of names) {
        const command = value(`${key}_command`);
        const action = value(`${key}_action`);
        keys[key] = {
            command: command === undefined || command === null ? "" : String(command),
            action: Array.isArray(action) && action.length === 0 ? {kind: "none"} : {kind: "yaml", value: action},
        };
    }
    const shape = menuShape(catalogue);
    const menus: MenuConfig[] = Array.from({length: shape.menus}, (_, i) => {
        const f = (field: string) => value(`menu_${i + 1}_${field}`);
        const list = (x: unknown) => (Array.isArray(x) ? x.map(String) : typeof x === "string" && x ? [x] : []);
        return {
            key: String(f("key") ?? "none"),
            title: String(f("title") ?? ""),
            kind: String(f("kind") ?? "custom"),
            items: Array.from({length: shape.items}, (_, j) => {
                const label = f(`item_${j + 1}`);
                const action = f(`action_${j + 1}`);
                return {
                    label: label === undefined || label === null ? "" : String(label),
                    action: Array.isArray(action) && action.length === 0 ? {kind: "none"} : {kind: "yaml", value: action},
                } as MenuItem;
            }),
            player: f("player") ?? [],
            exclude: String(f("exclude") ?? ""),
            entities: list(f("entities")),
            followRoom: f("follow_room") === true,
            areas: list(f("areas")),
            actionFirst: f("action_first") === true,
        };
    });
    const settings: Record<string, unknown> = {};
    for (const input of catalogue.inputs.values())
        if (input.key !== REMOTE_INPUT && keyOf(input.key, keySet) === undefined && !menuInput(input.key)) settings[input.key] = value(input.key);
    return {remote: (value(REMOTE_INPUT) as string | undefined) ?? null, keys, menus, settings};
}

/**
 * The automation's inputs after the edits in `config`, starting from `base` (the inputs `config` was read from). An
 * input whose value is what `base` already gives (its own, or the default) is left as `base` has it, present or
 * absent; one that changed is written. Inputs the catalogue doesn't declare stay as they are. New keys follow the
 * blueprint's order.
 */
export function writeRemoteConfig(config: RemoteConfig, base: Inputs, rules: RemoteRules): Inputs {
    const {catalogue} = rules;
    const out: Inputs = structuredClone(base);
    const keySet = new Set(remoteKeyNames(catalogue));
    for (const input of catalogue.inputs.values()) {
        const was = effective(base, input);
        const put = (next: unknown, unchanged = same(next, was)) => {
            if (!unchanged) out[input.key] = structuredClone(next);
        };
        const key = keyOf(input.key, keySet);
        const menu = menuInput(input.key);
        // Text reads as text: a value stored as a number (1) is unchanged while its text is.
        const putText = (next: string) => put(next, next === (was === undefined || was === null ? "" : String(was)));
        if (key !== undefined) {
            const k = config.keys[key];
            if (!k) continue;
            if (input.key.endsWith("_command")) putText(k.command);
            else put(k.action.kind === "none" ? [] : k.action.value);
        } else if (menu) {
            const m = config.menus[menu.n - 1];
            if (!m) continue;
            const item = /^(item|action)_(\d+)$/.exec(menu.field);
            if (item) {
                const it = m.items[Number(item[2]) - 1];
                if (!it) continue;
                if (item[1] === "item") putText(it.label);
                else put(it.action.kind === "none" ? [] : it.action.value);
            } else if (menu.field in MENU_FIELDS) {
                const next = m[MENU_FIELDS[menu.field]];
                if (typeof next === "string") putText(next);
                else put(next);
            }
        } else if (input.key === REMOTE_INPUT) put(config.remote);
        else if (input.key in config.settings) put(config.settings[input.key]);
    }
    return out;
}

/** What a press of a key does. */
export type KeyEffect =
    /** Shows its menu (1-6), after running the key's action when the menu says so and the key has one. */
    | {kind: "menu"; menu: number; action: boolean}
    /** Runs the key's action. */
    | {kind: "action"}
    /** Sends a command to the remote entity: the key's own, or the preset's. */
    | {kind: "command"; command: string; entity: string; from: "own" | "preset"}
    /** Runs a media_player action on a player: the volume keys on the volume player, transport keys on the transport player. */
    | {kind: "player"; action: string; entity: string}
    | {kind: "nothing"};

/** What a key does when pressed, and whether holding it does it again. */
export interface KeyBehaviour {
    effect: KeyEffect;
    /** Whether each tick of the key held down does it again: the navigation and volume keys, unless they run an action. */
    repeats: boolean;
}

/** An entity input's value: an entity id, or "" when it is empty ([] or none). */
export function entityOf(value: unknown): string {
    return typeof value === "string" ? value : "";
}

/**
 * What a press of `key` does, as c4_remote decides it: its menu, when one on it has anything to list (its action first,
 * when the menu says so); else its action;
 * else its command (its own, or the preset's) to the remote entity; else, for a volume key, the volume player; else,
 * for a transport key when Transport says so, the transport player. Mute goes only to a player that can mute: with `states`, a player whose supported_features lack
 * it gets nothing; without, it is taken that it can.
 */
export function keyBehaviour(config: RemoteConfig, rules: RemoteRules, key: string, states?: Readonly<Record<string, EntityState>>): KeyBehaviour {
    const effect = keyEffect(config, rules, key, states);
    return {effect, repeats: rules.repeatKeys.includes(key) && effect.kind !== "action" && effect.kind !== "menu"};
}

function keyEffect(config: RemoteConfig, rules: RemoteRules, key: string, states?: Readonly<Record<string, EntityState>>): KeyEffect {
    const k = config.keys[key];
    if (!k) return {kind: "nothing"};
    const menu = menuOfKey(config, key);
    if (menu > 0) return {kind: "menu", menu, action: config.menus[menu - 1].actionFirst && k.action.kind !== "none"};
    if (k.action.kind !== "none") return {kind: "action"};
    const s = config.settings;
    const own = k.command.trim();
    const silenced = own.toLowerCase() === "none";
    const transport = s.transport === "media_player" && key in rules.transportKeys;
    const preset = rules.presets[String(s.preset)]?.[key] ?? "";
    const command = silenced ? "" : own || (transport ? "" : preset);
    const remoteTarget = entityOf(s.remote_target);
    if (command && remoteTarget) return {kind: "command", command, entity: remoteTarget, from: own ? "own" : "preset"};
    if (silenced) return {kind: "nothing"};
    const volume = entityOf(s.volume_target);
    if (key in VOLUME_KEYS && volume) {
        const features = Number(states?.[volume]?.attributes?.supported_features ?? 0);
        // A player without mute (feature 8) gets nothing: Home Assistant refuses volume_mute on it.
        if (key === "mute" && states && Math.floor(features / 8) % 2 !== 1) return {kind: "nothing"};
        return {kind: "player", action: VOLUME_KEYS[key], entity: volume};
    }
    const player = entityOf(s.transport_player);
    if (transport && player) return {kind: "player", action: rules.transportKeys[key], entity: player};
    return {kind: "nothing"};
}
