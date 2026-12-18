// Studio's model of the remotes (src/model/profiles.ts, remote-config.ts): the profiles held to control4-z2m's contract,
// the mapping held to the committed c4_remote blueprint, and what a key does held to the blueprint itself, run as Home
// Assistant would (test/c4-remote.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";
import {REMOTE_PROFILES, type RemoteModel, remoteKeys, remoteProfileOf} from "../src/model/profiles";
import {
    type Inputs,
    type KeyEffect,
    keyBehaviour,
    menuHasContent,
    readRemoteConfig,
    readRemoteRules,
    remoteCatalogueGaps,
    writeRemoteConfig,
} from "../src/model/remote-config";
import {c4Remote, listsOf, type StateSpec} from "./c4-remote";
import {actionsOf} from "./contract";

const YAML = fs.readFileSync(path.resolve(__dirname, "..", "blueprints", "c4_remote.yaml"), "utf8");
const rules = readRemoteRules(YAML);
const MODELS: RemoteModel[] = ["C4-SR250B", "C4-SR260"];
const REMOTE = "0123456789abcdef0123456789abcdef";

/** What `next` changes from `before`: each key whose value differs, or that one has and the other hasn't. */
function changedKeys(before: Inputs, next: Inputs): string[] {
    const keys = new Set([...Object.keys(before), ...Object.keys(next)]);
    return [...keys].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(next[k])).sort();
}

/** Made-up c4_remote automations, as Home Assistant stores them: only the inputs someone set. */
const AUTOMATIONS: Inputs[] = [
    {remote: REMOTE},
    {
        remote: REMOTE,
        preset: "apple_tv",
        remote_target: "remote.den_player",
        volume_target: "media_player.den_player",
        watch_action: [
            {action: "remote.turn_on", target: {entity_id: "remote.den_tv"}, data: {}},
            {action: "media_player.turn_on", target: {entity_id: "media_player.den_player"}, data: {}},
        ],
        list_action: [{action: "automation.trigger", target: {entity_id: "automation.den_menu"}, data: {skip_condition: true}}],
        info_command: "none",
        screen_player: "media_player.den_player",
        dark_entity: "binary_sensor.dark_inside",
        night_level: 30,
        playing_color: [0, 128, 255],
    },
    {
        remote: REMOTE,
        transport: "media_player",
        transport_player: "media_player.kitchen_speaker",
        volume_target: "media_player.kitchen_speaker",
        up_command: "KEY_UP",
        // Written by hand as a number: it reads as text and goes back as it was.
        digit_1_command: 1,
        room_name: "Kitchen",
        show_app: false,
        alert_entities: ["lock.back_door", "binary_sensor.leak"],
        // An input an older or newer blueprint has: kept.
        old_input: "kept",
    },
    {
        remote: REMOTE,
        menu_timeout: 30,
        menu_1_key: "list",
        menu_1_title: "Scenes",
        menu_1_item_1: "Movie",
        menu_1_action_1: [{action: "scene.turn_on", target: {entity_id: "scene.movie"}}],
        menu_1_item_3: "Dinner",
        menu_2_key: "red",
        menu_2_kind: "entities",
        menu_2_entities: ["light.den_lamp", "switch.den_plug"],
        menu_2_follow_room: true,
        menu_3_key: "blue",
        menu_3_kind: "rooms",
        menu_3_areas: ["den", "kitchen"],
        menu_4_key: "watch",
        menu_4_kind: "sources",
        menu_4_player: "media_player.den_tv",
        menu_4_exclude: "HDMI 1|HDMI 2",
    },
];

