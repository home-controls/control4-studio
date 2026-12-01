// The LED preview (src/model/led-preview.ts) against the blueprint it copies. The preview is a copy of c4_device's LED
// rules for the drawing; each rule it copies is a row here. A row sets a device up and says what is in the house; the
// test renders the committed blueprint for it as Home Assistant would (test/c4-device.ts) and compares, LED by LED, the
// led_status call c4_device sends with what the preview draws. So the copy can't drift: a rule changed in the blueprint
// fails its row until the preview follows.
//
// A new rule in the preview is one more row. `shows` pins a row to the case it is about (what the blueprint must send
// there); the comparison is made for every LED of the device, named in `shows` or not.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {type DeviceConfig, type Inputs, readConfig} from "../src/model/device-config";
import {type EntityState, ledLook, nightFollows} from "../src/model/led-preview";
import {backlightOf} from "../src/model/preview";
import {PROFILES} from "../src/model/profiles";
import {BACKLIGHT, type ButtonInputs, type ButtonNumber, c4Device, reload, type StateSpec, sceneApply} from "./c4-device";

const catalogue = readCatalogue(fs.readFileSync(path.resolve(__dirname, "..", "blueprints", "c4_device.yaml"), "utf8"));

/** What one LED shows: its colour and brightness; null for an LED c4_device doesn't paint. */
type Look = [colour: string, brightness: number] | null;

interface Case {
    /** The rule the row is about. */
    rule: string;
    /** The device's model_id; a C4-KP3-Z unless given. */
    model?: string;
    buttons: Partial<Record<ButtonNumber, ButtonInputs>>;
    /** Every other input, by its blueprint name. */
    inputs?: Record<string, unknown>;
    /** The house: a number is a light on at that brightness (0-255), a string a state, null an entity Home Assistant doesn't have. Every other entity named is off. */
    states?: Record<string, StateSpec>;
    /** The time of day, "HH:MM:SS": noon unless given. */
    time?: string;
    /** What c4_device must send there, by Button: what makes the row the case it says it is. */
    shows: Partial<Record<ButtonNumber, Look>>;
}

const HALL = "light.hall";
const LAMP = "light.lamp";
const NIGHT_MODE = "input_boolean.night_mode";
/** A time inside the default night (21:00 to 06:00). */
const LATE = "22:30:00";
const hall: ButtonInputs = {targets: [HALL]};
/** A night look that doesn't wait for the room lights. */
const nightOn = {night_enabled: true, night_needs_dark: false};
/** A Scene button of the hall at 40 % (102 of 255) and the lamp off. */
const scene: ButtonInputs = {mode: "scene", targets: [HALL, LAMP], action: sceneApply({[HALL]: 102, [LAMP]: "off"})};

