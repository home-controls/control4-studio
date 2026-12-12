import {describe, expect, it} from "vitest";

import {anyAction, c4Remote, EVENTS_ENTITY, listsOf, type RemoteRun, type RemoteSetup, type StateSpec, screenOf} from "./c4-remote";
import {remoteRun} from "./contract";

const NAV = "remote.tv";
const TV = "media_player.tv";
const LAMP = "light.den_lamp";
const PLUG = "switch.plug";
const MOVIE = "scene.movie";
const TEMP = "sensor.den_temperature";
const FAN = "fan.ceiling";
const HVAC = "climate.hall";
const GONE = "light.gone";
const HELPER = "input_text.remote_room";
const A1 = [{action: "script.turn_on", target: {entity_id: "script.one"}}];
const A3 = [{action: "script.turn_on", target: {entity_id: "script.three"}}];

/** The house the menus read: a TV with its sources, a dimmable lamp, a fan, a thermostat, a sensor, rooms. */
const STATES: Record<string, StateSpec> = {
    [TV]: {state: "playing", attributes: {friendly_name: "TV", source_list: ["Netflix", "YouTube", "Plex"], app_name: "YouTube"}},
    [LAMP]: {state: "on", attributes: {friendly_name: "Den Lamp", brightness: 128, supported_color_modes: ["brightness"]}},
    [PLUG]: {state: "off", attributes: {friendly_name: "Plug"}},
    [MOVIE]: {state: "unknown", attributes: {friendly_name: "Movie"}},
    [TEMP]: {state: "21.4", attributes: {friendly_name: "Temperature", unit_of_measurement: "°C"}},
    [FAN]: {state: "on", attributes: {friendly_name: "Ceiling fan", percentage: 33, percentage_step: 100 / 3}},
    [HVAC]: {state: "heat", attributes: {friendly_name: "Hall", hvac_modes: ["off", "heat", "cool"], temperature: 21, current_temperature: 20}},
    [GONE]: {state: "unavailable", attributes: {friendly_name: "Gone"}},
    "light.kitchen_light": {state: "on", attributes: {friendly_name: "Kitchen Light"}},
    "switch.kitchen_plug": {state: "off", attributes: {friendly_name: "Kitchen Plug"}},
    "sensor.kitchen_humidity": {state: "40", attributes: {friendly_name: "Kitchen Humidity"}},
};
const ROOMS = {
    areas: {den: "Den", kitchen: "Kitchen"},
    area: "den",
    entityAreas: {[LAMP]: "den", [TEMP]: "den", "light.kitchen_light": "kitchen", "switch.kitchen_plug": "kitchen", "sensor.kitchen_humidity": "kitchen"},
};

/** A remote with menu 1 on List (and whatever else), in that house. */
const remote = (menu: Record<string, unknown>, more: RemoteSetup = {}) =>
    c4Remote({
        ...ROOMS,
        ...more,
        inputs: {preset: "apple_tv", remote_target: NAV, list_command: "LIST", menu_1_key: "list", ...menu, ...more.inputs},
        states: {...STATES, ...more.states},
    });
/** What runs did besides talking to the remote: the actions they called. */
const acted = (runs: RemoteRun[]) => runs.flatMap((r) => r.calls).filter((c) => c.action !== "mqtt.publish");
const shown = (runs: RemoteRun[]) => listsOf(runs).flatMap((l) => ("show" in l ? [l.show] : []));