describe("the remote profiles", () => {
    it.each(MODELS)("%s has every key control4-z2m's contract gives it, once, by the remote's own names", (model) => {
        const profile = REMOTE_PROFILES[model];
        const buttons = actionsOf(model)
            .filter((a) => a.endsWith("_press"))
            .map((a) => a.slice(0, -"_press".length));
        const keys = remoteKeys(profile);
        expect(keys.map((k) => k.button ?? k.key).sort()).toEqual(buttons.sort());
        expect(new Set(keys.map((k) => k.key)).size).toBe(keys.length);
        // A key named its own way on the remote is the key c4_remote renames it to.
        for (const k of keys) if (k.button) expect(rules.renamed[k.button], k.button).toBe(k.key);
        expect(keys).toHaveLength(model === "C4-SR260" ? 50 : 47);
    });

    it("lays each remote out in rows, the SR260 with I, II and III under its first row, and only it has a text colour", () => {
        const sr260 = REMOTE_PROFILES["C4-SR260"].rows.map((row) => row.map((k) => k.key));
        expect(sr260[0]).toEqual(["room_off", "watch", "control4", "listen", "list"]);
        expect(sr260[1]).toEqual(["i", "ii", "iii"]);
        expect(sr260.slice(3, 6)).toEqual([
            ["volume_up", "up", "channel_up"],
            ["left", "select", "right"],
            ["volume_down", "down", "channel_down"],
        ]);
        expect(sr260.at(-1)).toEqual(["star", "digit_0", "hash"]);
        expect(REMOTE_PROFILES["C4-SR250B"].rows.flat().some((k) => ["i", "ii", "iii"].includes(k.key))).toBe(false);
        expect([REMOTE_PROFILES["C4-SR250B"].textColour, REMOTE_PROFILES["C4-SR260"].textColour]).toEqual([false, true]);
    });

    it("are found by the model_id Home Assistant shows, and only for the remotes", () => {
        expect(remoteProfileOf("C4-SR260")?.name).toBe("SR260 remote");
        expect(remoteProfileOf("C4-SR250B")?.kind).toBe("remote");
        expect([remoteProfileOf("C4-SR250"), remoteProfileOf("C4-KP3-Z"), remoteProfileOf(null)]).toEqual([undefined, undefined, undefined]);
    });
});

describe("c4_remote's rules, read from its blueprint", () => {
    it("has each preset's commands, the keys that repeat, the transport keys and the renamed keys", () => {
        expect(rules.presets.apple_tv).toMatchObject({select: "select", cancel: "menu", control4: "home"});
        expect(rules.presets.roku).toMatchObject({pause: "Play", digit_7: "Lit_7"});
        expect(rules.presets.android_tv.digit_7).toBe("7");
        expect([...rules.repeatKeys].sort()).toEqual(
            ["up", "down", "left", "right", "volume_up", "volume_down", "channel_up", "channel_down", "page_up", "page_down", "rewind", "fast_forward"].sort(),
        );
        expect(rules.transportKeys).toEqual({
            play: "media_play",
            pause: "media_pause",
            stop: "media_stop",
            skip_back: "media_previous_track",
            skip_forward: "media_next_track",
        });
        expect(rules.renamed).toEqual({reverse: "rewind", forward: "fast_forward", volume_mute: "mute"});
    });

    it("has no input the editor can neither show nor keep: a new blueprint input fails here first", () => {
        expect(remoteCatalogueGaps(rules)).toEqual([]);
    });

    it("names a key input for a key no remote has, a missing one, a setting it cannot draw, and a table naming an unknown key", () => {
        const yaml = YAML.replace(/ {8}star_action:\n/, "        star_renamed_action:\n")
            .replace(
                "        room_name:\n",
                "        sparkle_command:\n          selector:\n            text: {}\n        sparkle_action:\n          selector:\n            action: {}\n        room_area:\n          selector:\n            area: {}\n        room_name:\n",
            )
            .replace("  repeat_keys: ['up',", "  repeat_keys: ['jog', 'up',");
        expect(remoteCatalogueGaps(readRemoteRules(yaml))).toEqual([
            // star has no action input now, so the preset that gives it a command names a key without inputs.
            "presets.roku: names 'star', which has no inputs",
            "repeat_keys: names 'jog', which has no inputs",
            "room_area: a area selector the editor cannot draw",
            "sparkle_action: a key neither remote has",
            "sparkle_command: a key neither remote has",
            "star_action: missing from the blueprint",
            "star_renamed_action: a action selector the editor cannot draw",
        ]);
    });

    it("refuses a blueprint without its tables", () => {
        expect(() => readRemoteRules(YAML.replace("  repeat_keys:", "  repeat_keys_gone:"))).toThrow(/repeat_keys/);
        expect(() => readRemoteRules(YAML.replace("  transport_keys:", "  transport_keys_gone:"))).toThrow(/transport_keys/);
    });
});

