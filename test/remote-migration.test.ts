import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {REMOTE_PROFILES, type RemoteModel, remoteKeys} from "../src/model/profiles";
import {type Inputs, readRemoteRules} from "../src/model/remote-config";
import {
    durationSeconds,
    OLDER_REMOTE_BLUEPRINTS,
    type OlderAutomation,
    type OlderRemoteBlueprint,
    planRemoteMove,
    stillMovingRemote,
    triggeredAutomation,
} from "../src/model/remote-migration";
import {REMOTE_BLUEPRINTS, remoteBlueprintOf} from "../src/server/inventory";
import {type Call, c4Remote, listsOf, type RemoteSetup, remoteAutomation, type StateSpec} from "./c4-remote";

const blueprint = (file: string) => fs.readFileSync(path.join(__dirname, "..", "blueprints", file), "utf8");
const rules = readRemoteRules(blueprint("c4_remote.yaml"));
/** Each older blueprint's defaults, as Studio's copy declares them. */
const defaults = Object.fromEntries(
    OLDER_REMOTE_BLUEPRINTS.map((b) => [
        b,
        Object.fromEntries([...readCatalogue(blueprint(`${b}.yaml`)).inputs.values()].filter((i) => i.default !== undefined).map((i) => [i.key, i.default])),
    ]),
) as Record<OlderRemoteBlueprint, Inputs>;

const REMOTE = "sr260_remote";
const remoteInput = (b: OlderRemoteBlueprint) => (b === "c4_sr260_menu_dispatcher" ? "sr260_device" : "remote");

/** The house's three remote automations, anonymized: as Home Assistant stores them. */
const HOUSE: OlderAutomation[] = (
    JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "remote-automations.json"), "utf8")) as {
        id: string;
        entity_id: string;
        alias: string;
        use_blueprint: {path: string; input: Inputs};
    }[]
).map((a) => ({
    id: a.id,
    entityId: a.entity_id,
    alias: a.alias,
    blueprint: remoteBlueprintOf(a.use_blueprint.path) as OlderRemoteBlueprint,
    enabled: true,
    inputs: a.use_blueprint.input,
}));

/** An older automation of the remote, made up: its alias is its id. */
const older = (id: string, b: OlderRemoteBlueprint, inputs: Inputs = {}, enabled = true): OlderAutomation => ({
    id,
    entityId: `automation.${id}`,
    alias: id,
    blueprint: b,
    enabled,
    inputs: {[remoteInput(b)]: REMOTE, ...inputs},
});

const move = (automations: OlderAutomation[], model: RemoteModel = "C4-SR260") => planRemoteMove({remote: REMOTE, model, automations, rules, defaults});

/** remote.send_command's command as a list, as c4_remote sends it; publishes to the remote left out. */
const norm = (calls: Call[]) =>
    calls
        .filter((c) => c.action !== "mqtt.publish")
        .map((c) => (c.action === "remote.send_command" ? {...c, data: {command: [(c.data as {command: unknown}).command].flat()}} : c));

/** The older automations and the moved c4_remote, in the same made-up house. */
function sideBySide(automations: OlderAutomation[], world: Omit<RemoteSetup, "inputs" | "keys"> & {model: RemoteModel}) {
    const moved = move(automations, world.model);
    const strip = (inputs: Inputs, name: string) => Object.fromEntries(Object.entries(inputs).filter(([k]) => k !== name));
    const olds = automations
        .filter((a) => a.enabled)
        .map((a) => remoteAutomation(`${a.blueprint}.yaml`, {...world, inputs: strip(a.inputs, remoteInput(a.blueprint))}));
    const now = c4Remote({...world, inputs: strip(moved.inputs, "remote")});
    const buttons = remoteKeys(REMOTE_PROFILES[world.model]).map((k) => ({key: k.key, button: k.button ?? k.key}));
    return {
        moved,
        now,
        buttons,
        before: {
            press: (b: string) => olds.flatMap((o) => o.press(b)),
            hold: (b: string) => olds.flatMap((o) => o.hold(b)),
            /** The lists the older automations put up for a press: their items are one |-joined text. */
            lists: (b: string) =>
                olds
                    .flatMap((o) => listsOf(o.runs(o.payload(`${b}_press`))))
                    .flatMap((l) => ("show" in l ? [{...l.show, items: String(l.show.items).split("|")}] : [])),
        },
        lists: (b: string) =>
            listsOf(now.runs(now.payload(`${b}_press`)))
                .flatMap((l) => ("show" in l ? [l.show] : []))
                .map(({tag: _tag, ...show}) => show),
    };
}

