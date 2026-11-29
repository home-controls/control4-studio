// What Studio draws on a remote's screen (src/model/screen-preview.ts), held to what the c4_remote blueprint itself
// sends the screen, run as Home Assistant would (test/c4-remote.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import type {EntityState} from "../src/model/led-preview";
import {REMOTE_PROFILES, type RemoteModel} from "../src/model/profiles";
import {readRemoteConfig, readRemoteRules} from "../src/model/remote-config";
import {type ScreenLook, screenLook, shownColour} from "../src/model/screen-preview";
import {c4Remote, type StateSpec, screenOf} from "./c4-remote";

const rules = readRemoteRules(fs.readFileSync(path.resolve(__dirname, "..", "blueprints", "c4_remote.yaml"), "utf8"));
const TV = "media_player.tv";
const DARK = "binary_sensor.dark";
const NIGHT = "input_number.night";
const HELPER = "input_text.room";
const AREAS: Record<string, string> = {den: "Den", kitchen: "Kitchen", big: "The Big Room Upstairs Left"};
const playing = (app = "YouTube"): StateSpec => ({state: "playing", attributes: {app_name: app}});

interface Scene {
    model?: RemoteModel;
    inputs?: Record<string, unknown>;
    states?: Record<string, StateSpec>;
    area?: string;
}

function entityStates(states: Record<string, StateSpec>): Record<string, EntityState> {
    return Object.fromEntries(
        Object.entries(states).flatMap(([e, s]) =>
            s === null ? [] : [[e, typeof s === "number" ? {state: "on", attributes: {supported_features: s}} : typeof s === "string" ? {state: s} : s]],
        ),
    );
}

/** What Studio draws for a set-up remote. */
function look(scene: Scene, dark?: boolean): ScreenLook {
    const model = scene.model ?? "C4-SR260";
    const config = readRemoteConfig({remote: "r", ...scene.inputs}, rules);
    return screenLook({
        profile: REMOTE_PROFILES[model],
        settings: config.settings,
        states: entityStates(scene.states ?? {}),
        area: scene.area ? AREAS[scene.area] : null,
        areaName: (id) => AREAS[id] ?? null,
        dark,
    });
}

/** What c4_remote sends a remote that shows nothing yet, when Home Assistant starts. */
function sent(scene: Scene): Record<string, unknown> {
    const r = c4Remote({model: scene.model, inputs: scene.inputs, states: scene.states, areas: AREAS, area: scene.area});
    return screenOf(r.start());
}

/** What c4_remote would send for a look, to a remote that shows nothing yet. */
function wouldSend(l: ScreenLook): Record<string, unknown> {
    return {
        ...(l.line1 ? {room_name: l.line1} : {}),
        ...(l.colour ? {text_color: l.colour.sent} : {}),
        ...(l.line2 ? {active_source: l.line2} : {}),
    };
}

const tv = {screen_player: TV};
const night = {...tv, dark_entity: DARK};
const SCENES: Record<string, Scene> = {
    "nothing set up": {},
    "playing, in its area": {inputs: tv, states: {[TV]: playing()}, area: "den"},
    paused: {inputs: tv, states: {[TV]: {state: "paused", attributes: {app_name: "Netflix"}}}},
    "off, so line 2 clears": {inputs: tv, states: {[TV]: "off"}},
    "an input source": {inputs: tv, states: {[TV]: {state: "on", attributes: {source: "HDMI 2"}}}},
    "dark, the fixed level": {inputs: night, states: {[TV]: playing(), [DARK]: "on"}},
    "dark, 70 %, half to even": {inputs: {...night, night_level: 70}, states: {[TV]: playing(), [DARK]: "on"}},
    "dark, the helper at 10 %": {inputs: {...night, night_level_entity: NIGHT}, states: {[TV]: "idle", [DARK]: "on", [NIGHT]: "10"}},
    "dark, the helper unknown": {inputs: {...night, night_level_entity: NIGHT}, states: {[TV]: playing(), [DARK]: "on", [NIGHT]: "unknown"}},
    "an alert, dark": {inputs: {...night, alert_entities: ["lock.front"]}, states: {[TV]: playing(), [DARK]: "on", "lock.front": "unlocked"}},
    "own colours": {inputs: {...tv, playing_color: [0, 0, 255], idle_color: [255, 128, 0]}, states: {[TV]: playing()}},
    "a typed room, cut short": {inputs: {...tv, room_name: "Home Cinema Room", max_length: 7}, states: {[TV]: playing("Paramount+")}},
    "the room helper": {inputs: {room_helper: HELPER}, states: {[HELPER]: "kitchen"}, area: "den"},
    "a long area": {area: "big"},
    "no app shown": {inputs: {...tv, show_app: false}, states: {[TV]: playing()}},
    "an SR250": {model: "C4-SR250B", inputs: night, states: {[TV]: playing(), [DARK]: "on"}, area: "den"},
};

describe("a remote's screen, as Studio draws it", () => {
    it.each(Object.keys(SCENES))("%s: what c4_remote sends", (name) => {
        expect(wouldSend(look(SCENES[name]))).toEqual(sent(SCENES[name]));
    });

    it("draws line 2 as left alone when Show app is off, and no colour on an SR250", () => {
        expect(look(SCENES["no app shown"]).line2).toBeNull();
        expect(look(SCENES["an SR250"]).colour).toBeNull();
        expect(look(SCENES["off, so line 2 clears"]).line2).toBe("");
    });

    it("draws night and day on demand, whatever the Dark entity says", () => {
        const day = {inputs: night, states: {[TV]: playing(), [DARK]: "off"}};
        expect(look(day).colour?.sent).toBe("#00ff00");
        expect(look(day, true).colour?.sent).toBe("#006600");
        expect(look(SCENES["dark, the fixed level"], false).colour?.sent).toBe("#00ff00");
        // An alert shows at full brightness by night too.
        expect(look(SCENES["an alert, dark"], true).colour?.sent).toBe("#ff0000");
    });

    it("shows a colour as the remote does: red and green in 8 steps, blue in 4", () => {
        // The remote stores #006600 as green step 3 and reads it back as #006d00.
        expect(shownColour([0, 0x66, 0])).toBe("#006d00");
        expect(shownColour([0, 255, 0])).toBe("#00ff00");
        expect(shownColour([255, 192, 0])).toBe("#ffdb00");
        expect(shownColour([32, 32, 64])).toBe("#242455");
        expect(look(SCENES["dark, the fixed level"]).colour).toEqual({sent: "#006600", shown: "#006d00"});
    });
});