describe("reading and writing a c4_remote automation's inputs", () => {
    it("reads each key's command and action, and every other input as a setting, with the blueprint's defaults", () => {
        const config = readRemoteConfig(AUTOMATIONS[1], rules);
        expect(config.remote).toBe(REMOTE);
        expect(Object.keys(config.keys)).toHaveLength(50);
        expect(config.keys.select).toEqual({command: "", action: {kind: "none"}});
        expect(config.keys.info.command).toBe("none");
        expect(config.keys.watch.action).toEqual({kind: "yaml", value: AUTOMATIONS[1].watch_action});
        expect(config.settings).toMatchObject({preset: "apple_tv", transport: "remote", transport_player: [], show_app: true, night_level: 30, max_length: 19});
        expect(config.settings).not.toHaveProperty("remote");
        expect(config.settings).not.toHaveProperty("select_command");
        expect(readRemoteConfig(AUTOMATIONS[2], rules).keys.digit_1.command).toBe("1");
    });

    it("writes back every automation unchanged when nothing was edited, key order included", () => {
        for (const inputs of AUTOMATIONS) {
            const written = writeRemoteConfig(readRemoteConfig(inputs, rules), inputs, rules);
            expect(written).toEqual(inputs);
            expect(Object.keys(written)).toEqual(Object.keys(inputs));
        }
    });

    it("writes only what was edited; a value put back to what the automation had stays as it was", () => {
        const base = AUTOMATIONS[1];
        const config = readRemoteConfig(base, rules);
        config.keys.select.command = "OK";
        config.keys.guide.action = {kind: "yaml", value: [{action: "script.turn_on", target: {entity_id: "script.guide"}}]};
        config.keys.watch.action = {kind: "none"};
        config.settings.night_level = 40;
        let next = writeRemoteConfig(config, base, rules);
        expect(changedKeys(base, next)).toEqual(["guide_action", "night_level", "select_command", "watch_action"]);
        expect(next).toMatchObject({select_command: "OK", watch_action: [], night_level: 40});
        // Back to blank, a command the automation never had stays out; back to its own value, a setting stays in.
        config.keys.select.command = "";
        config.settings.night_level = 30;
        next = writeRemoteConfig(config, base, rules);
        expect(changedKeys(base, next)).toEqual(["guide_action", "watch_action"]);
    });

    it("reads the menus, each item with its label and action, and writes back only a menu input that was edited", () => {
        const base = AUTOMATIONS[3];
        const config = readRemoteConfig(base, rules);
        expect(config.menus).toHaveLength(6);
        expect(config.menus[0]).toMatchObject({key: "list", title: "Scenes", kind: "custom"});
        expect(config.menus[0].items.map((i) => i.label)).toEqual(["Movie", "", "Dinner", "", "", "", "", ""]);
        expect(config.menus[0].items[0].action.kind).toBe("yaml");
        expect(config.menus[1]).toMatchObject({kind: "entities", entities: ["light.den_lamp", "switch.den_plug"], followRoom: true});
        expect(config.menus[2]).toMatchObject({kind: "rooms", areas: ["den", "kitchen"]});
        expect(config.menus[3]).toMatchObject({kind: "sources", player: "media_player.den_tv", exclude: "HDMI 1|HDMI 2"});
        expect(config.menus[5]).toMatchObject({key: "none", kind: "custom", player: [], entities: [], areas: []});
        expect(config.settings).toMatchObject({menu_timeout: 30});
        expect(Object.keys(config.settings).some((k) => k.startsWith("menu_") && k !== "menu_timeout")).toBe(false);
        config.menus[0].items[1] = {label: "Bright", action: {kind: "yaml", value: [{action: "scene.turn_on", target: {entity_id: "scene.bright"}}]}};
        config.menus[1].followRoom = false;
        expect(changedKeys(base, writeRemoteConfig(config, base, rules))).toEqual(["menu_1_action_2", "menu_1_item_2", "menu_2_follow_room"]);
    });

    it("puts a newly set input in the blueprint's order, after the ones the automation has", () => {
        const base = {remote: REMOTE};
        const config = readRemoteConfig(base, rules);
        config.settings.screen_player = "media_player.tv";
        config.keys.up.command = "UP";
        config.settings.preset = "roku";
        expect(Object.keys(writeRemoteConfig(config, base, rules))).toEqual(["remote", "preset", "up_command", "screen_player"]);
    });
});