// biome-ignore format: a table, a rule a row
const CASES: Case[] = [
    // which LEDs it paints
    {rule: "a button with Targets is painted, off while they are off", buttons: {1: hall}, shows: {1: ["Off", 15]}},
    {rule: "a button with no Targets, LED watches or Scene is not painted", buttons: {1: hall}, shows: {2: null, 3: null}},
    {rule: "a paddle's halves are painted as Buttons 1 and 2", model: "C4-DIM1-Z", buttons: {1: hall, 2: {targets: [LAMP]}}, states: {[HALL]: 200}, shows: {1: ["Green", 75], 2: ["Off", 15]}},

    // on or off
    {rule: "on: the ON colour at Brightness when ON", buttons: {1: {...hall, on: "Blue", off: "Red"}}, states: {[HALL]: 200}, shows: {1: ["Blue", 75]}},
    {rule: "off: the OFF colour at Brightness when OFF", buttons: {1: {...hall, on: "Blue", off: "Red"}}, inputs: {led_off_brightness: 20}, shows: {1: ["Red", 20]}},
    {rule: "several entities, any: on while one is on", buttons: {1: {targets: [HALL, LAMP]}}, states: {[LAMP]: 90}, shows: {1: ["Green", 75]}},
    {rule: "several entities, all: off until every one is on", buttons: {1: {targets: [HALL, LAMP]}}, inputs: {led_match: "all"}, states: {[LAMP]: 90}, shows: {1: ["Off", 15]}},
    {rule: "several entities, all: on once every one is on", buttons: {1: {targets: [HALL, LAMP]}}, inputs: {led_match: "all"}, states: {[HALL]: 30, [LAMP]: 90}, shows: {1: ["Green", 75]}},
    {rule: "LED watches are shown instead of Targets", buttons: {1: {...hall, watch: ["switch.fan"]}}, states: {[HALL]: 200}, shows: {1: ["Off", 15]}},
    {rule: "a cover that is open counts as on", buttons: {1: {watch: ["cover.garage"]}}, states: {"cover.garage": "open"}, shows: {1: ["Green", 75]}},
    {rule: "a lock that is unlocked counts as on", buttons: {1: {watch: ["lock.front"]}}, states: {"lock.front": "unlocked"}, shows: {1: ["Green", 75]}},
    {rule: "a player that is playing counts as on, one that is paused doesn't", buttons: {1: {watch: ["media_player.tv"]}, 2: {watch: ["media_player.radio"]}}, states: {"media_player.tv": "playing", "media_player.radio": "paused"}, shows: {1: ["Green", 75], 2: ["Off", 15]}},
    {rule: "a number above 0 counts as on, 0 doesn't", buttons: {1: {watch: ["sensor.power"]}, 2: {watch: ["sensor.idle"]}}, states: {"sensor.power": "3.5", "sensor.idle": "0"}, shows: {1: ["Green", 75], 2: ["Off", 15]}},
    {rule: "Room off shows the whole room: every button's Targets", buttons: {1: hall, 2: {mode: "room_off"}}, states: {[HALL]: 200}, shows: {2: ["Green", 75]}},
    {rule: "Room master shows the Room extras too", buttons: {1: hall, 2: {mode: "room_master"}}, inputs: {room_extra: [LAMP]}, states: {[LAMP]: 90}, shows: {1: ["Off", 15], 2: ["Green", 75]}},

    // a Scene
    {rule: "a Scene is Active while its lights are in their state and at their level", buttons: {1: scene}, states: {[HALL]: 102}, shows: {1: ["Green", 75]}},
    {rule: "a Scene stays Active within 2 points of its level", buttons: {1: scene}, states: {[HALL]: 107}, shows: {1: ["Green", 75]}},
    {rule: "a Scene is not Active more than 2 points off its level", buttons: {1: scene}, states: {[HALL]: 108}, shows: {1: ["Off", 15]}},
    {rule: "a Scene is not Active while a light is in another state", buttons: {1: scene}, states: {[HALL]: 102, [LAMP]: 90}, shows: {1: ["Off", 15]}},
    {rule: "a Scene's level in percent is read as that share of 255", buttons: {1: {mode: "scene", targets: [HALL], action: [{action: "scene.apply", data: {entities: {[HALL]: {state: "on", brightness_pct: 40}}}}]}}, states: {[HALL]: 104}, shows: {1: ["Green", 75]}},
    {rule: "a Scene's unquoted on and off are read as states", buttons: {1: {mode: "scene", targets: [HALL, LAMP], action: [{service: "scene.apply", data: {entities: {[HALL]: true, [LAMP]: false}}}]}}, states: {[HALL]: 30}, shows: {1: ["Green", 75]}},
    {rule: "a Scene with LED watches shows those, not the Scene", buttons: {1: {...scene, watch: ["switch.fan"]}}, states: {[HALL]: 102, "switch.fan": "on"}, shows: {1: ["Green", 75]}},

    // the Fault colour
    {rule: "Fault: a watched entity is unavailable", buttons: {1: hall}, states: {[HALL]: "unavailable"}, shows: {1: ["Red", 75]}},
    {rule: "Fault: a watched entity is unknown", buttons: {1: hall}, inputs: {fault_colour: "Magenta"}, states: {[HALL]: "unknown"}, shows: {1: ["Magenta", 75]}},
    {rule: "Fault: a watched entity is gone from Home Assistant", buttons: {1: {targets: [HALL, LAMP]}}, states: {[HALL]: 200, [LAMP]: null}, shows: {1: ["Red", 75]}},
    {rule: "Fault, Treat as off: the entity counts as off", buttons: {1: {targets: [HALL, LAMP]}}, inputs: {fault_colour: "Treat as off"}, states: {[HALL]: "unavailable"}, shows: {1: ["Off", 15]}},
    {rule: "Fault, Treat as off: the others still decide", buttons: {1: {targets: [HALL, LAMP]}}, inputs: {fault_colour: "Treat as off"}, states: {[HALL]: "unavailable", [LAMP]: 90}, shows: {1: ["Green", 75]}},
    {rule: "Fault: a Scene with no Tap action", buttons: {1: {mode: "scene", targets: [HALL]}}, states: {[HALL]: 102}, shows: {1: ["Red", 75]}},
    {rule: "Fault: a Scene whose Tap action is not one scene.apply", buttons: {1: {mode: "scene", targets: [HALL], action: [{action: "light.turn_on", target: {entity_id: HALL}}]}}, shows: {1: ["Red", 75]}},
    {rule: "Fault: a Scene that names other lights than its Targets", buttons: {1: {...scene, targets: [HALL]}}, states: {[HALL]: 102, [LAMP]: "off"}, shows: {1: ["Red", 75]}},
    {rule: "Fault: a Scene with a light that has no state", buttons: {1: {mode: "scene", targets: [HALL], action: [{action: "scene.apply", data: {entities: {[HALL]: {brightness: 102}}}}]}}, states: {[HALL]: 102}, shows: {1: ["Red", 75]}},
    {rule: "Fault: a Scene one of whose lights is unavailable", buttons: {1: scene}, states: {[HALL]: 102, [LAMP]: "unavailable"}, shows: {1: ["Red", 75]}},
    {rule: "Fault, Treat as off: a Scene whose set-up is wrong shows off", buttons: {1: {...scene, targets: [HALL]}}, inputs: {fault_colour: "Treat as off"}, states: {[HALL]: 102, [LAMP]: "off"}, shows: {1: ["Off", 15]}},

    // LED follow
    {rule: "LED follow: the ON brightness is the light's own", buttons: {1: hall}, inputs: {led_follow: true}, states: {[HALL]: 200}, shows: {1: ["Green", 78]}},
    {rule: "LED follow: the brightest of the lights that are on", buttons: {1: {targets: [HALL, LAMP, "light.desk"]}}, inputs: {led_follow: true}, states: {[HALL]: 51, [LAMP]: 128}, shows: {1: ["Green", 50]}},
    {rule: "LED follow: never below 5 %", buttons: {1: hall}, inputs: {led_follow: true}, states: {[HALL]: 3}, shows: {1: ["Green", 5]}},
    {rule: "LED follow: a switch counts as 100 %", buttons: {1: {targets: ["switch.fan"]}}, inputs: {led_follow: true, led_on_brightness: 40}, states: {"switch.fan": "on"}, shows: {1: ["Green", 100]}},
    {rule: "LED follow: a light with no brightness counts as 100 %", buttons: {1: hall}, inputs: {led_follow: true}, states: {[HALL]: "on"}, shows: {1: ["Green", 100]}},
    {rule: "LED follow: an LED that is off keeps Brightness when OFF", buttons: {1: {...hall, off: "Blue"}}, inputs: {led_follow: true}, shows: {1: ["Blue", 15]}},
    {rule: "LED follow: a light Night dim brought on at 10 % shows 10 %", buttons: {1: hall}, inputs: {led_follow: true, night_dim_when: NIGHT_MODE, night_dim_level: 10}, states: {[HALL]: 26, [NIGHT_MODE]: "on"}, shows: {1: ["Green", 10]}},
    {rule: "LED follow: the Fault colour stays at Brightness when ON", buttons: {1: {targets: [HALL, LAMP]}}, inputs: {led_follow: true}, states: {[HALL]: 51, [LAMP]: "unavailable"}, shows: {1: ["Red", 75]}},

    // the night look
    {rule: "night, by the clock: the night colour at the night brightness", buttons: {1: {...hall, night_on: "Blue"}}, inputs: nightOn, states: {[HALL]: 200}, time: LATE, shows: {1: ["Blue", 10]}},
    {rule: "night, by the clock: the night OFF colour", buttons: {1: {...hall, night_off: "Purple"}}, inputs: {...nightOn, night_brightness: 4}, time: LATE, shows: {1: ["Purple", 4]}},
    {rule: "by day the night colours wait", buttons: {1: {...hall, night_on: "Blue"}}, inputs: nightOn, states: {[HALL]: 200}, shows: {1: ["Green", 75]}},
    {rule: "night, with Use a night look off: the day look", buttons: {1: {...hall, night_on: "Blue"}}, inputs: {night_needs_dark: false}, states: {[HALL]: 200}, time: LATE, shows: {1: ["Green", 75]}},
    {rule: "night, the colour left same as day: the day colour at the day brightness", buttons: {1: hall, 2: {targets: [LAMP], night_off: "Purple"}}, inputs: nightOn, states: {[HALL]: 200}, time: LATE, shows: {1: ["Green", 75], 2: ["Purple", 10]}},
    {rule: "night, Night starts and Night ends set: inside them", buttons: {1: {...hall, night_on: "Blue"}}, inputs: {...nightOn, night_start: "13:00:00", night_end: "15:00:00"}, states: {[HALL]: 200}, time: "14:00:00", shows: {1: ["Blue", 10]}},
    {rule: "night, Night starts and Night ends set: outside them", buttons: {1: {...hall, night_on: "Blue"}}, inputs: {...nightOn, night_start: "13:00:00", night_end: "15:00:00"}, states: {[HALL]: 200}, time: LATE, shows: {1: ["Green", 75]}},
    {rule: "night follows an entity: night while it is on, whatever the clock says", buttons: {1: {...hall, night_on: "Blue"}}, inputs: {...nightOn, night_entity: NIGHT_MODE}, states: {[HALL]: 200, [NIGHT_MODE]: "on"}, shows: {1: ["Blue", 10]}},
    {rule: "night follows an entity: day while it is off, whatever the clock says", buttons: {1: {...hall, night_on: "Blue"}}, inputs: {...nightOn, night_entity: NIGHT_MODE}, states: {[HALL]: 200}, time: LATE, shows: {1: ["Green", 75]}},
    {rule: "night follows an entity: day while it is unavailable", buttons: {1: {...hall, night_on: "Blue"}}, inputs: {...nightOn, night_entity: NIGHT_MODE}, states: {[HALL]: 200, [NIGHT_MODE]: "unavailable"}, time: LATE, shows: {1: ["Green", 75]}},
    {rule: "night, Only once the room lights are off: the day look while one is on", buttons: {1: {...hall, night_on: "Blue", night_off: "Purple"}, 2: {targets: [LAMP], night_off: "Purple"}}, inputs: {night_enabled: true}, states: {[HALL]: 200}, time: LATE, shows: {1: ["Green", 75], 2: ["Off", 15]}},
    {rule: "night, Only once the room lights are off: the night look once all are off", buttons: {1: {...hall, night_off: "Purple"}, 2: {targets: [LAMP], night_off: "Purple"}}, inputs: {night_enabled: true}, time: LATE, shows: {1: ["Purple", 10], 2: ["Purple", 10]}},
    {rule: "night, Only once the room lights are off: the Room extras are room lights", buttons: {1: {...hall, night_off: "Purple"}}, inputs: {night_enabled: true, room_extra: [LAMP]}, states: {[LAMP]: 90}, time: LATE, shows: {1: ["Off", 15]}},
    {rule: "night, Room lights named: only they decide", buttons: {1: {...hall, night_on: "Blue"}}, inputs: {night_enabled: true, room_lights: [LAMP]}, states: {[HALL]: 200}, time: LATE, shows: {1: ["Blue", 10]}},
    {rule: "night, Room lights named: one of them on keeps the day look", buttons: {1: {...hall, night_off: "Purple"}}, inputs: {night_enabled: true, room_lights: [LAMP]}, states: {[LAMP]: 90}, time: LATE, shows: {1: ["Off", 15]}},
    {rule: "night, a watched switch that is on is no room light unless a Target", buttons: {1: {watch: ["switch.fan"], night_on: "Blue"}}, inputs: {night_enabled: true}, states: {"switch.fan": "on"}, time: LATE, shows: {1: ["Blue", 10]}},
    {rule: "night: a night colour wins over the Fault colour", buttons: {1: {...hall, night_off: "Purple"}}, inputs: nightOn, states: {[HALL]: "unavailable"}, time: LATE, shows: {1: ["Purple", 10]}},
    {rule: "night, same as day: the Fault colour still shows", buttons: {1: hall}, inputs: nightOn, states: {[HALL]: "unavailable"}, time: LATE, shows: {1: ["Red", 75]}},
    {rule: "night, same as day: LED follow still follows", buttons: {1: hall}, inputs: {...nightOn, led_follow: true}, states: {[HALL]: 26}, time: LATE, shows: {1: ["Green", 10]}},
    {rule: "night: a night colour is shown at the night brightness, LED follow or not", buttons: {1: {...hall, night_on: "Blue"}}, inputs: {...nightOn, led_follow: true, night_brightness: 7}, states: {[HALL]: 200}, time: LATE, shows: {1: ["Blue", 7]}},
    {rule: "night: a Scene's night colour while it is Active", buttons: {1: {...scene, night_on: "Amber"}}, inputs: nightOn, states: {[HALL]: 102}, time: LATE, shows: {1: ["Amber", 10]}},
];