const WATCH = [
    {action: "remote.turn_on", target: {entity_id: "remote.tv"}, data: {}},
    {action: "media_player.turn_on", target: {entity_id: "media_player.apple_tv"}, data: {}},
];
const toggle = (domain: string, entity: string) => [{action: `${domain}.toggle`, target: {entity_id: entity}}];

describe("moving a remote from the older remote blueprints", () => {
    describe("the house's SR260 (its three automations, anonymized)", () => {
        // A player that can mute (supported_features has 8), and one that can't, as the Apple TV can't.
        const muting = {"media_player.apple_tv": 8 | 4} as Record<string, StateSpec>;
        const silent = {"media_player.apple_tv": 4} as Record<string, StateSpec>;

        it("needs no command of its own: the Apple TV preset sends what it sent; Watch's action, the Lights menu on List, the screen", () => {
            expect(move(HOUSE).inputs).toEqual({
                remote: REMOTE,
                preset: "apple_tv",
                remote_target: "remote.apple_tv",
                volume_target: "media_player.apple_tv",
                watch_action: WATCH,
                screen_player: "media_player.apple_tv",
                dark_entity: "binary_sensor.dark_inside",
                night_level_entity: "input_number.remote_night_level",
                alert_entities: ["binary_sensor.door_unlocked_at_night"],
                menu_1_key: "list",
                menu_1_title: "Lights",
                menu_1_item_1: "All Lights",
                menu_1_action_1: toggle("light", "light.all_lights"),
                menu_1_item_2: "Lamp One",
                menu_1_action_2: toggle("light", "light.lamp_one"),
                menu_1_item_3: "Lamp Two",
                menu_1_action_3: toggle("light", "light.lamp_two"),
                menu_1_item_4: "Ceiling Light",
                menu_1_action_4: toggle("light", "light.ceiling"),
                menu_1_item_5: "Ceiling Fan",
                menu_1_action_5: toggle("fan", "fan.ceiling"),
            });
        });

        it("replaces all three, leaves nothing behind, and says what works differently", () => {
            const m = move(HOUSE);
            expect(m.replaces).toEqual(["1700000000101", "1700000000102", "1700000000103"]);
            expect(m.left).toEqual([]);
            expect(m.changes).toEqual([
                "Holding a key repeats only the arrows, volume, channel, page, Reverse and Forward. The other keys act once per press, where the SR260 media player repeated them.",
                'Line 1 of the screen shows the remote\'s room: its area in Home Assistant, else "Home".',
            ]);
        });

        it("every key does what it did when pressed, with a player that can mute and one that can't", () => {
            for (const states of [muting, silent]) {
                const s = sideBySide(HOUSE, {model: "C4-SR260", states});
                for (const {key, button} of s.buttons) {
                    if (key === "list") continue; // its menu: the next test
                    expect(norm(s.now.press(button)), button).toEqual(norm(s.before.press(button)));
                }
            }
        });

        it("held, the keys that repeat do it again; the others no longer do", () => {
            const s = sideBySide(HOUSE, {model: "C4-SR260", states: muting});
            const again = s.buttons.filter(({key}) => rules.repeatKeys.includes(key));
            expect(again.map((b) => b.key)).toEqual([
                "page_up",
                "page_down",
                "volume_up",
                "up",
                "channel_up",
                "left",
                "right",
                "volume_down",
                "down",
                "channel_down",
                "rewind",
                "fast_forward",
            ]);
            for (const {button} of again) expect(norm(s.now.hold(button)), button).toEqual(norm(s.before.hold(button)));
            for (const {key, button} of s.buttons.filter(({key}) => !rules.repeatKeys.includes(key))) expect(s.now.hold(button), key).toEqual([]);
            // What the SR260 media player repeated, c4_remote sends once: OK, for one.
            expect(norm(s.before.hold("select"))).toEqual(norm(s.now.press("select")));
        });

        it("List shows the dispatcher's menu, and each pick runs that item's action", () => {
            const s = sideBySide(HOUSE, {model: "C4-SR260"});
            // The dispatcher shows its menu when List's action runs it.
            expect(norm(s.before.press("list"))).toEqual([
                {action: "automation.trigger", target: {entity_id: "automation.remote_lights_menu"}, data: {skip_condition: true}},
            ]);
            const dispatcher = HOUSE[1];
            const shown = remoteAutomation("c4_sr260_menu_dispatcher.yaml", {
                inputs: Object.fromEntries(Object.entries(dispatcher.inputs).filter(([k]) => k !== "sr260_device")),
            })
                .event("c4_sr260_menu_dispatcher_manual_only")
                .flatMap((run) => listsOf([run]))
                .flatMap((l) => ("show" in l ? [{...l.show, items: String(l.show.items).split("|")}] : []));
            expect(s.lists("list")).toEqual(shown);
            expect(shown).toEqual([{title: "Lights", items: ["All Lights", "Lamp One", "Lamp Two", "Ceiling Light", "Ceiling Fan"], selected_index: 0}]);
            for (const [i, label] of shown[0].items.entries())
                expect(norm(s.now.pick(label, {tag: "menu_1", index: i}).flatMap((r) => r.calls))).toEqual(dispatcher.inputs[`action_${i + 1}`]);
        });
    });

    describe("a made-up SR250 with every older blueprint", () => {
        const GUIDE = [{action: "script.turn_on", target: {entity_id: "script.guide"}}];
        const CHANNEL = [{action: "script.turn_on", target: {entity_id: "script.channel_up"}}];
        const SR250: OlderAutomation[] = [
            older("keys", "c4_sr250_media_player", {
                nav_remote: "remote.tv_box",
                transport_player: "media_player.tv_box",
                volume_player: "media_player.receiver",
                room_off_targets: {entity_id: ["media_player.tv_box", "media_player.receiver"]},
                on_guide: GUIDE,
                on_channel_up: CHANNEL,
            }),
            older("menus", "c4_sr250_menu", {
                watch_player: "media_player.tv_box",
                watch_exclude: "Settings",
                list_entities: ["scene.movie", "script.goodnight"],
            }),
            older("colours", "c4_sr250_color_menus", {
                red_entities: ["light.lamp", "light.ceiling"],
                green_entities: ["fan.ceiling"],
                blue_areas: ["den", "kitchen"],
                room_helper: "input_text.remote_room",
                now_player: "media_player.tv_box",
            }),
            older("app", "c4_sr250_now_playing", {source_player: "media_player.tv_box"}),
            older("room", "c4_sr250_room_display", {room_helper: "input_text.remote_room", fallback_room: "House"}),
        ];
        const world = {
            model: "C4-SR250B" as const,
            states: {
                "media_player.tv_box": {
                    state: "playing",
                    attributes: {friendly_name: "TV box", source_list: ["Netflix", "YouTube", "Settings"], app_name: "YouTube"},
                },
                "media_player.receiver": 8 | 4,
                "light.lamp": {state: "on", attributes: {friendly_name: "Den Lamp"}},
                "light.ceiling": {state: "off", attributes: {friendly_name: "Ceiling"}},
                "fan.ceiling": {state: "on", attributes: {friendly_name: "Ceiling fan"}},
                "scene.movie": {state: "unknown", attributes: {friendly_name: "Movie"}},
                "script.goodnight": {state: "off", attributes: {friendly_name: "Goodnight"}},
                "input_text.remote_room": "",
            } as Record<string, StateSpec>,
            areas: {den: "Den", kitchen: "Kitchen"},
            area: "den",
            entityAreas: {"light.lamp": "den"},
        };

        it("takes the Apple TV preset its commands match, the players, and a menu for each menu key", () => {
            expect(move(SR250, "C4-SR250B").inputs).toEqual({
                remote: REMOTE,
                preset: "apple_tv",
                remote_target: "remote.tv_box",
                transport: "media_player",
                transport_player: "media_player.tv_box",
                volume_target: "media_player.receiver",
                // Menu sent its Menu command, "menu", where the preset sends "top_menu"; Ch − did nothing.
                menu_command: "menu",
                channel_down_command: "none",
                guide_action: GUIDE,
                channel_up_action: CHANNEL,
                room_off_action: [{action: "media_player.turn_off", target: {entity_id: ["media_player.tv_box", "media_player.receiver"]}}],
                screen_player: "media_player.tv_box",
                room_helper: "input_text.remote_room",
                fallback_room: "House",
                menu_1_key: "watch",
                menu_1_kind: "sources",
                menu_1_player: "media_player.tv_box",
                menu_1_exclude: "Settings",
                menu_2_key: "list",
                menu_2_kind: "entities",
                menu_2_entities: ["scene.movie", "script.goodnight"],
                menu_3_key: "red",
                menu_3_title: "Lights",
                menu_3_kind: "entities",
                menu_3_entities: ["light.lamp", "light.ceiling"],
                menu_3_follow_room: true,
                menu_4_key: "green",
                menu_4_title: "Environment",
                menu_4_kind: "entities",
                menu_4_entities: ["fan.ceiling"],
                menu_4_follow_room: true,
                menu_5_key: "blue",
                menu_5_title: "Rooms",
                menu_5_kind: "rooms",
                menu_5_areas: ["den", "kitchen"],
            });
            const m = move(SR250, "C4-SR250B");
            expect(m.left).toEqual([]);
            expect(m.replaces).toEqual(["keys", "menus", "colours", "app", "room"]);
            expect(m.changes).toEqual([
                "Mute goes only to a volume player that can mute.",
                "Away from the remote's own room, the Red and Green menus list that room's lights, switches, fans, thermostats, scenes and scripts, where they listed lights and scenes (Red) and fans, thermostats and sensors (Green).",
                'A menu lists an unavailable entity too, marked "- ", where the colour-key menus left it out.',
            ]);
        });

        it("every key does what it did, pressed and held", () => {
            const s = sideBySide(SR250, world);
            const menuKeys = ["watch", "list", "red", "green", "blue"];
            for (const {button} of s.buttons.filter(({key}) => !menuKeys.includes(key))) {
                expect(norm(s.now.press(button)), button).toEqual(norm(s.before.press(button)));
                expect(norm(s.now.hold(button)), `${button} held`).toEqual(norm(s.before.hold(button)));
            }
        });

        it("each menu key shows the list the older menu showed", () => {
            const s = sideBySide(SR250, world);
            for (const key of ["watch", "list", "red", "green", "blue"]) {
                expect(s.lists(key), key).toEqual(s.before.lists(key));
                expect(s.lists(key), key).toHaveLength(1);
            }
            expect(s.lists("blue")).toEqual([{title: "Rooms", items: ["> Den", "Kitchen"], selected_index: 0}]);
        });
    });

    describe("presets", () => {
        it("an SR260 media player left at its defaults is the Roku preset, with nothing to write", () => {
            const m = move([older("keys", "c4_sr260_media_player", {remote_target: "remote.roku", volume_target: "media_player.roku"})]);
            expect(m.inputs).toEqual({remote: REMOTE, preset: "roku", remote_target: "remote.roku", volume_target: "media_player.roku"});
        });

        it("commands no preset has are written; a key the preset has a command for, that did nothing, gets none", () => {
            const m = move([
                older("keys", "c4_sr260_media_player", {
                    remote_target: "remote.tv",
                    up_command: "KEY_UP",
                    down_command: "KEY_DOWN",
                    digit_command_template: "",
                    star_command: "",
                }),
            ]);
            expect(m.inputs).toMatchObject({
                preset: "roku",
                up_command: "KEY_UP",
                down_command: "KEY_DOWN",
                star_command: "none",
                digit_1_command: "none",
                digit_0_command: "none",
            });
        });

        it("keys that did nothing at all are the custom preset's", () => {
            const m = move(
                [
                    older("keys", "c4_sr250_media_player", {
                        nav_remote: "remote.tv",
                        ...Object.fromEntries(["up", "down", "left", "right", "select", "menu", "home", "rewind", "ff"].map((k) => [`${k}_command`, ""])),
                    }),
                ],
                "C4-SR250B",
            );
            expect(m.inputs).toEqual({remote: REMOTE, remote_target: "remote.tv"});
        });
    });

    describe("what doesn't move", () => {
        const WATCHING = [{action: "script.turn_on", target: {entity_id: "script.watch"}}];
        const run = (id: string) => [{action: "automation.trigger", target: {entity_id: `automation.${id}`}}];
        const messy = [
            older("sr260 keys", "c4_sr260_media_player", {
                remote_target: "remote.tv",
                display_text: "Hello",
                on_list: run("dispatcher one"),
                on_i: [...run("dispatcher two"), {action: "light.turn_on", target: {entity_id: "light.lamp"}}],
                on_watch: WATCHING,
            }),
            older("sources", "c4_sr250_menu", {watch_player: "media_player.tv"}),
            older("sr250 keys", "c4_sr250_media_player", {nav_remote: "remote.other"}),
            older("dispatcher one", "c4_sr260_menu_dispatcher", {
                menu_title: "Scenes",
                item_1: "Movie",
                action_1: run("movie"),
                initial_index: 2,
                selection_timeout: "00:02:00",
                show_trigger: [{trigger: "state", entity_id: "input_boolean.menu", to: "on"}],
            }),
            older("dispatcher two", "c4_sr260_menu_dispatcher", {menu_title: "Two", item_1: "One"}),
            older("dispatcher three", "c4_sr260_menu_dispatcher", {menu_title: "Three", item_1: "One"}),
            older("colours", "c4_sr250_color_menus", {
                red_entities: ["light.lamp"],
                short_names: "light.lamp=Lamp",
                blue_exclude: ["light.x"],
                selection_timeout: "00:00:30",
            }),
            older("screen", "c4_sr260_screen", {player: "media_player.b"}),
            older("app", "c4_sr250_now_playing", {source_player: "media_player.a"}),
            older("room", "c4_sr250_room_display", {room_override: "Den"}, false),
        ];

        it("lists each thing, by the automation it was in", () => {
            expect(move(messy).left).toEqual([
                {automation: "room", what: "It is turned off, so it isn't moved."},
                {automation: "sr250 keys", what: "The remote's keys move from \"sr260 keys\"; this one's don't."},
                {automation: "sr260 keys", what: "Its LCD text (\"Hello\") doesn't move: c4_remote's screen shows the room and the player's app."},
                {automation: "dispatcher one", what: "Its menu opened on item 3; on c4_remote it opens on the first."},
                {automation: "dispatcher one", what: "Its own trigger doesn't move: List shows the menu now."},
                {automation: "dispatcher two", what: "It stays on: I's action runs it among other steps, and that action moves as it is."},
                {automation: "dispatcher three", what: "No key shows its menu (c4_remote shows a menu from a key), so it isn't moved."},
                {automation: "colours", what: "Its \"Never show\" entities don't move: a menu that follows the room lists all of that room's."},
                {automation: "colours", what: "Its short names don't move: the menus show each entity's name, without its room."},
                {automation: "app", what: 'The screen\'s player here ("media_player.a") doesn\'t move: "screen" has "media_player.b".'},
            ]);
        });

        it("turns off what moved, and leaves on what didn't: a dispatcher still run, one no key shows", () => {
            expect(move(messy).replaces).toEqual(["sr260 keys", "sources", "sr250 keys", "dispatcher one", "colours", "screen", "app"]);
        });

        it("takes the longest menu timeout, and says so", () => {
            const m = move(messy);
            expect(m.inputs.menu_timeout).toBe(120);
            expect(m.changes).toContain("Every menu closes after 120 s, the longest of the menus' timeouts.");
            expect(m.inputs).toMatchObject({
                menu_1_key: "list",
                menu_1_title: "Scenes",
                menu_2_key: "watch",
                menu_3_key: "red",
                i_action: messy[0].inputs.on_i,
            });
            // Watch ran an action and showed the sources: it still does both, the action first
            expect(m.inputs).toMatchObject({watch_action: WATCHING, menu_2_action_first: true});
            expect(m.inputs.menu_1_action_first).toBeUndefined();
        });

        it("says so when c4_remote can't take a menu's timeout", () => {
            const moved = (selection_timeout: unknown) => {
                const m = move([older("colours", "c4_sr250_color_menus", {red_entities: ["light.a"], selection_timeout})], "C4-SR250B");
                return [m.inputs.menu_timeout, m.changes.filter((c) => c.includes("menu closes"))];
            };
            expect(moved({minutes: 15})).toEqual([600, ["Every menu closes after 600 s, the most c4_remote takes, not 900 s."]]);
            expect(moved({seconds: 5})).toEqual([10, ["Every menu closes after 10 s, the least c4_remote takes, not 5 s."]]);
            expect(moved({seconds: 45})).toEqual([45, []]);
        });

        it("keeps six menus, the first a key has", () => {
            const m = move(
                [
                    older("menus", "c4_sr250_menu", {watch_player: "media_player.a", listen_player: "media_player.b", list_entities: ["scene.a"]}),
                    older("colours", "c4_sr250_color_menus", {
                        red_entities: ["light.a"],
                        green_entities: ["fan.a"],
                        yellow_entities: ["scene.b"],
                        blue_areas: ["den"],
                    }),
                ],
                "C4-SR250B",
            );
            expect(m.left).toEqual([{automation: "colours", what: "Its Blue menu doesn't move: c4_remote has 6 menus."}]);
            expect([1, 2, 3, 4, 5, 6].map((n) => m.inputs[`menu_${n}_key`])).toEqual(["watch", "listen", "list", "red", "green", "yellow"]);
        });
    });

    it("reads a duration as Home Assistant writes one, and a key action that runs one automation", () => {
        expect([durationSeconds("00:01:00"), durationSeconds({hours: 0, minutes: 2, seconds: 5}), durationSeconds(30), durationSeconds("soon")]).toEqual([
            60,
            125,
            30,
            undefined,
        ]);
        expect(triggeredAutomation([{service: "automation.trigger", data: {entity_id: "automation.menu"}}])).toBe("automation.menu");
        expect(triggeredAutomation([{action: "automation.trigger", target: {entity_id: ["automation.a", "automation.b"]}}])).toBeUndefined();
        expect(triggeredAutomation([{action: "script.turn_on", target: {entity_id: "script.a"}}])).toBeUndefined();
    });

    it("knows the eight older blueprints the inventory finds", () => {
        expect(REMOTE_BLUEPRINTS.filter((b) => b !== "c4_remote")).toEqual([...OLDER_REMOTE_BLUEPRINTS]);
        for (const b of OLDER_REMOTE_BLUEPRINTS) expect(fs.existsSync(path.join(__dirname, "..", "blueprints", `${b}.yaml`)), b).toBe(true);
    });
});

describe("a remote's move under way, read again", () => {
    const ref = (id: string) => ({id, entityId: `automation.${id}`, alias: id, enabled: true});
    const move = {config: {}, left: [], changes: [], replaces: [ref("menu"), ref("player")]};

    it("holds while the automations it replaces are still the remote's older ones", () => {
        expect(stillMovingRemote(move, {automation: null, older: [ref("menu"), ref("player"), ref("screen")]})).toBe(move);
    });
    it("leaves out an older automation that is gone, or has no entity to turn off", () => {
        expect(stillMovingRemote(move, {automation: null, older: [ref("player")]})?.replaces).toEqual([ref("player")]);
        expect(stillMovingRemote(move, {automation: null, older: [ref("player"), {...ref("menu"), entityId: null}]})?.replaces).toEqual([ref("player")]);
    });
    it("ends when none of them is left, or the remote has a c4_remote automation now", () => {
        expect(stillMovingRemote(move, {automation: null, older: [ref("screen")]})).toBeNull();
        expect(stillMovingRemote(move, {automation: ref("c4"), older: [ref("menu"), ref("player")]})).toBeNull();
    });
});
