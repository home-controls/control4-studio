import {describe, expect, it} from "vitest";

import {COLOR, c4Remote, DEVICE_ID, EVENTS_ENTITY, IEEE, LINE2, type Model, type RemoteSetup, ROOM, type StateSpec, screenOf} from "./c4-remote";

const TV = "media_player.tv";
const DARK = "binary_sensor.dark";
const NIGHT = "input_number.night";
const HELPER = "input_text.remote_room";
const playing = (app = "YouTube"): StateSpec => ({state: "playing", attributes: {app_name: app}});
const tv = {screen_player: TV};
const night = {...tv, dark_entity: DARK};

/** What the screen is sent when Home Assistant starts: every run works out the whole screen. */
const atStart = (setup: RemoteSetup) => screenOf(c4Remote(setup).start());
/** The colour sent at start, with line 1 and line 2 already right. */
const colour = (inputs: Record<string, unknown>, states: Record<string, StateSpec>) =>
    atStart({inputs, states: {[ROOM]: "Home", [LINE2]: "", ...states}}).text_color;

describe("c4_remote's screen", () => {
    describe("SR260 text colour", () => {
        it("follows the player by day: green playing, amber paused, white idle, off or with no player", () => {
            expect(colour(tv, {[TV]: "playing"})).toBe("#00ff00");
            expect(colour(tv, {[TV]: "paused"})).toBe("#ffc000");
            expect(colour(tv, {[TV]: "idle"})).toBe("#ffffff");
            expect(colour(tv, {[TV]: "off"})).toBe("#ffffff");
            expect(colour({}, {})).toBe("#ffffff");
        });

        it("takes the colours set for each state", () => {
            const inputs = {...tv, playing_color: [0, 0, 255], paused_color: [255, 0, 255], idle_color: [255, 128, 0]};
            expect(colour(inputs, {[TV]: "playing"})).toBe("#0000ff");
            expect(colour(inputs, {[TV]: "paused"})).toBe("#ff00ff");
            expect(colour(inputs, {[TV]: "off"})).toBe("#ff8000");
        });

        it("dims to the night level while dark, from its number or its helper, and never to black", () => {
            const dark = {[DARK]: "on"};
            expect(colour(night, {...dark, [TV]: "playing"})).toBe("#006600");
            expect(colour(night, {...dark, [TV]: "paused"})).toBe("#664d00");
            expect(colour(night, {...dark, [TV]: "idle"})).toBe("#666666");
            expect(colour(night, {[DARK]: "off", [TV]: "playing"})).toBe("#00ff00");
            // 70 % of 255 is 178.5, which rounds half to even, as Python does: 178.
            expect(colour({...night, night_level: 70}, {...dark, [TV]: "playing"})).toBe("#00b200");
            const helper = {...night, night_level_entity: NIGHT};
            expect(colour(helper, {...dark, [TV]: "playing", [NIGHT]: "80"})).toBe("#00cc00");
            // At 10 % each lit channel stays at the remote's lowest step: dim, not black.
            expect(colour(helper, {...dark, [TV]: "idle", [NIGHT]: "10"})).toBe("#202040");
            // A helper with no number yet falls back to the fixed level.
            expect(colour(helper, {...dark, [TV]: "playing", [NIGHT]: "unknown"})).toBe("#006600");
        });

        it("shows the alert colour at full brightness while an alert entity is on, open or unlocked, dark or not", () => {
            const inputs = {...night, alert_entities: ["lock.front", "binary_sensor.window", "cover.garage"]};
            const base = {[DARK]: "on", [TV]: "playing", "binary_sensor.window": "off", "cover.garage": "closed"};
            expect(colour(inputs, {...base, "lock.front": "locked"})).toBe("#006600");
            expect(colour(inputs, {...base, "lock.front": "unlocked"})).toBe("#ff0000");
            expect(colour(inputs, {...base, "lock.front": "locked", "binary_sensor.window": "on"})).toBe("#ff0000");
            expect(colour(inputs, {...base, "lock.front": "locked", "cover.garage": "open"})).toBe("#ff0000");
            expect(colour({...inputs, alert_color: [255, 0, 255]}, {...base, "lock.front": "unlocked"})).toBe("#ff00ff");
        });

        it("is sent only when the colour the remote would show changes, however its entity writes it", () => {
            const on = {[TV]: playing(), [LINE2]: "YouTube"};
            expect(colour(tv, {...on, [COLOR]: "#ffffff"})).toBe("#00ff00");
            expect(colour(tv, {...on, [COLOR]: "#00ff00"})).toBeUndefined();
            expect(colour(tv, {...on, [COLOR]: "28"})).toBeUndefined();
            // Night green goes as #006600; the remote stores the byte, which may read back as #006d00.
            const dark = {...on, [DARK]: "on"};
            expect(colour(night, {...dark, [COLOR]: "#006d00"})).toBeUndefined();
            expect(colour(night, {...dark, [COLOR]: "#006600"})).toBeUndefined();
            // Not known yet: sent.
            expect(colour(tv, {...on, [COLOR]: "unavailable"})).toBe("#00ff00");
        });

        it("is never sent to an SR250, which has no text colour", () => {
            const sent = atStart({model: "C4-SR250B", inputs: night, states: {[TV]: playing(), [DARK]: "on"}});
            expect(sent).not.toHaveProperty("text_color");
            expect(sent).toMatchObject({room_name: "Home", active_source: "YouTube"});
        });
    });

    describe("line 2", () => {
        const line2 = (inputs: Record<string, unknown>, states: Record<string, StateSpec>, model: Model = "C4-SR260") =>
            atStart({model, inputs, states: {[ROOM]: "Home", [COLOR]: "#ffffff", ...states}}).active_source;

        it("shows the player's app while it is on, cut to its length, and clears it when it is off", () => {
            for (const model of ["C4-SR250B", "C4-SR260"] as Model[]) {
                expect(line2(tv, {[TV]: playing(), [LINE2]: ""}, model), model).toBe("YouTube");
                expect(line2(tv, {[TV]: playing(), [LINE2]: "YouTube"}, model), model).toBeUndefined();
                expect(line2({...tv, max_length: 7}, {[TV]: playing("Paramount+ with Showtime"), [LINE2]: ""}, model), model).toBe("Paramou");
                expect(line2(tv, {[TV]: {state: "on", attributes: {source: "HDMI 2"}}, [LINE2]: ""}, model), model).toBe("HDMI 2");
                expect(line2(tv, {[TV]: "off", [LINE2]: "YouTube"}, model), model).toBe("");
                expect(line2(tv, {[TV]: "standby", [LINE2]: "YouTube"}, model), model).toBe("");
            }
        });

        it("leaves line 2 alone when told not to show the app, or with no player", () => {
            expect(line2({...tv, show_app: false}, {[TV]: playing(), [LINE2]: "Apple"})).toBeUndefined();
            expect(line2({}, {[LINE2]: ""})).toBeUndefined();
        });
    });

    describe("line 1: the room", () => {
        const areas = {living: "Living Room", kitchen: "Kitchen", den: "Den"};
        const room = (setup: RemoteSetup) => atStart({...setup, states: {[LINE2]: "", [COLOR]: "#ffffff", ...setup.states}}).room_name;

        it("is the remote's Home Assistant area, else the fallback", () => {
            expect(room({areas, area: "living"})).toBe("Living Room");
            expect(room({areas})).toBe("Home");
            expect(room({areas, inputs: {fallback_room: "House"}})).toBe("House");
        });

        it("is the name typed in, over the area and the room helper", () => {
            expect(room({areas, area: "living", inputs: {room_name: "Cinema"}})).toBe("Cinema");
            expect(room({areas, area: "living", inputs: {room_name: "Cinema", room_helper: HELPER}, states: {[HELPER]: "kitchen"}})).toBe("Cinema");
        });

        it("is the room the helper names, while it names one", () => {
            const inputs = {room_helper: HELPER};
            expect(room({areas, area: "living", inputs, states: {[HELPER]: "kitchen"}})).toBe("Kitchen");
            expect(room({areas, area: "living", inputs, states: {[HELPER]: ""}})).toBe("Living Room");
            expect(room({areas, area: "living", inputs, states: {[HELPER]: "unknown"}})).toBe("Living Room");
            // A helper naming no area falls back to the remote's.
            expect(room({areas, area: "living", inputs, states: {[HELPER]: "attic"}})).toBe("Living Room");
        });

        it("is cut to its length", () => {
            expect(room({areas: {a: "The Big Room Upstairs Left"}, area: "a"})).toBe("The Big Room Upstai");
            expect(room({areas: {a: "The Big Room Upstairs Left"}, area: "a", inputs: {max_length: 8}})).toBe("The Big");
        });

        it("is sent only when it differs from what the remote shows", () => {
            expect(room({areas, area: "living", states: {[ROOM]: "Living Room"}})).toBeUndefined();
            expect(room({areas, area: "living", states: {[ROOM]: "Kitchen"}})).toBe("Living Room");
        });

        it("is sent again when an area changes, when the remote moves, and when the helper changes", () => {
            const r = c4Remote({areas, area: "den", inputs: {room_helper: HELPER}, states: {[ROOM]: "Living Room", [LINE2]: "", [COLOR]: "#ffffff"}});
            expect(screenOf(r.event("area_registry_updated", {action: "update", area_id: "den"}))).toEqual({room_name: "Den"});
            expect(screenOf(r.event("device_registry_updated", {action: "update", device_id: DEVICE_ID}))).toEqual({room_name: "Den"});
            expect(r.event("device_registry_updated", {action: "update", device_id: "another_device"})).toEqual([]);
            expect(screenOf(r.change(HELPER, "kitchen"))).toEqual({room_name: "Kitchen"});
        });
    });

    describe("after a menu pick", () => {
        const setup = (inputs: Record<string, unknown> = {}) =>
            c4Remote({inputs: {...tv, ...inputs}, states: {[TV]: playing(), [ROOM]: "Home", [COLOR]: "#00ff00", [LINE2]: "Green Lamp"}});

        it("shows the pick on line 2 for its seconds, then the app again", () => {
            const [run] = setup().pick("Green Lamp");
            expect(run).toMatchObject({trigger: "pick", delays: [5]});
            expect(screenOf([run])).toEqual({active_source: "YouTube"});
            expect(setup({pick_return: 12}).pick("Green Lamp")[0].delays).toEqual([12]);
        });

        it("keeps the pick when Back to the app is 0", () => {
            const [run] = setup({pick_return: 0}).pick("Green Lamp");
            expect(run).toMatchObject({delays: [], calls: [], stopped: "The pick stays on line 2"});
        });

        it("leaves line 2 to a newer pick made while it waits", () => {
            const newer = {[EVENTS_ENTITY]: {state: "2026-11-29T12:00:04.000+00:00", attributes: {event_type: "remote_menu_select"}}};
            const [run] = setup().pick("Green Lamp", {duringDelay: newer});
            expect(run).toMatchObject({calls: [], stopped: "A newer pick is on line 2"});
        });

        it("puts the app back after a key pressed while it waits", () => {
            const key = {[EVENTS_ENTITY]: {state: "2026-11-29T12:00:04.000+00:00", attributes: {event_type: "remote_button_short_press"}}};
            expect(screenOf(setup().pick("Green Lamp", {duringDelay: key}))).toEqual({active_source: "YouTube"});
        });

        it("reads the player after the wait, not before", () => {
            const changed = {[TV]: playing("Netflix")};
            expect(screenOf(setup().pick("Green Lamp", {duringDelay: changed}))).toEqual({active_source: "Netflix"});
        });

        it("works on an SR250 too", () => {
            const r = c4Remote({model: "C4-SR250B", inputs: tv, states: {[TV]: playing(), [ROOM]: "Home", [LINE2]: "Movie"}});
            expect(screenOf(r.pick("Movie"))).toEqual({active_source: "YouTube"});
        });
    });

    describe("when it runs", () => {
        const watched = {...night, alert_entities: ["lock.front"], night_level_entity: NIGHT};
        const setup = () =>
            c4Remote({
                inputs: watched,
                states: {[TV]: playing(), [ROOM]: "Home", [LINE2]: "YouTube", [COLOR]: "#00ff00", [DARK]: "off", "lock.front": "locked", [NIGHT]: "40"},
            });

        it("on each change of what picks the colour or line 2", () => {
            const r = setup();
            expect(screenOf(r.change(TV, {state: "paused", attributes: {app_name: "YouTube"}}, {from: playing()}))).toEqual({text_color: "#ffc000"});
            expect(screenOf(r.change(TV, playing("Netflix")))).toEqual({active_source: "Netflix"});
            expect(screenOf(r.change(TV, {state: "playing", attributes: {app_name: "YouTube", source: "HDMI 1"}}))).toEqual({});
            expect(screenOf(r.change(DARK, "on"))).toEqual({text_color: "#006600"});
            expect(screenOf(r.change("lock.front", "unlocked"))).toEqual({text_color: "#ff0000"});
            expect(r.change(NIGHT, "60").map((run) => run.trigger)).toEqual(["screen"]);
        });

        it("not on a change of the player that changes neither its state nor its app", () => {
            expect(setup().change(TV, {state: "playing", attributes: {app_name: "YouTube", volume_level: 0.4}})).toEqual([]);
        });

        it("once for a change of the player's state and app together, which the state trigger catches", () => {
            const runs = setup().change(TV, {state: "paused", attributes: {app_name: "Netflix"}}, {from: playing()});
            // One trigger each for the state and the app: both runs converge on the same screen.
            expect(runs.map((r) => r.trigger)).toEqual(["screen", "screen"]);
            expect(screenOf(runs)).toEqual({text_color: "#ffc000", active_source: "Netflix"});
        });

        it("at Home Assistant start, sending everything the remote doesn't show yet", () => {
            const r = c4Remote({inputs: tv, areas: {den: "Den"}, area: "den", states: {[TV]: playing()}});
            const runs = r.start();
            expect(runs.map((run) => run.trigger)).toEqual(["start"]);
            expect(screenOf(runs)).toEqual({room_name: "Den", text_color: "#00ff00", active_source: "YouTube"});
            // Each to the remote's own /set topic.
            expect(runs[0].calls.map((c) => (c.data as {topic: string}).topic)).toEqual([
                `control4/${IEEE["C4-SR260"]}/set/room_name`,
                `control4/${IEEE["C4-SR260"]}/set/text_color`,
                `control4/${IEEE["C4-SR260"]}/set/active_source`,
            ]);
        });

        it("sends nothing when the remote already shows it all", () => {
            expect(screenOf(setup().start())).toEqual({});
        });

        it("at start, waits for the remote's entities; if they never come, sends nothing", () => {
            const gone = Object.fromEntries(["sensor.test_remote_battery", EVENTS_ENTITY, ROOM, LINE2, COLOR].map((e) => [e, "unavailable"]));
            const [run] = c4Remote({inputs: tv, states: {[TV]: playing(), ...gone}}).start();
            expect(run).toMatchObject({calls: [], stopped: "the wait timed out"});
        });

        it("a key press never touches the screen, and a screen run sends no key command", () => {
            const r = c4Remote({inputs: {...tv, preset: "apple_tv", remote_target: "remote.tv"}, states: {[TV]: playing()}});
            expect(r.press("select")).toEqual([{action: "remote.send_command", target: {entity_id: "remote.tv"}, data: {command: ["select"]}}]);
            expect(
                r.change(TV, {state: "paused", attributes: {app_name: "YouTube"}}, {from: playing()}).flatMap((run) => run.calls.map((c) => c.action)),
            ).toEqual(["mqtt.publish", "mqtt.publish", "mqtt.publish"]);
        });
    });
});