/** A row's inputs as an automation has them (`b1_targets`, ...). */
function inputsOf(c: Case): Inputs {
    const inputs: Inputs = {c4_device: "device", ...c.inputs};
    for (const [n, button] of Object.entries(c.buttons)) for (const [k, v] of Object.entries(button)) inputs[`b${n}_${k}`] = v;
    return inputs;
}

/** The house as the preview reads it: as the render has it, every entity an input picks is there and off unless the row says otherwise. */
function statesOf(c: Case, inputs: Inputs): Record<string, EntityState> {
    const states: Record<string, EntityState> = {};
    for (const [key, value] of Object.entries(inputs))
        if (catalogue.inputs.get(key)?.selectorKind === "entity") for (const e of [value].flat()) if (typeof e === "string" && e) states[e] = {state: "off"};
    for (const [entity, spec] of Object.entries(c.states ?? {})) {
        if (spec === null) delete states[entity];
        else states[entity] = typeof spec === "number" ? {state: "on", attributes: {brightness: spec}} : typeof spec === "string" ? {state: spec} : spec;
    }
    return states;
}

/**
 * Whether c4_device takes it for night in the row's house, asked of the blueprint itself: a device with the row's
 * clock and Night follows, and one button whose night colour shows whenever it is night.
 */
function isNight(c: Case): boolean {
    const {night_start, night_end, night_entity} = c.inputs ?? {};
    const probe = c4Device({
        buttons: {1: {targets: ["light.probe"], night_off: "Blue"}},
        inputs: {
            night_enabled: true,
            night_needs_dark: false,
            ...Object.fromEntries(Object.entries({night_start, night_end, night_entity}).filter(([, v]) => v !== undefined)),
        },
        states: typeof night_entity === "string" && c.states?.[night_entity] !== undefined ? {[night_entity]: c.states[night_entity]} : {},
        ...(c.time ? {time: c.time} : {}),
    });
    return probe.on(reload()).led("button_1")?.color === "Blue";
}

