/**
 * Moving a remote from the older remote blueprints to one c4_remote automation: what its older automations do, as
 * c4_remote's inputs, and what doesn't move. Pure: the server reads the automations and each blueprint's defaults, and
 * the page shows what doesn't move before anything is saved.
 *
 * A key does what it did: the same command to the same remote entity, the same action, the volume and transport players
 * as before, and nothing where it did nothing. The preset is the one that leaves the fewest commands to write. Menu
 * dispatchers a key ran become that key's menu; the Watch / Listen / List menus and the colour-key menus become menus on
 * their keys; room display, now playing and the SR260 screen become the screen settings.
 */

import {clockSeconds} from "./automation-steps";
import type {RemoteModel} from "./profiles";
import {REMOTE_PROFILES, remoteKeys} from "./profiles";
import {
    entityOf,
    type Inputs,
    type KeyAction,
    type MenuConfig,
    menuShape,
    type RemoteConfig,
    type RemoteRules,
    readRemoteConfig,
    VOLUME_KEYS,
    writeRemoteConfig,
} from "./remote-config";

/** The remote blueprints before c4_remote, one automation each per purpose. */
export const OLDER_REMOTE_BLUEPRINTS = [
    "c4_sr250_color_menus",
    "c4_sr250_media_player",
    "c4_sr250_menu",
    "c4_sr250_now_playing",
    "c4_sr250_room_display",
    "c4_sr260_media_player",
    "c4_sr260_menu_dispatcher",
    "c4_sr260_screen",
] as const;
export type OlderRemoteBlueprint = (typeof OLDER_REMOTE_BLUEPRINTS)[number];

/**
 * How a remote's problem starts while only the older remote blueprints set it up (src/server/remotes.ts): on its page
 * the move banner says it instead.
 */
export const OLDER_ONLY = "Set up with the older remote blueprints";

/** One automation of an older remote blueprint. */
export interface OlderAutomation {
    id: string;
    entityId: string | null;
    alias: string;
    blueprint: OlderRemoteBlueprint;
    enabled: boolean;
    /** Its `use_blueprint.input`, as stored: inputs it leaves out take the blueprint's defaults. */
    inputs: Inputs;
}

/** Something of an older automation that c4_remote doesn't take: the user decides before saving. */
export interface LeftBehind {
    /** The automation's alias. */
    automation: string;
    what: string;
}

/** A remote's older set-up, as one c4_remote automation. */
export interface RemoteMove {
    /** The c4_remote automation's inputs: the remote, then every input that isn't c4_remote's default. */
    inputs: Inputs;
    /** What doesn't move. */
    left: LeftBehind[];
    /** What c4_remote does differently, in plain words. */
    changes: string[];
    /** The automations it replaces (their ids), to turn off once it is saved. Nothing is deleted. */
    replaces: string[];
}

export interface MoveRequest {
    /** The remote's device id. */
    remote: string;
    model: RemoteModel;
    /** Every older automation that names the remote. */
    automations: OlderAutomation[];
    rules: RemoteRules;
    /** Each older blueprint's input defaults (as Home Assistant has the blueprint), for the inputs an automation leaves out. */
    defaults: Partial<Record<OlderRemoteBlueprint, Inputs>>;
}

/** What a key did: a command to the remote entity, the volume or transport player, an action, or nothing. */
type Want = {kind: "command"; command: string} | {kind: "player"} | {kind: "action"; action: unknown[]} | {kind: "nothing"};

/** A menu, before it has a number. */
type Menu = Omit<MenuConfig, "items"> & {items: {label: string; action: unknown[]}[]; from: string; timeout?: number};

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const text = (x: unknown): string => (x === undefined || x === null ? "" : String(x));
/** An action input's steps: [] for none. */
const steps = (x: unknown): unknown[] => (Array.isArray(x) ? x : isRecord(x) ? [x] : []);
/** An entity input's entities: an id, a list of ids, or none. */
const entities = (x: unknown): string[] => [x].flat().filter((e): e is string => typeof e === "string" && e !== "");
/** A single-entity input's entity, or "" for none. */
const one = (x: unknown): string => entities(x)[0] ?? "";

