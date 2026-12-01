// Which LED alert a device's drawing shows (src/model/alert-preview.ts), against the blueprint it copies. Each rule of
// c4_kp_led_notify the preview copies is a row: the test renders the committed blueprint for the row as Home Assistant
// would, as the alert checks itself again (a restart, night starting, another alert clearing), and compares what it
// asks the device to show with what the preview draws. Which of several alerts shows is control4-z2m's rule, not a
// blueprint's: its rows are below, on their own.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {type AlertNow, alertColour, alertHolds, shownAlert, shownWords} from "../src/model/alert-preview";
import {readCatalogue} from "../src/model/catalogue";
import type {Inputs} from "../src/model/device-config";
import {readAlert} from "../src/model/led-alert";
import type {EntityState} from "../src/model/led-preview";
import {type DrawnButton, withAlert} from "../src/model/preview";
import {committedBlueprint, substitute} from "./c4-device/blueprint";
import {conditionPasses, type HaWorld, haEnvironment, renderValue, renderVariables} from "./c4-device/engine";

const FILE = "c4_kp_led_notify.yaml";
const catalogue = readCatalogue(fs.readFileSync(path.resolve(__dirname, "..", "blueprints", FILE), "utf8"));
const WASHER = "binary_sensor.washer_done";
const DRYER = "binary_sensor.dryer_done";
const NIGHT = "input_boolean.night_mode";
const QUIET = "input_boolean.quiet";
const KP = "0x000fff00000000a1";

// biome-ignore lint/suspicious/noExplicitAny: a blueprint's steps, as YAML gives them
type Any = Record<string, any>;

/**
 * What the alert set up with `values` asks its devices to show in a house with `states`, as it checks itself again:
 * its led_effect request, or null when it asks for nothing.
 */
function asks(values: Inputs, states: Record<string, string>): Record<string, unknown> | null {
    const bp = committedBlueprint(FILE);
    const defaults = Object.fromEntries([...bp.inputs].map(([name, d]) => [name, d.default]));
    const a = substitute(bp.automation, {...defaults, keypads: ["d_kp"], ...values}) as Any;
    const world: HaWorld = {
        devices: {d_kp: {identifiers: [["mqtt", `zigbee2mqtt_${KP}`]], model_id: "C4-KP6-Z", name: "Hall keypad", entities: []}},
        states: Object.fromEntries(Object.entries(states).map(([e, state]) => [e, {state, attributes: {}}])),
        time: "12:00:00",
    };
    const env = haEnvironment(world);
    const trigger = {id: "resync", platform: "event"};
    let vars: Record<string, unknown> = {...renderVariables(env, a.variables, {trigger}), trigger};
    if (!(a.condition as string[]).every((c) => conditionPasses(env, c, vars))) return null;
    const [, step, pick] = a.action as Any[];
    vars = renderVariables(env, step.variables, vars, "variable", true);
    let asked: Record<string, unknown> | null = null;
    const run = (list: Any[]) => {
        for (const s of list) {
            if ("if" in s) {
                if (conditionPasses(env, s.if, vars)) run(s.then);
            } else if (s.action === "mqtt.publish" && s.data.topic === "control4/request/led_effect") {
                const payload = renderValue(env, s.data.payload, vars, "variable", "payload");
                asked = (typeof payload === "string" ? JSON.parse(payload) : payload) as Record<string, unknown>;
            }
        }
    };
    const branch = (pick.choose as Any[]).find((b) => conditionPasses(env, b.conditions, vars));
    if (branch) run(branch.sequence);
    return asked;
}

const statesOf = (states: Record<string, string>): Record<string, EntityState> => Object.fromEntries(Object.entries(states).map(([e, state]) => [e, {state}]));
const alertOf = (alias: string, values: Inputs, enabled = true): AlertNow => ({
    alias,
    enabled,
    alert: readAlert({watch_entities: [WASHER], ...values}, catalogue),
});

interface Case {
    rule: string;
    /** The alert's inputs, by their blueprint names; it watches the washer unless they say otherwise. */
    values: Inputs;
    states: Record<string, string>;
    /** The brightness it must ask for there, or null when it must ask for nothing: what makes the row the case it says it is. */
    shows: number | null;
}