/** The row as the preview draws it, by Button, and whether it is night. */
function preview(c: Case): {config: DeviceConfig; states: Record<string, EntityState>; night: boolean; looks: Look[]} {
    const inputs = inputsOf(c);
    const config = readConfig(inputs, catalogue);
    const states = statesOf(c, inputs);
    const night = isNight(c);
    const buttons = PROFILES[c.model ?? "C4-KP3-Z"].buttons.length;
    const looks = config.buttons.slice(0, buttons).map((b): Look => {
        const look = ledLook(b, config, states, night);
        return look && [look.colour, look.brightness];
    });
    return {config, states, night, looks};
}

describe("the LED preview draws what c4_device sends", () => {
    it.each(CASES)("$rule", (c) => {
        const sent = c4Device({model: c.model, buttons: c.buttons, inputs: c.inputs, states: c.states, ...(c.time ? {time: c.time} : {})}).on(reload());
        const {config, states, night, looks} = preview(c);
        const blueprint = looks.map((_, i): Look => {
            const led = sent.led(`button_${i + 1}`);
            return led ? [led.color, led.brightness] : null;
        });
        // the row is the case it says it is
        for (const [n, look] of Object.entries(c.shows)) expect(blueprint[Number(n) - 1], `Button ${n}, as c4_device sends it`).toEqual(look);
        // and the preview draws every LED as c4_device paints it
        expect(looks).toEqual(blueprint);
        // where Night follows names an entity, the preview reads night from it as c4_device does
        if (c.inputs?.night_entity) expect(nightFollows(config, states)).toBe(night);
        else expect(nightFollows(config, states)).toBeUndefined();
    });

    it("has a row for each state c4_device counts as on", () => {
        // the list is long: one row each would say little, so they are checked together, with one that is not on
        const on = ["on", "open", "opening", "closing", "unlocked", "unlocking", "playing", "buffering", "home", "heat", "cool", "heat_cool", "auto", "dry"];
        const more = [
            "fan_only",
            "armed_home",
            "armed_away",
            "armed_night",
            "armed_vacation",
            "armed_custom_bypass",
            "triggered",
            "pending",
            "arming",
            "cleaning",
        ];
        for (const state of [...on, ...more, "active", "idle", "closed", "locked", "not_home", "-1", "0.0"]) {
            const c: Case = {rule: state, buttons: {1: {watch: ["sensor.thing"]}}, states: {"sensor.thing": state}, shows: {}};
            const led = c4Device({buttons: c.buttons, states: c.states}).on(reload()).led("button_1");
            expect(preview(c).looks[0], state).toEqual([led?.color, led?.brightness]);
        }
    });
});