/** A duration input's seconds: "HH:MM:SS" or "HH:MM", {hours, minutes, seconds}, or a number. */
export function durationSeconds(x: unknown): number | undefined {
    if (typeof x === "number") return x;
    if (typeof x === "string") return /^\d+$/.test(x.trim()) ? Number(x) : clockSeconds(x);
    if (isRecord(x)) return Number(x.days ?? 0) * 86400 + Number(x.hours ?? 0) * 3600 + Number(x.minutes ?? 0) * 60 + Number(x.seconds ?? 0);
    return undefined;
}

/** Whether a target selector's value names anything. */
function targetsAnything(x: unknown): boolean {
    return isRecord(x) && ["entity_id", "device_id", "area_id", "floor_id", "label_id"].some((k) => entities(x[k]).length > 0);
}

/** The automation a one-step action runs with automation.trigger, or undefined for any other action. */
export function triggeredAutomation(action: unknown): string | undefined {
    const s = steps(action);
    if (s.length !== 1 || !isRecord(s[0])) return undefined;
    const step = s[0];
    if ((step.action ?? step.service) !== "automation.trigger") return undefined;
    const ids = entities(isRecord(step.target) ? step.target.entity_id : isRecord(step.data) ? step.data.entity_id : step.entity_id);
    return ids.length === 1 ? ids[0] : undefined;
}

/** Whether an action runs one of `ids` anywhere in it. */
function mentions(action: unknown, ids: readonly string[]): string[] {
    const json = JSON.stringify(action ?? null);
    return ids.filter((id) => json.includes(`"${id}"`));
}

const commandWant = (command: unknown): Want => (text(command).trim() === "" ? {kind: "nothing"} : {kind: "command", command: text(command)});
const actionWant = (action: unknown): Want => (steps(action).length ? {kind: "action", action: steps(action)} : {kind: "nothing"});

/** The SR250 media player's keys and player settings. */
function sr250MediaPlayer(e: Inputs) {
    const want: Record<string, Want> = {};
    for (const key of ["up", "down", "left", "right", "select"]) want[key] = commandWant(e[`${key}_command`]);
    // Cancel and Menu both send its menu command.
    want.menu = want.cancel = commandWant(e.menu_command);
    want.control4 = commandWant(e.home_command);
    want.rewind = commandWant(e.rewind_command);
    want.fast_forward = commandWant(e.ff_command);
    const transport = one(e.transport_player);
    const volume = one(e.volume_player);
    for (const key of ["play", "pause", "stop", "skip_forward", "skip_back"]) want[key] = transport ? {kind: "player"} : {kind: "nothing"};
    for (const key of Object.keys(VOLUME_KEYS)) want[key] = volume ? {kind: "player"} : {kind: "nothing"};
    want.room_off = targetsAnything(e.room_off_targets)
        ? {kind: "action", action: [{action: "media_player.turn_off", target: e.room_off_targets}]}
        : {kind: "nothing"};
    for (const key of ["watch", "listen", "list", "guide", "info", "dvr", "record", "red", "green", "yellow", "blue", "channel_up", "channel_down"])
        want[key] = actionWant(e[`on_${key}`]);
    const settings: Record<string, unknown> = {remote_target: one(e.nav_remote), volume_target: volume};
    if (transport) Object.assign(settings, {transport: "media_player", transport_player: transport});
    return {want, settings};
}

/** The SR260 media player's keys and player settings. */
function sr260MediaPlayer(e: Inputs) {
    const want: Record<string, Want> = {};
    const commands: Record<string, string> = {control4: "home_command"};
    for (const key of [
        "up",
        "down",
        "left",
        "right",
        "select",
        "play",
        "pause",
        "stop",
        "skip_forward",
        "skip_back",
        "rewind",
        "fast_forward",
        "record",
        "cancel",
        "menu",
        "info",
        "guide",
        "page_up",
        "page_down",
        "channel_up",
        "channel_down",
        "red",
        "green",
        "yellow",
        "blue",
        "star",
        "hash",
    ])
        commands[key] = `${key}_command`;
    for (const [key, input] of Object.entries(commands)) want[key] = commandWant(e[input]);
    const digits = text(e.digit_command_template);
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) want[`digit_${n}`] = commandWant(digits === "" ? "" : digits.replaceAll("{n}", String(n)));
    const volume = one(e.volume_target);
    for (const key of Object.keys(VOLUME_KEYS)) want[key] = volume ? {kind: "player"} : {kind: "nothing"};
    for (const key of ["room_off", "watch", "listen", "list", "i", "ii", "iii", "prev", "dvr"]) want[key] = actionWant(e[`on_${key}`]);
    return {want, settings: {remote_target: one(e.remote_target), volume_target: volume} as Record<string, unknown>};
}