// biome-ignore format: a table, a rule a row
const CASES: Case[] = [
    {rule: "it shows while what it watches is in its state", values: {}, states: {[WASHER]: "on"}, shows: 100},
    {rule: "it shows nothing while what it watches is in another state", values: {}, states: {[WASHER]: "off"}, shows: null},
    {rule: "its state can be any state: unlocked", values: {watch_entities: ["lock.front"], trigger_to: "unlocked"}, states: {"lock.front": "unlocked"}, shows: 100},
    {rule: "the state is matched as written: on is not unlocked", values: {watch_entities: ["lock.front"], trigger_to: "unlocked"}, states: {"lock.front": "on"}, shows: null},
    {rule: "of several entities, any one in the state shows it", values: {watch_entities: [WASHER, DRYER]}, states: {[WASHER]: "off", [DRYER]: "on"}, shows: 100},
    {rule: "an entity Home Assistant doesn't have is in no state", values: {}, states: {}, shows: null},
    {rule: "an entity that is unavailable is in no state", values: {}, states: {[WASHER]: "unavailable"}, shows: null},
    {rule: "a mute switch that is on shows nothing", values: {mute_entity: [QUIET]}, states: {[WASHER]: "on", [QUIET]: "on"}, shows: null},
    {rule: "a mute switch that is off lets it show", values: {mute_entity: [QUIET]}, states: {[WASHER]: "on", [QUIET]: "off"}, shows: 100},
    {rule: "one that plays a set number of cycles isn't shown again: it plays as it starts", values: {hold: "cycles"}, states: {[WASHER]: "on"}, shows: null},
    {rule: "with no state to show it on, it never shows until it clears", values: {trigger_to: ""}, states: {[WASHER]: "on"}, shows: null},
    {rule: "its brightness by day", values: {brightness: 70, night_brightness: 15, night_entity: NIGHT}, states: {[WASHER]: "on", [NIGHT]: "off"}, shows: 70},
    {rule: "its night brightness while its Night entity is on", values: {brightness: 70, night_brightness: 15, night_entity: NIGHT}, states: {[WASHER]: "on", [NIGHT]: "on"}, shows: 15},
    {rule: "a night brightness of 0 is the same as by day", values: {brightness: 70, night_brightness: 0, night_entity: NIGHT}, states: {[WASHER]: "on", [NIGHT]: "on"}, shows: 70},
    {rule: "with no Night entity there is no night", values: {brightness: 70, night_brightness: 15}, states: {[WASHER]: "on", [NIGHT]: "on"}, shows: 70},
    {rule: "a Night entity that is unavailable is not on", values: {brightness: 70, night_brightness: 15, night_entity: NIGHT}, states: {[WASHER]: "on", [NIGHT]: "unavailable"}, shows: 70},
    {rule: "its effect, colour, LEDs, step time and priority are the ones it was given", values: {effect: "pulse", color: "amber", buttons: "button_2", speed: 400, priority: 30, lead_in: 6}, states: {[WASHER]: "on"}, shows: 100},
];

describe("the alert preview draws what c4_kp_led_notify asks for", () => {
    it.each(CASES)("$rule", (c) => {
        const asked = asks({watch_entities: [WASHER], ...c.values}, c.states);
        // the row is the case it says it is
        expect(asked?.brightness ?? null).toBe(c.shows);
        const alert = alertOf("Washer", c.values);
        const states = statesOf(c.states);
        expect(alertHolds(alert, states)).toBe(asked !== null);
        const shown = shownAlert([alert], states, "C4-KP6-Z");
        expect(shown && {effect: shown.effect, speed: shown.speed, brightness: shown.brightness, buttons: shown.leds, color: alert.alert.color}).toEqual(
            asked && {effect: asked.effect, speed: asked.speed, brightness: asked.brightness, buttons: asked.buttons, color: asked.color},
        );
        // until it clears: the effect runs until it is stopped
        if (asked) expect(asked.count).toBe(0);
    });
});

describe("which of a device's alerts shows", () => {
    const on = statesOf({[WASHER]: "on", [DRYER]: "on"});
    const washer = alertOf("Washer finished", {priority: 20, color: "orange", buttons: "2"});
    const dryer = alertOf("Dryer finished", {watch_entities: [DRYER], priority: 30, color: "red", buttons: "button_1"});

    // control4-z2m keeps one alert on a device at a time: it refuses one asked for below the priority of the one showing,
    // and an equal or higher one takes its place (its src/core/animation.ts, where a request is started)
    it("is the one with the highest priority, with the others behind it", () => {
        expect(shownAlert([washer, dryer], on, "C4-DIM1-Z")).toMatchObject({name: "Dryer finished", buttons: [1], tied: [], behind: ["Washer finished"]});
        expect(shownAlert([washer, dryer], statesOf({[WASHER]: "on", [DRYER]: "off"}), "C4-DIM1-Z")).toMatchObject({name: "Washer finished", buttons: [2]});
    });

    it("of two at the same priority, names the other: the device shows whichever came last", () => {
        const equal = alertOf("Dryer finished", {watch_entities: [DRYER], priority: 20});
        expect(shownAlert([washer, equal], on, "C4-DIM1-Z")).toMatchObject({name: "Dryer finished", tied: ["Washer finished"], behind: []});
    });

    it("is none while nothing holds, and never one whose automation is off", () => {
        expect(shownAlert([washer, dryer], statesOf({}), "C4-DIM1-Z")).toBeNull();
        expect(shownAlert([alertOf("Off", {}, false)], on, "C4-DIM1-Z")).toBeNull();
    });

    it("takes a priority as control4-z2m does: 0 to 255", () => {
        const huge = alertOf("Huge", {priority: 900});
        const top = alertOf("Top", {watch_entities: [DRYER], priority: 255});
        expect(shownAlert([huge, top], on, "C4-DIM1-Z")).toMatchObject({name: "Huge", tied: ["Top"]});
    });
});