describe("a KC120277's backlight is drawn as c4_device sets it", () => {
    // the backlight entity reads 50, so c4_device writes whichever level it wants
    const kc = (inputs: Record<string, unknown>, states: Record<string, StateSpec>, time?: string): Case => ({
        rule: "",
        model: "C4-KC120277",
        buttons: {1: hall},
        inputs: {night_enabled: true, night_backlight: true, night_backlight_level: 5, day_backlight_level: 80, ...inputs},
        states,
        ...(time ? {time} : {}),
        shows: {},
    });
    it.each([
        ["by day: the day level", kc({}, {}), 80],
        ["at night: the night level", kc({}, {}, LATE), 5],
        ["at night with a room light on: the day level, as the night look waits", kc({}, {[HALL]: 200}, LATE), 80],
        ["while the entity Night follows names is on: the night level", kc({night_entity: NIGHT_MODE}, {[NIGHT_MODE]: "on"}), 5],
    ] as [string, Case, number][])("%s", (_name, c, level) => {
        const sent = c4Device({model: c.model, buttons: c.buttons, inputs: c.inputs, states: c.states, backlight: 50, ...(c.time ? {time: c.time} : {})}).on(
            reload(),
        );
        expect(sent.numbers).toEqual([{entity_id: BACKLIGHT, value: level}]);
        const {config, states, night} = preview(c);
        expect(backlightOf("C4-KC120277", config, states, night)).toBe(level);
    });
});