/** A key's inputs under a preset: what to write so it does `want`, or undefined when the preset can't. */
function keyInputs(
    key: string,
    want: Want,
    preset: Readonly<Record<string, string>>,
    settings: Record<string, unknown>,
    rules: RemoteRules,
): {command?: string; action?: unknown[]} | undefined {
    const given = preset[key] ?? "";
    const transport = settings.transport === "media_player" && key in rules.transportKeys;
    // A blank command goes to a player when Transport sends this key there, or it is a volume key with a volume player.
    const toPlayer = (transport && entityOf(settings.transport_player) !== "") || (key in VOLUME_KEYS && entityOf(settings.volume_target) !== "");
    switch (want.kind) {
        case "action":
            return {action: want.action};
        case "command":
            return want.command === given && !transport ? {} : {command: want.command};
        case "player":
            return given === "" || transport ? {} : undefined;
        case "nothing":
            return toPlayer || (given !== "" && !transport) ? {command: "none"} : {};
    }
}

const SCREEN_FROM: Partial<Record<OlderRemoteBlueprint, Record<string, string>>> = {
    c4_sr260_screen: {
        player: "screen_player",
        playing_color: "playing_color",
        paused_color: "paused_color",
        idle_color: "idle_color",
        dark_entity: "dark_entity",
        night_level: "night_level",
        night_level_entity: "night_level_entity",
        alert_entities: "alert_entities",
        alert_color: "alert_color",
        show_app: "show_app",
        max_length: "max_length",
        pick_return: "pick_return",
    },
    c4_sr250_now_playing: {source_player: "screen_player", max_length: "max_length"},
    c4_sr250_room_display: {room_helper: "room_helper", room_override: "room_name", fallback_room: "fallback_room", max_length: "max_length"},
    c4_sr250_color_menus: {room_helper: "room_helper", now_player: "screen_player"},
};
/** c4_remote's single-entity settings: an entity, or [] for none. */
const SINGLE_ENTITY = new Set(["screen_player", "room_helper", "dark_entity", "night_level_entity", "remote_target", "volume_target", "transport_player"]);
/** What a setting is called on the page, for the notes. */
const SETTING_NAMES: Record<string, string> = {
    screen_player: "The screen's player",
    room_helper: "The room helper",
    room_name: "The room name",
    fallback_room: "The fallback room name",
    max_length: "The longest line",
    remote_target: "The remote entity",
    volume_target: "The volume player",
};

/** The keys that repeat while held on c4_remote are fewer than on the SR260 media player: what a held key did before. */
const HOLD_CHANGE =
    "Holding a key repeats only the arrows, volume, channel, page, Reverse and Forward. The other keys act once per press, where the SR260 media player repeated them.";