describe("an alert's colour, as the drawing takes it", () => {
    it("is the palette's name for it, or its hex value", () => {
        expect(["warm_white", "Warm White", "red", "#F80", "ff8800", "#12ab34"].map(alertColour)).toEqual([
            "Warm White",
            "Warm White",
            "Red",
            "#ff8800",
            "#ff8800",
            "#12ab34",
        ]);
    });
});

describe("the alert on the drawing", () => {
    const button = (number: number): DrawnButton => ({number, label: `Button ${number}`, caption: "", led: {colour: "Green", brightness: 75}, problem: false});
    const buttons = [1, 2, 3].map(button);
    const states = statesOf({[WASHER]: "on"});
    const shown = (values: Inputs, model = "C4-KP3-Z") =>
        shownAlert([alertOf("Washer finished", {color: "orange", brightness: 70, speed: 400, ...values})], states, model);

    it("is drawn on the LEDs it names, in its colour, brightness and effect; the others keep what c4_device paints", () => {
        const drawn = withAlert(buttons, shown({buttons: "button_1, button_3", effect: "chase"}));
        expect(drawn.map((b) => b.led)).toEqual([
            {colour: "Orange", brightness: 70, alert: {name: "Washer finished", effect: "chase", speed: 400, index: 0, of: 2}},
            {colour: "Green", brightness: 75},
            {colour: "Orange", brightness: 70, alert: {name: "Washer finished", effect: "chase", speed: 400, index: 1, of: 2}},
        ]);
    });

    it("is drawn on every LED for all, on one c4_device doesn't paint too", () => {
        const drawn = withAlert([button(1), {...button(2), led: null}], shown({}));
        expect(drawn.map((b) => b.led?.alert?.index)).toEqual([0, 1]);
    });

    it("isn't drawn where its LEDs are slots the drawing can't place (a KC120277's), and the words say so", () => {
        const slots = shown({buttons: "3, 5"}, "C4-KC120277");
        expect(withAlert(buttons, slots)).toEqual(buttons);
        expect(shownWords(slots as NonNullable<typeof slots>, ["Button 1"])).toBe(
            "Washer finished is showing: blinking orange on LEDs 3, 5 (numbered by slot, so not drawn).",
        );
        expect(withAlert(buttons, null)).toEqual(buttons);
    });

    it("is said in words: which alert, how it looks, on which buttons, and what waits behind it", () => {
        const words = (values: Inputs, more: AlertNow[] = []) => {
            const s = shownAlert(
                [alertOf("Washer finished", {color: "orange", priority: 20, ...values}), ...more],
                statesOf({[WASHER]: "on", [DRYER]: "on"}),
                "C4-DIM1-Z",
            );
            return s && shownWords(s, ["Top", "Bottom"]);
        };
        expect(words({buttons: "2", effect: "solid"})).toBe("Washer finished is showing: orange on Bottom.");
        expect(words({effect: "pulse"})).toBe("Washer finished is showing: pulsing orange on every LED.");
        expect(words({effect: "rainbow", buttons: "button_1, button_2"})).toBe("Washer finished is showing: a rainbow on Top and Bottom.");
        expect(words({buttons: "2", effect: "solid"}, [alertOf("Dryer finished", {watch_entities: [DRYER], priority: 5})])).toBe(
            "Washer finished is showing: orange on Bottom. Behind it: Dryer finished.",
        );
        expect(words({buttons: "2", effect: "solid"}, [alertOf("Dryer finished", {watch_entities: [DRYER], priority: 20, color: "red"})])).toBe(
            "Dryer finished is showing: blinking red on every LED. Washer finished has the same priority: the device shows whichever came last.",
        );
    });
});