describe("what a key does, as c4_remote does it", () => {
    const TV = "media_player.tv";
    const PLAYER = "media_player.player";
    const NAV = "remote.player";
    const watch = [{action: "script.turn_on", target: {entity_id: "script.watch"}}];
    const canMute: StateSpec = {state: "on", attributes: {supported_features: 8 | 4, is_volume_muted: false}};
    const SETUPS: Record<string, {inputs: Inputs; states?: Record<string, StateSpec>}> = {
        "Apple TV, a volume player that can mute": {
            inputs: {preset: "apple_tv", remote_target: NAV, volume_target: TV},
            states: {[TV]: canMute},
        },
        "Roku, no volume player": {inputs: {preset: "roku", remote_target: NAV}},
        "Android TV, transport on the media player": {
            inputs: {preset: "android_tv", remote_target: NAV, transport: "media_player", transport_player: PLAYER, volume_target: TV},
            states: {[TV]: canMute},
        },
        "own commands, none and actions": {
            inputs: {
                preset: "apple_tv",
                remote_target: NAV,
                volume_target: TV,
                select_command: "OK",
                up_command: "none",
                volume_up_command: "VOL_UP",
                mute_command: "none",
                star_command: "007",
                watch_action: watch,
                down_action: watch,
                play_action: watch,
            },
            states: {[TV]: canMute},
        },
        "a volume player that can't mute, no remote entity": {inputs: {preset: "apple_tv", volume_target: TV}, states: {[TV]: 4 | 1024}},
        "menus: items, sources, entities, an empty one, two on one key": {
            inputs: {
                preset: "apple_tv",
                remote_target: NAV,
                list_command: "LIST",
                guide_action: watch,
                menu_1_key: "list",
                menu_1_item_2: "Movie",
                menu_1_action_2: watch,
                watch_action: watch,
                menu_2_key: "watch",
                menu_2_action_first: true,
                menu_2_kind: "sources",
                menu_2_player: TV,
                menu_3_key: "guide",
                menu_3_kind: "rooms",
                menu_4_key: "red",
                menu_4_kind: "entities",
                menu_4_entities: ["light.a"],
                menu_5_key: "i",
                menu_5_kind: "entities",
                menu_5_follow_room: true,
                menu_6_key: "list",
                menu_6_item_1: "Second",
            },
            states: {[TV]: {state: "on", attributes: {source_list: ["Netflix"]}}, "light.a": "on"},
        },
    };

    /** The calls a key's effect makes, as c4_remote makes them (a menu's are its list, apart). */
    function callsOf(effect: KeyEffect, inputs: Inputs, key: string): unknown[] {
        if (effect.kind === "nothing" || effect.kind === "menu") return [];
        if (effect.kind === "action") return inputs[`${key}_action`] as unknown[];
        if (effect.kind === "command") return [{action: "remote.send_command", target: {entity_id: effect.entity}, data: {command: [effect.command]}}];
        return [
            {
                action: `media_player.${effect.action}`,
                target: {entity_id: effect.entity},
                ...(effect.action === "volume_mute" ? {data: {is_volume_muted: true}} : {}),
            },
        ];
    }

    const cases = Object.keys(SETUPS).flatMap((setup) => MODELS.map((model) => [setup, model] as const));

    it.each(cases)("%s, %s: every key, pressed and held", (setup, model) => {
        const {inputs, states = {}} = SETUPS[setup];
        const remote = c4Remote({model, inputs, states});
        const config = readRemoteConfig({remote: REMOTE, ...inputs}, rules);
        const haStates = Object.fromEntries(
            Object.entries(states).map(([e, s]) => [
                e,
                typeof s === "number" ? {state: "on", attributes: {supported_features: s}} : typeof s === "string" ? {state: s} : s,
            ]),
        ) as Record<string, {state: string; attributes?: Record<string, unknown>}>;
        for (const k of remoteKeys(REMOTE_PROFILES[model])) {
            const {effect, repeats} = keyBehaviour(config, rules, k.key, haStates);
            const button = k.button ?? k.key;
            if (effect.kind === "menu") {
                // a key with a menu shows that menu (and runs its action first only when the menu says so), once per press
                const runs = remote.runs(remote.payload(`${button}_press`));
                const lists = listsOf(runs).flatMap((l) => ("show" in l ? [l.show.tag] : []));
                expect(lists, `${k.key} pressed: ${JSON.stringify(effect)}`).toEqual([`menu_${effect.menu}`]);
                expect(runs.flatMap((r) => r.calls).filter((c) => c.action !== "mqtt.publish" && c.action !== "media_player.turn_on")).toEqual(
                    effect.action ? inputs[`${k.key}_action`] : [],
                );
                expect(remote.hold(button), `${k.key} held`).toEqual([]);
                continue;
            }
            const want = callsOf(effect, inputs, k.key);
            expect(remote.press(button), `${k.key} pressed: ${JSON.stringify(effect)}`).toEqual(want);
            expect(remote.hold(button), `${k.key} held`).toEqual(repeats ? want : []);
        }
    });

    it("says which keys show a menu: the first on a key that has anything to list", () => {
        const config = readRemoteConfig({remote: REMOTE, ...SETUPS["menus: items, sources, entities, an empty one, two on one key"].inputs}, rules);
        const effect = (key: string) => keyBehaviour(config, rules, key).effect;
        expect([effect("list"), effect("watch"), effect("red")]).toEqual([
            {kind: "menu", menu: 1, action: false},
            {kind: "menu", menu: 2, action: true},
            {kind: "menu", menu: 4, action: false},
        ]);
        // a rooms menu with no rooms lists nothing: the key keeps its action
        expect(effect("guide")).toEqual({kind: "action"});
        expect(menuHasContent(config.menus[2])).toBe(false);
        // an Entities menu needs entities of its own: following the room only swaps them
        expect(effect("i")).toEqual({kind: "nothing"});
        expect(menuHasContent(config.menus[4])).toBe(false);
    });

    it("says where a command comes from", () => {
        const config = readRemoteConfig({remote: REMOTE, ...SETUPS["own commands, none and actions"].inputs}, rules);
        expect(keyBehaviour(config, rules, "select").effect).toEqual({kind: "command", command: "OK", entity: NAV, from: "own"});
        expect(keyBehaviour(config, rules, "left").effect).toEqual({kind: "command", command: "left", entity: NAV, from: "preset"});
        expect(keyBehaviour(config, rules, "up").effect).toEqual({kind: "nothing"});
        expect(keyBehaviour(config, rules, "down")).toEqual({effect: {kind: "action"}, repeats: false});
        expect(keyBehaviour(config, rules, "right").repeats).toBe(true);
        // Without states, Mute is taken to reach a player that can mute.
        const tv = readRemoteConfig({remote: REMOTE, volume_target: TV}, rules);
        expect(keyBehaviour(tv, rules, "mute").effect).toEqual({kind: "player", action: "volume_mute", entity: TV});
    });
});