/** A remote's older automations as one c4_remote automation. */
export function planRemoteMove(r: MoveRequest): RemoteMove {
    const {rules} = r;
    const left: LeftBehind[] = [];
    const changes: string[] = [];
    const note = (a: OlderAutomation, what: string) => left.push({automation: a.alias, what});
    const effective = (a: OlderAutomation): Inputs => ({...structuredClone(r.defaults[a.blueprint] ?? {}), ...structuredClone(a.inputs)});
    const keys = remoteKeys(REMOTE_PROFILES[r.model]).map((k) => k.key);
    const labelOf = Object.fromEntries(remoteKeys(REMOTE_PROFILES[r.model]).map((k) => [k.key, k.label]));

    // Menu dispatchers run from a key are menus even while turned off (automation.trigger runs them); every other
    // automation that is off does nothing now, so it moves nothing.
    const dispatchers = r.automations.filter((a) => a.blueprint === "c4_sr260_menu_dispatcher");
    const active = r.automations.filter((a) => a.enabled && a.blueprint !== "c4_sr260_menu_dispatcher");
    for (const a of r.automations.filter((x) => !x.enabled && x.blueprint !== "c4_sr260_menu_dispatcher")) note(a, "It is turned off, so it isn't moved.");
    const of = (b: OlderRemoteBlueprint) => active.filter((a) => a.blueprint === b);

    // Keys and the player.
    const want: Record<string, Want> = {};
    const settings: Record<string, unknown> = {};
    const players = [...of("c4_sr260_media_player"), ...of("c4_sr250_media_player")];
    const player = players[0];
    for (const extra of players.slice(1)) note(extra, `The remote's keys move from "${player.alias}"; this one's don't.`);
    if (player) {
        const e = effective(player);
        const got = player.blueprint === "c4_sr260_media_player" ? sr260MediaPlayer(e) : sr250MediaPlayer(e);
        Object.assign(want, got.want);
        Object.assign(settings, got.settings);
        if (player.blueprint === "c4_sr260_media_player") {
            if (text(e.display_text).trim() !== "")
                note(player, `Its LCD text ("${text(e.display_text)}") doesn't move: c4_remote's screen shows the room and the player's app.`);
            const once = keys.filter((k) => !rules.repeatKeys.includes(k) && want[k]?.kind === "command");
            if (once.length) changes.push(HOLD_CHANGE);
        } else if (one(e.volume_player)) changes.push("Mute goes only to a volume player that can mute.");
    }

    // Menus: a dispatcher a key runs, then the Watch / Listen / List menus, then the colour-key menus.
    const menus: Menu[] = [];
    const dispatcherIds = dispatchers.flatMap((d) => (d.entityId ? [d.entityId] : []));
    const shown = new Set<string>();
    const stillRun = new Set<string>();
    for (const key of keys) {
        const w = want[key];
        if (w?.kind !== "action") continue;
        const target = triggeredAutomation(w.action);
        const d = target && dispatchers.find((x) => x.entityId === target);
        if (d) {
            const e = effective(d);
            menus.push({
                key,
                title: text(e.menu_title),
                kind: "custom",
                items: Array.from({length: 8}, (_, i) => ({label: text(e[`item_${i + 1}`]), action: steps(e[`action_${i + 1}`])})),
                player: [],
                exclude: "",
                entities: [],
                followRoom: false,
                actionFirst: false,
                areas: [],
                from: d.alias,
                timeout: durationSeconds(e.selection_timeout),
            });
            want[key] = {kind: "nothing"};
            shown.add(d.id);
            if (Number(e.initial_index ?? 0) !== 0) note(d, `Its menu opened on item ${Number(e.initial_index) + 1}; on c4_remote it opens on the first.`);
            if (JSON.stringify(e.show_trigger) !== JSON.stringify(r.defaults.c4_sr260_menu_dispatcher?.show_trigger))
                note(d, `Its own trigger doesn't move: ${labelOf[key]} shows the menu now.`);
        } else
            for (const id of mentions(w.action, dispatcherIds)) {
                const x = dispatchers.find((y) => y.entityId === id) as OlderAutomation;
                stillRun.add(x.id);
                note(x, `It stays on: ${labelOf[key]}'s action runs it among other steps, and that action moves as it is.`);
            }
    }
    for (const d of dispatchers.filter((x) => !shown.has(x.id) && !stillRun.has(x.id)))
        note(d, `No key shows its menu (c4_remote shows a menu from a key), so it isn't moved.`);
    for (const a of of("c4_sr250_menu")) {
        const e = effective(a);
        const timeout = durationSeconds(e.selection_timeout);
        for (const key of ["watch", "listen"]) {
            if (!one(e[`${key}_player`])) continue;
            menus.push({
                key,
                title: "",
                kind: "sources",
                items: [],
                player: one(e[`${key}_player`]),
                exclude: text(e[`${key}_exclude`]),
                entities: [],
                followRoom: false,
                actionFirst: false,
                areas: [],
                from: a.alias,
                timeout,
            });
        }
        if (entities(e.list_entities).length)
            menus.push({
                key: "list",
                title: "",
                kind: "entities",
                items: [],
                player: [],
                exclude: "",
                entities: entities(e.list_entities),
                followRoom: false,
                actionFirst: false,
                areas: [],
                from: a.alias,
                timeout,
            });
    }
    for (const a of of("c4_sr250_color_menus")) {
        const e = effective(a);
        const timeout = durationSeconds(e.selection_timeout);
        const follow = one(e.room_helper) !== "";
        const titles: Record<string, string> = {red: "Lights", green: "Environment", yellow: "Favorites"};
        for (const key of ["red", "green", "yellow"]) {
            const list = entities(e[`${key}_entities`]);
            if (list.length)
                menus.push({
                    key,
                    title: titles[key],
                    kind: "entities",
                    items: [],
                    player: [],
                    exclude: "",
                    entities: list,
                    followRoom: follow && key !== "yellow",
                    actionFirst: false,
                    areas: [],
                    from: a.alias,
                    timeout,
                });
        }
        const areas = entities(e.blue_areas);
        if (areas.length)
            menus.push({
                key: "blue",
                title: "Rooms",
                kind: "rooms",
                items: [],
                player: [],
                exclude: "",
                entities: [],
                followRoom: false,
                actionFirst: false,
                areas,
                from: a.alias,
                timeout,
            });
        if (follow && (entities(e.red_entities).length || entities(e.green_entities).length))
            changes.push(
                "Away from the remote's own room, the Red and Green menus list that room's lights, switches, fans, thermostats, scenes and scripts, where they listed lights and scenes (Red) and fans, thermostats and sensors (Green).",
            );
        if (entities(e.blue_exclude).length) note(a, "Its \"Never show\" entities don't move: a menu that follows the room lists all of that room's.");
        if (text(e.short_names).trim() !== "") note(a, "Its short names don't move: the menus show each entity's name, without its room.");
        if (entities(e.red_entities).length + entities(e.green_entities).length + entities(e.yellow_entities).length > 0)
            changes.push('A menu lists an unavailable entity too, marked "- ", where the colour-key menus left it out.');
    }
    // One menu per key: c4_remote shows the first a key has.
    const byKey = new Map<string, Menu>();
    for (const m of menus) {
        const first = byKey.get(m.key);
        if (!first) byKey.set(m.key, m);
        else left.push({automation: m.from, what: `Its ${labelOf[m.key]} menu doesn't move: ${labelOf[m.key]} shows "${first.from}"'s menu.`});
    }
    const shape = menuShape(rules.catalogue);
    const kept = [...byKey.values()];
    for (const m of kept.slice(shape.menus))
        left.push({automation: m.from, what: `Its ${labelOf[m.key]} menu doesn't move: c4_remote has ${shape.menus} menus.`});
    const placed = kept.slice(0, shape.menus);
    // A key that ran an action and showed a menu (Watch turned the TV on, and listed its apps) keeps both: the menu runs
    // the key's action first.
    for (const m of placed) if (want[m.key]?.kind === "action") m.actionFirst = true;
    const timeouts = [...new Set(placed.flatMap((m) => (m.timeout === undefined ? [] : [m.timeout])))];

    // The screen.
    const screenFrom = new Map<string, string>();
    for (const b of ["c4_sr260_screen", "c4_sr250_now_playing", "c4_sr250_room_display", "c4_sr250_color_menus"] as const)
        for (const a of of(b)) {
            const e = effective(a);
            for (const [from, to] of Object.entries(SCREEN_FROM[b] ?? {})) {
                const v = SINGLE_ENTITY.has(to) ? one(e[from]) : e[from];
                if (v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) continue;
                if (!(to in settings) || settings[to] === "") {
                    settings[to] = v;
                    screenFrom.set(to, a.alias);
                } else if (JSON.stringify(settings[to]) !== JSON.stringify(v))
                    note(
                        a,
                        `${SETTING_NAMES[to] ?? to} here (${JSON.stringify(v)}) doesn't move: "${screenFrom.get(to)}" has ${JSON.stringify(settings[to])}.`,
                    );
            }
        }
    if (!of("c4_sr250_room_display").length) changes.push('Line 1 of the screen shows the remote\'s room: its area in Home Assistant, else "Home".');
    if (r.model === "C4-SR260" && !of("c4_sr260_screen").length)
        changes.push("c4_remote sets the SR260's text colour: by the screen player's state when it has one, else white.");
    if (screenFrom.get("screen_player") && !of("c4_sr260_screen").length && !of("c4_sr250_now_playing").length)
        changes.push("Line 2 shows the player's app all the time, not only after a pick from a colour-key menu.");

    // The inputs: c4_remote's defaults, then what moved, written by the editor's own mapping.
    const base: Inputs = {remote: r.remote};
    const config: RemoteConfig = readRemoteConfig(base, rules);
    for (const [k, v] of Object.entries(settings))
        if (k in config.settings) config.settings[k] = SINGLE_ENTITY.has(k) ? (entityOf(v) === "" ? [] : v) : structuredClone(v);
    if (timeouts.length) {
        const sel = rules.catalogue.inputs.get("menu_timeout")?.selector as {min?: number; max?: number} | undefined;
        const longest = Math.max(...timeouts);
        const kept = Math.min(Math.max(longest, sel?.min ?? longest), sel?.max ?? longest);
        config.settings.menu_timeout = kept;
        if (kept !== longest) changes.push(`Every menu closes after ${kept} s, the ${kept < longest ? "most" : "least"} c4_remote takes, not ${longest} s.`);
        else if (timeouts.length > 1) changes.push(`Every menu closes after ${kept} s, the longest of the menus' timeouts.`);
    }
    placed.forEach((m, i) => {
        const items: {label: string; action: KeyAction}[] = config.menus[i].items.map((it, j) => {
            const from = m.items[j];
            return from ? {label: from.label, action: from.action.length ? {kind: "yaml", value: from.action} : {kind: "none"}} : it;
        });
        const {from: _from, timeout: _timeout, ...rest} = m;
        config.menus[i] = {...rest, items};
    });
    const presets = ["custom", ...Object.keys(rules.presets).filter((p) => p !== "custom")];
    let best: {preset: string; inputs: Record<string, {command?: string; action?: unknown[]}>; cost: number} | undefined;
    for (const preset of presets) {
        const table = rules.presets[preset] ?? {};
        const out: Record<string, {command?: string; action?: unknown[]}> = {};
        let cost = 0;
        let ok = true;
        for (const key of keys) {
            const got = keyInputs(key, want[key] ?? {kind: "nothing"}, table, config.settings, rules);
            if (!got) {
                ok = false;
                break;
            }
            out[key] = got;
            cost += Object.keys(got).length;
        }
        if (ok && (!best || cost < best.cost)) best = {preset, inputs: out, cost};
    }
    // The custom preset has no commands, so it can always do what the keys did.
    const chosen = best as NonNullable<typeof best>;
    config.settings.preset = chosen.preset;
    for (const [key, got] of Object.entries(chosen.inputs)) {
        if (!config.keys[key]) continue;
        if (got.command !== undefined) config.keys[key].command = got.command;
        if (got.action) config.keys[key].action = {kind: "yaml", value: got.action};
    }

    const replaces = r.automations
        .filter((a) => a.enabled && !stillRun.has(a.id) && (a.blueprint !== "c4_sr260_menu_dispatcher" || shown.has(a.id)))
        .map((a) => a.id);
    return {inputs: writeRemoteConfig(config, base, rules), left, changes: [...new Set(changes)], replaces};
}

/**
 * A remote's move under way, when the remote is read again: with only the automations it replaces that are still among
 * the remote's older ones (and have an entity to turn off), else null: when none is left, or the remote now has a
 * c4_remote automation. An older automation may have been deleted or renamed meanwhile, and the server refuses a save that
 * names one.
 */
export function stillMovingRemote<M extends {replaces: readonly {id: string}[]}>(
    kept: M,
    now: {automation: unknown; older: readonly {id: string; entityId: string | null}[]},
): M | null {
    if (now.automation) return null;
    const there = new Set(now.older.filter((a) => a.entityId).map((a) => a.id));
    const replaces = kept.replaces.filter((a) => there.has(a.id));
    if (!replaces.length) return null;
    return replaces.length === kept.replaces.length ? kept : {...kept, replaces};
}