describe("c4_remote's menus", () => {
    describe("a key with a menu", () => {
        const custom = {menu_1_item_1: "Movie", menu_1_action_1: A1, menu_1_item_3: "Dinner", menu_1_action_3: A3};

        it("shows it, with its tag, instead of sending its command; then closes it when nothing happened", () => {
            const runs = remote(custom).runs(remote(custom).payload("list_press"));
            expect(listsOf(runs)).toEqual([{show: {title: "List", items: ["Movie", "Dinner"], selected_index: 0, tag: "menu_1"}}, {close: true}]);
            expect(acted(runs)).toEqual([]);
            expect(runs[0].delays).toEqual([60]);
        });

        it("keeps a list someone used: no close after a pick, or after a key press (which may show the menu again)", () => {
            const r = remote({...custom, menu_timeout: 30});
            for (const event_type of ["remote_menu_select", "remote_button_short_press"]) {
                const since = {[EVENTS_ENTITY]: {state: "2026-11-29T12:00:09.000+00:00", attributes: {event_type}}};
                const runs = r.runs(r.payload("list_press"), {duringDelay: since});
                expect(listsOf(runs)).toEqual([{show: {title: "List", items: ["Movie", "Dinner"], selected_index: 0, tag: "menu_1"}}]);
                expect(runs[0].delays).toEqual([30]);
            }
        });

        it("shows its own title, else the key's name", () => {
            expect(shown(remote({...custom, menu_1_title: "Scenes"}).runs(remote(custom).payload("list_press")))[0].title).toBe("Scenes");
            const iii = remote({...custom, menu_1_key: "iii"});
            expect(shown(iii.runs(iii.payload("iii_press")))[0].title).toBe("III");
        });

        it("shows it once per press: a held key does nothing more", () => {
            const r = remote(custom);
            expect(r.runs(r.payload("list_hold")).every((run) => !run.passes)).toBe(true);
        });

        it("runs its command when the menu has nothing to list, and a key without a menu is untouched", () => {
            const r = remote({menu_1_kind: "custom"});
            expect(r.press("list")).toEqual([{action: "remote.send_command", target: {entity_id: NAV}, data: {command: ["LIST"]}}]);
            expect(remote(custom).press("select")).toEqual([{action: "remote.send_command", target: {entity_id: NAV}, data: {command: ["select"]}}]);
        });

        it("runs the key's action as well, before the menu shows, when the menu says so; once per press", () => {
            const both = {...custom, list_action: A3, menu_1_action_first: true};
            const r = remote(both);
            const runs = r.runs(r.payload("list_press"));
            expect(acted(runs)).toEqual(A3);
            expect(shown(runs)).toEqual([{title: "List", items: ["Movie", "Dinner"], selected_index: 0, tag: "menu_1"}]);
            const calls = runs[0].calls.map((c) => c.action);
            expect(calls.indexOf("script.turn_on")).toBeLessThan(calls.indexOf("mqtt.publish"));
            expect(r.runs(r.payload("list_hold")).every((run) => !run.passes)).toBe(true);
        });

        it("without that, the key's action runs only while the menu has nothing to list", () => {
            const r = remote({...custom, list_action: A3});
            expect(acted(r.runs(r.payload("list_press")))).toEqual([]);
            expect(remote({menu_1_kind: "custom", list_action: A3}).press("list")).toEqual(A3);
            expect(remote({menu_1_kind: "custom", list_action: A3, menu_1_action_first: true}).press("list")).toEqual(A3);
        });

        it("on a remote with two menus on one key, shows the first that has anything to list", () => {
            const r = remote({menu_1_kind: "custom", menu_2_key: "list", menu_2_item_1: "Second", menu_2_action_1: A1});
            expect(shown(r.runs(r.payload("list_press")))[0]).toMatchObject({items: ["Second"], tag: "menu_2"});
        });
    });

    describe("custom items", () => {
        const r = () => remote({menu_1_item_1: "Movie", menu_1_action_1: A1, menu_1_item_3: "Dinner", menu_1_action_3: A3});

        it("a pick runs the item's action, found by the list's tag and the item's place in it", () => {
            expect(acted(r().pick("Movie", {tag: "menu_1", index: 0}))).toEqual(A1);
            // The second line is item 3: item 2 is empty, so it isn't listed.
            expect(acted(r().pick("Dinner", {tag: "menu_1", index: 1}))).toEqual(A3);
        });

        it("a pick from a list that isn't this menu's does nothing", () => {
            expect(acted(r().pick("Movie", {tag: "", index: 0}))).toEqual([]);
            expect(acted(r().pick("Movie", {tag: "menu_2", index: 0}))).toEqual([]);
            expect(acted(r().pick("Movie", {tag: "menu_1", index: 5}))).toEqual([]);
        });

        it("after a pick, line 2 goes back to the app, as for any pick", () => {
            const runs = remote({menu_1_item_1: "Movie", menu_1_action_1: A1}, {inputs: {screen_player: TV}}).pick("Movie", {tag: "menu_1", index: 0});
            expect(runs[0].delays).toEqual([5]);
            expect(screenOf(runs).active_source).toBe("YouTube");
        });
    });

    describe("sources", () => {
        const menu = {menu_1_kind: "sources", menu_1_player: TV, menu_1_exclude: "Plex"};

        it("lists the player's sources but those left out, its cursor on the one playing; a pick selects it", () => {
            const r = remote(menu);
            expect(shown(r.runs(r.payload("list_press")))[0]).toEqual({title: "List", items: ["Netflix", "YouTube"], selected_index: 1, tag: "menu_1"});
            expect(acted(r.pick("Netflix", {tag: "menu_1", index: 0}))).toEqual([
                {action: "media_player.select_source", target: {entity_id: TV}, data: {source: "Netflix"}},
            ]);
        });

        it("is read again at the pick: a line past the end (the player lost a source since) selects nothing", () => {
            expect(acted(remote(menu).pick("YouTube", {tag: "menu_1", index: 2}))).toEqual([]);
        });

        it("wakes a player that reports no sources, and shows nothing while it has none", () => {
            const r = remote(menu, {states: {[TV]: {state: "standby", attributes: {friendly_name: "TV"}}}});
            const runs = r.runs(r.payload("list_press"));
            expect(acted(runs)).toEqual([{action: "media_player.turn_on", target: {entity_id: TV}}]);
            expect(listsOf(runs)).toEqual([]);
            expect(runs[0].stopped).toBe("Nothing to list");
        });
    });

    describe("entities", () => {
        const menu = {menu_1_kind: "entities", menu_1_entities: [LAMP, PLUG, MOVIE, TEMP, HVAC, GONE]};

        it("lists each with its state, its room left off its name, an unavailable one marked so the places don't shift", () => {
            const r = remote(menu);
            expect(shown(r.runs(r.payload("list_press")))[0].items).toEqual(["On  Lamp", "Off Plug", "Movie", "21°C Temperature", "Heat 20° Hall", "- Gone"]);
        });

        it("a pick toggles a switch or a light that doesn't dim, runs a scene or script, and leaves a sensor alone", () => {
            const r = remote(menu);
            expect(acted(r.pick("Off Plug", {tag: "menu_1", index: 1}))).toEqual([{action: "homeassistant.toggle", target: {entity_id: PLUG}}]);
            expect(acted(r.pick("Movie", {tag: "menu_1", index: 2}))).toEqual([{action: "homeassistant.turn_on", target: {entity_id: MOVIE}}]);
            expect(acted(r.pick("21°C Temperature", {tag: "menu_1", index: 3}))).toEqual([]);
        });

        it("a pick on a dimmable light shows its levels, the current one marked, and leaves line 2 to that list", () => {
            const r = remote(menu, {inputs: {screen_player: TV}});
            const runs = r.pick("On  Lamp", {tag: "menu_1", index: 0});
            expect(listsOf(runs)).toEqual([
                {show: {title: "Den Lamp", items: ["Off", "25%", "> 50%", "75%", "100%"], selected_index: 2, tag: `levels:${LAMP}`}},
                {close: true},
            ]);
            expect(runs[0].stopped).toBe("The settings list was shown");
            expect(screenOf(runs)).toEqual({});
        });

        it("a fan shows its speeds, a thermostat warmer, cooler and its modes", () => {
            const r = remote({menu_1_kind: "entities", menu_1_entities: [FAN, HVAC]});
            expect(shown(r.pick("Ceiling fan", {tag: "menu_1", index: 0}))[0]).toMatchObject({
                items: ["Off", "> Speed 1 (33%)", "Speed 2 (67%)", "Speed 3 (100%)"],
                selected_index: 1,
                tag: `levels:${FAN}`,
            });
            expect(shown(r.pick("Heat 20° Hall", {tag: "menu_1", index: 1}))[0]).toMatchObject({
                items: ["Warmer (22°)", "Cooler (20°)", "Off", "> Heat", "Cool"],
                selected_index: 3,
                tag: `levels:${HVAC}`,
            });
        });
    });

    describe("a light's, fan's or thermostat's settings", () => {
        const r = () => remote({});

        it("a pick sets what its line says", () => {
            expect(acted(r().pick("75%", {tag: `levels:${LAMP}`, index: 3}))).toEqual([
                {action: "light.turn_on", target: {entity_id: LAMP}, data: {brightness_pct: 75}},
            ]);
            expect(acted(r().pick("Off", {tag: `levels:${LAMP}`, index: 0}))).toEqual([{action: "homeassistant.turn_off", target: {entity_id: LAMP}}]);
            expect(acted(r().pick("Speed 2 (67%)", {tag: `levels:${FAN}`, index: 2}))).toEqual([
                {action: "fan.set_percentage", target: {entity_id: FAN}, data: {percentage: 67}},
            ]);
            expect(acted(r().pick("Cool", {tag: `levels:${HVAC}`, index: 4}))).toEqual([
                {action: "climate.set_hvac_mode", target: {entity_id: HVAC}, data: {hvac_mode: "cool"}},
            ]);
            expect(acted(r().pick("Warmer (22°)", {tag: `levels:${HVAC}`, index: 0}))).toEqual([
                {action: "climate.set_temperature", target: {entity_id: HVAC}, data: {temperature: 22}},
            ]);
        });

        it("is read again at the pick: a line past the end does nothing", () => {
            expect(acted(r().pick("?", {tag: `levels:${LAMP}`, index: 9}))).toEqual([]);
        });
    });

    describe("rooms", () => {
        const menu = {menu_1_kind: "rooms", menu_1_areas: ["kitchen", "den"], room_helper: HELPER};

        it("lists the remote's own room first, the one it is in marked; a pick switches the room helper", () => {
            const r = remote(menu, {states: {[HELPER]: ""}});
            expect(shown(r.runs(r.payload("list_press")))[0]).toEqual({title: "List", items: ["> Den", "Kitchen"], selected_index: 0, tag: "menu_1"});
            expect(acted(r.pick("Kitchen", {tag: "menu_1", index: 1}))).toEqual([
                {action: "input_text.set_value", target: {entity_id: HELPER}, data: {value: "kitchen"}},
            ]);
        });

        it("in another room: that one marked, and a pick of the remote's own clears the helper", () => {
            const r = remote(menu, {states: {[HELPER]: "kitchen"}});
            expect(shown(r.runs(r.payload("list_press")))[0]).toMatchObject({items: ["Den", "> Kitchen"], selected_index: 1});
            expect(acted(r.pick("Den", {tag: "menu_1", index: 0}))).toEqual([{action: "input_text.set_value", target: {entity_id: HELPER}, data: {value: ""}}]);
        });

        it("an Entities menu that follows the room lists the room the helper names, and acts on what it listed", () => {
            const menus = {menu_1_kind: "entities", menu_1_entities: [LAMP], menu_1_follow_room: true, room_helper: HELPER};
            const home = remote(menus, {states: {[HELPER]: ""}});
            expect(shown(home.runs(home.payload("list_press")))[0].items).toEqual(["On  Lamp"]);
            const away = remote(menus, {states: {[HELPER]: "kitchen"}});
            expect(shown(away.runs(away.payload("list_press")))[0].items).toEqual(["On  Light", "Off Plug"]);
            expect(acted(away.pick("Off Plug", {tag: "menu_1", index: 1}))).toEqual([
                {action: "homeassistant.toggle", target: {entity_id: "switch.kitchen_plug"}},
            ]);
        });
    });

    describe("what the remote sends (control4-z2m's recorded runs)", () => {
        it("SR260: a tagged menu, then the light's levels its pick opens, each pick routed by its tag", () => {
            const run = remoteRun("sr260_tagged_menu_and_sub_menu");
            const r = c4Remote({
                inputs: {menu_2_key: "list", menu_2_kind: "entities", menu_2_entities: ["light.lamp", "light.ceiling"]},
                states: {
                    "light.lamp": {state: "on", attributes: {friendly_name: "Lamp", brightness: 255, supported_color_modes: ["brightness"]}},
                    "light.ceiling": {state: "off", attributes: {friendly_name: "Ceiling"}},
                },
            });
            const played = r.play("sr260_tagged_menu_and_sub_menu");
            // c4_remote's own menu goes out with the tag the recorded list has
            const listed = run[0] as {showList: {tag: string}};
            expect(shown(r.runs(r.payload("list_press")))[0]).toMatchObject({items: ["On  Lamp", "Off Ceiling"], tag: listed.showList.tag});
            // the pick on the menu opens the lamp's levels, with the tag of the recorded levels list
            const levels = run[2] as {showList: {tag: string}};
            expect(shown(played[1].runs)[0].tag).toBe(levels.showList.tag);
            // and the pick in that list sets the lamp: line 1 of c4_remote's levels is 25 %
            expect(acted(played[3].runs)).toEqual([{action: "light.turn_on", target: {entity_id: "light.lamp"}, data: {brightness_pct: 25}}]);
        });

        it("SR250: a cancelled menu starts no run; a pick from a list another replaced does nothing", () => {
            const r250 = c4Remote({model: "C4-SR250B", inputs: {menu_1_key: "list", menu_1_item_1: "One", menu_1_action_1: A1}});
            const played = r250.play("sr250_tagged_menu_page_and_cancel");
            expect(played.at(-1)?.runs).toEqual([]);
            const r260 = c4Remote({inputs: {menu_1_key: "list", menu_1_item_1: "One", menu_1_action_1: anyAction}});
            for (const step of r260.play("sr260_pick_from_replaced_list")) expect(acted(step.runs)).toEqual([]);
        });
    });
});
