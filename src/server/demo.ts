/**
 * A made-up house for the demo (`npm run demo`) and the tests: the 35 anonymized c4_device automations of
 * test/fixtures, each on a device of the model its inputs suggest, plus one device of every other model without an
 * automation, and one without its events entity; two remotes, an SR260 set up with c4_remote and an SR250 still on
 * the older remote blueprints; and three LED alerts (c4_kp_led_notify), one of them shared by two devices. A few other
 * automations use its devices as a house's do: written-out holds on Keypad 1 and Dimmer 20 (whose c4_device holds are
 * off), an APD120's LED look and an activity timer. For the devices' health: every third device has Zigbee2MQTT's
 * last_seen and linkquality sensors enabled (the others have them disabled, as Zigbee2MQTT leaves them), the remotes
 * report their battery, one dimmer is offline and a third remote's battery is low. For the drawings: two alerts are
 * showing (the washer's steady on Dimmer 2, the garage door's pulsing on Dimmer 20), Dimmer 23's top button is a Scene
 * whose set-up is wrong (the Fault colour), and Dimmer 19's LEDs follow its light's brightness, with its night from the
 * house's Night Mode and Night dim (DEMO_SET_UPS). For Getting started: every device is on the first Zigbee2MQTT
 * instance (z2m-demo.ts), whose control4-z2m is an older one, which is why one device has no events entity. For copying
 * a set-up: three more keypads with the keycaps Keypad 1 has, two set up a little and one not at all (LIKE_KEYPAD_1).
 * Names, areas and states are invented.
 */

import type {Appearance} from "../model/appearance";
import type {Inputs} from "../model/device-config";
import type {EntityState} from "../model/led-preview";
import type {OtherAutomation} from "../model/other-automations";
import type {C4Automation, DeviceEntry, EntityEntry, HaSnapshot, RemoteAutomation} from "./inventory";
import {GENERIC_MODEL} from "./unsupported";

const AREAS = ["Entry", "Kitchen", "Living room", "Hall", "Bedroom 1", "Bedroom 2", "Bath 1", "Bath 2", "Garage", "Office", "Stairs", "Basement"];

const MODEL_NAMES: Record<string, string> = {
    "C4-DIM1-Z": "Control4 In-wall dimmer",
    "C4-APD120": "Control4 Adaptive phase dimmer",
    "C4-FPD120": "Control4 Forward phase dimmer",
    "C4-SW120277": "Control4 Switch",
    "C4-FS1-Z": "Control4 Fireplace switch",
    "C4-KP2-Z": "Control4 2-button keypad",
    "C4-KP3-Z": "Control4 3-button keypad",
    "C4-KP6-Z": "Control4 6-button keypad",
    "C4-KC120277": "Control4 Configurable keypad",
    "C4-4SF120": "Control4 Fan controller",
    "LOZ-5S1-W": "Control4 Switched outlet",
    "LOZ-5D1-W": "Control4 Dimmable outlet",
    "C4-V-ROSW120": "Control4 Switched receptacle",
    "C4-KD120": "Control4 Keypad dimmer",
    // no real model: one Studio has no profile for, which Test this device tests
    "C4-KX120": "Keypad dimmer (untested)",
    "C4-SR250B": "Control4 47-key remote with LCD",
    "C4-SR260": "Control4 50-key remote with LCD",
    [GENERIC_MODEL]: "Control4 Zigbee device (model not yet known)",
};

/**
 * What the demo house sets up besides the fixtures, by device number: a Scene that names a light its Targets don't
 * (c4_device shows the Fault colour), and a dimmer whose LEDs follow its light's brightness, whose night is the house's
 * Night Mode, and whose lights Night dim brings on low.
 */
const DEMO_SET_UPS: Record<number, Inputs> = {
    19: {led_follow: true, night_entity: "input_boolean.night_mode", night_dim_when: "input_boolean.night_mode", night_dim_level: 10},
    23: {
        b1_mode: "scene",
        b1_action: [{action: "scene.apply", data: {entities: {"light.light_40": {state: "on", brightness_pct: 60}, "light.reading_lamp": "on"}}}],
    },
};

/** Keypad 1's keycaps: five, numbered by keycap. */
const KEYPAD_1_KEYCAPS = {button_layout: "1, 2, 3, 4, 5", button_numbering: "fitted"};
/**
 * The demo's device Studio can't set up yet but can test (Test this device): a made-up model, as every real one with
 * buttons can be set up, that is a KD120 in all but name, numbered by slot (its big button at position 1, three small
 * ones at 4, 5 and 6). It answers the test's questions
 * and presses its buttons when asked (demo-test-device.ts).
 */
export const DEMO_UNKNOWN_MODEL = "C4-KX120";
const DEMO_UNKNOWN_NAME = "Keypad by the door";
const DEMO_UNKNOWN_OPTIONS = {button_layout: "1, 4, 5, 6", button_numbering: "slots"};
/** The demo's KD120: a triple-height button over three single ones, numbered by keycap (issue #104's). */
const DEMO_KD120_OPTIONS = {button_layout: "1, 4, 5, 6", button_numbering: "fitted"};

/**
 * Three more keypads fitted as Keypad 1 is, so its set-up can be copied onto them: by name, each one's automation's
 * inputs, or null for one not set up yet.
 */
const LIKE_KEYPAD_1: Record<string, Inputs | null> = {
    "Keypad 36": {b1_targets: ["light.light_1"], b2_targets: ["light.light_2", "light.light_3"], b5_mode: "room_off"},
    "Keypad 37": {b1_targets: ["light.light_6"], b3_targets: ["light.light_4"], b3_on: "Blue"},
    "Keypad 38": null,
};

/** A stable pseudo-random number in [0, 1) for a text. */
function rand(text: string): number {
    let h = 2166136261;
    for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return ((h >>> 0) % 10_000) / 10_000;
}

const titled = (e: string) => {
    const [domain, object] = e.split(".");
    return object.replace(/^([a-z]+)_(\d+)$/, (_, w: string, n: string) => `${w[0].toUpperCase()}${w.slice(1).replace(/_/g, " ")} ${n}`) || domain;
};

/** A setting as the demo has it: its Zigbee2MQTT property, its name, its state, and a select's options or a number's range. */
type DemoSetting = [key: string, name: string, state: string, attributes: Record<string, unknown>];

const COLOURS = ["off", "white", "warm_white", "red", "orange", "amber", "yellow", "lime", "green", "teal", "cyan", "blue", "purple", "magenta", "pink"];
const settingRange = (min: number, max: number, step: number, unit: string) => ({min, max, step, mode: "auto", unit_of_measurement: unit});
const PCT = settingRange(0, 100, 1, "%");

/** A dimmer's own: its fades, levels, ramps and cold start. */
const DIMMING: DemoSetting[] = [
    ["on_transition", "Turn-on fade", "0.5", settingRange(0, 60, 0.1, "s")],
    ["off_transition", "Turn-off fade", "0.5", settingRange(0, 60, 0.1, "s")],
    ["min_brightness", "Min brightness", "10", PCT],
    ["max_brightness", "Max brightness", "100", PCT],
    ["default_on_brightness", "Default on brightness", "100", PCT],
    ["hold_ramp_up", "Hold ramp up", "5000", settingRange(0, 10_000, 100, "ms")],
    ["hold_ramp_down", "Hold ramp down", "5000", settingRange(0, 10_000, 100, "ms")],
    ["cold_start_level", "Cold start level", "0", PCT],
    ["cold_start_time", "Cold start time", "0", settingRange(0, 10_000, 100, "ms")],
];
/** A paddle's two LEDs: their on and off colours, and their modes where the model has them. */
const paddleLeds = (modes: boolean): DemoSetting[] =>
    (["Top", "Bottom"] as const).flatMap((half): DemoSetting[] => {
        const h = half.toLowerCase();
        return [
            [`led_${h}_on_color`, `${half} LED on colour`, "white", {options: COLOURS}],
            [`led_${h}_off_color`, `${half} LED off colour`, "off", {options: COLOURS}],
            ...(modes ? [[`led_${h}_mode`, `${half} LED mode`, "follow_load", {options: ["programmed", "follow_load", "push_release"]}] as DemoSetting] : []),
        ];
    });
const ledLevels = (transition: boolean): DemoSetting[] => [
    ["led_brightness", "LED brightness", "15", settingRange(1, 100, 1, "%")],
    ...(transition ? [["led_transition", "LED transition", "0", settingRange(0, 10, 0.5, "s")] as DemoSetting] : []),
];
const MULTICLICK: DemoSetting[] = [417, 1000, 1667].map((ms, i) => [
    `multiclick_time_${i + 1}`,
    `Multi-click time ${i + 1}`,
    String(ms),
    settingRange(50, 5000, 10, "ms"),
]);
const TX_POWER: DemoSetting = ["tx_power", "TX power", "0", settingRange(-8, 2, 1, "dBm")];
const BEHAVIOUR: DemoSetting[] = [
    ["top_button_behaviour", "Top button behaviour", "load_on", {options: ["load_on", "load_off", "toggle", "momentary", "event_only"]}],
    ["bottom_button_behaviour", "Bottom button behaviour", "load_off", {options: ["load_on", "load_off", "toggle", "momentary", "event_only"]}],
];
const PADDLE_LOCAL_CONTROL: DemoSetting = ["paddle_local_control", "Paddle controls local load", "on", {}];
/** A keypad's LEDs, by button: an idle and a pressed colour each (a KC120277's also a mode). */
const keypadLeds = (n: number, kc: boolean): DemoSetting[] =>
    Array.from({length: n}, (_, i): DemoSetting[] => {
        const k = kc ? `led_${i + 1}` : `button_${i + 1}`;
        const label = kc ? `LED ${i + 1}` : `Button ${i + 1}`;
        return [
            [`${k}_idle_color`, `${label} idle colour`, "off", {options: COLOURS}],
            [`${k}_pressed_color`, `${label} pressed colour`, "white", {options: COLOURS}],
            ...(kc ? [[`${k}_mode`, `${label} mode`, "programmed", {options: ["programmed", "follow_load", "push_release"]}] as DemoSetting] : []),
        ];
    }).flat();

/**
 * A model's own settings, as a real one has them in Home Assistant (control4-z2m's set keys, with the ranges and
 * options Zigbee2MQTT gives): a switch for "Paddle controls local load", selects for options, numbers for the rest.
 */
function demoSettings(model: string): DemoSetting[] {
    switch (model) {
        case "C4-DIM1-Z":
            return [...DIMMING, PADDLE_LOCAL_CONTROL, ...paddleLeds(false), ...ledLevels(false)];
        case "C4-APD120":
        case "C4-FPD120":
            return [...DIMMING, ...BEHAVIOUR, ...paddleLeds(true), ...ledLevels(true), ...MULTICLICK, TX_POWER];
        case "C4-SW120277":
            return [PADDLE_LOCAL_CONTROL, ...BEHAVIOUR, ...paddleLeds(true), ...ledLevels(true), ...MULTICLICK, TX_POWER];
        case "C4-KC120277":
            return [
                ...ledLevels(true),
                ...keypadLeds(7, true),
                ["backlight_color", "Backlight colour", "blue", {options: COLOURS}],
                ["backlight_brightness", "Backlight brightness", "100", PCT],
                ...MULTICLICK,
                TX_POWER,
            ];
        case "C4-KD120":
            return [
                ...DIMMING,
                // its big button toggles the load, as every button does from the factory; the others only send their taps
                ...[1, 4, 5, 6].map(
                    (p): DemoSetting => [
                        `button_position_${p}_behaviour`,
                        `Position ${p} button behaviour`,
                        p === 1 ? "toggle" : "event_only",
                        {options: ["load_on", "load_off", "toggle", "momentary", "event_only"]},
                    ],
                ),
                ...ledLevels(true),
                ...keypadLeds(6, true),
                ["backlight_color", "Backlight colour", "blue", {options: COLOURS}],
                ["backlight_brightness", "Backlight brightness", "100", PCT],
                ...MULTICLICK,
                TX_POWER,
            ];
        case "C4-KP2-Z":
            return [...ledLevels(true), ...keypadLeds(2, false)];
        case "C4-KP3-Z":
            return [...ledLevels(true), ...keypadLeds(3, false)];
        case "C4-KP6-Z":
            return [...ledLevels(true), ...keypadLeds(6, false)];
        default:
            return [];
    }
}

/** The demo house, from the fixture automations' inputs. `now` is the time its devices were last seen before. */
export function demoSnapshot(fixtures: Inputs[], now = Date.now()): HaSnapshot {
    const devices: DeviceEntry[] = [];
    const entities: EntityEntry[] = [];
    const states: Record<string, EntityState> = {};
    const automations: C4Automation[] = [];
    let n = 0;
    const addDevice = (model: string, name: string, events = true): DeviceEntry => {
        n++;
        const ieee = `0x000fff00${n.toString(16).padStart(8, "0")}`;
        const id = `${n.toString(16).padStart(32, "0")}`;
        const d: DeviceEntry = {
            id,
            name,
            name_by_user: null,
            model: MODEL_NAMES[model],
            model_id: model,
            manufacturer: "Control4",
            area_id: `area_${(n * 7) % AREAS.length}`,
            identifiers: [["mqtt", `zigbee2mqtt_${ieee}`]],
        };
        devices.push(d);
        if (events) {
            const entity_id = `event.${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_control4_events`;
            entities.push({entity_id, device_id: id, unique_id: `${ieee}_control4_event`, platform: "mqtt", disabled_by: null});
            states[entity_id] = {state: "unknown", attributes: {friendly_name: `${name} Control4 events`}};
        }
        // the load it drives itself (a keypad drives none, but for a KD120), and a dimmer's "paddle controls local load" setting, which
        // Zigbee2MQTT exposes as a switch: a setting, not a load
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
        const own: [string, string][] =
            model === "C4-4SF120"
                ? [[`fan.${slug}`, name]]
                : model === "LOZ-5S1-W"
                  ? [
                        [`switch.${slug}_1`, `${name} 1`],
                        [`switch.${slug}_2`, `${name} 2`],
                    ]
                  : model === "LOZ-5D1-W"
                    ? [
                          [`light.${slug}_1`, `${name} 1`],
                          [`light.${slug}_2`, `${name} 2`],
                      ]
                    : model === "C4-SW120277" || model === "C4-FS1-Z" || model === "C4-V-ROSW120"
                      ? [[`switch.${slug}`, name]]
                      : (/^C4-(K|SR)/.test(model) && model !== DEMO_UNKNOWN_MODEL && model !== "C4-KD120") || model === GENERIC_MODEL
                        ? []
                        : [[`light.${slug}`, name]];
        for (const [entity_id, friendly] of own) {
            entities.push({entity_id, device_id: id, unique_id: `${ieee}_${entity_id}`, platform: "mqtt", disabled_by: null, entity_category: null});
            const r = rand(entity_id);
            const on = r < 0.4;
            states[entity_id] = {
                state: on ? "on" : "off",
                attributes: {friendly_name: friendly, ...(on && entity_id.startsWith("light.") ? {brightness: Math.round(30 + r * 500) % 256} : {})},
            };
        }
        // its own settings, as Zigbee2MQTT exposes them for its model: a DIM1-Z's "Paddle controls local load" is on
        // until an automation with Targets turns it off below; an APD120's or SW120277's halves load_on / load_off
        for (const [key, label, state, attributes] of demoSettings(model)) {
            const domain = attributes.options ? "select" : key === "paddle_local_control" ? "switch" : "number";
            const entity_id = `${domain}.${slug}_${key}`;
            entities.push({
                entity_id,
                device_id: id,
                unique_id: `${ieee}_${domain === "switch" ? "switch_" : ""}${key}_zigbee2mqtt`,
                platform: "mqtt",
                disabled_by: null,
                entity_category: "config",
                original_name: label,
            });
            states[entity_id] = {state, attributes: {...attributes, friendly_name: `${name} ${label}`}};
        }
        // when Zigbee2MQTT last heard from it, and how well: sensors it makes disabled, which one device in three and the
        // remotes have enabled
        const seen = n % 3 === 0 || /^C4-SR/.test(model);
        const readings: [string, string, string, Record<string, unknown>][] = [
            ["last_seen", "Last seen", new Date(now - Math.round(rand(`${name} seen`) * 90) * 60_000).toISOString(), {device_class: "timestamp"}],
            ["linkquality", "Linkquality", String(40 + Math.round(rand(`${name} lqi`) * 200)), {unit_of_measurement: "lqi", state_class: "measurement"}],
        ];
        for (const [key, label, state, attributes] of readings) {
            const entity_id = `sensor.${slug}_${key}`;
            entities.push({
                entity_id,
                device_id: id,
                unique_id: `${ieee}_${key}_zigbee2mqtt`,
                platform: "mqtt",
                disabled_by: seen ? null : "integration",
                entity_category: "diagnostic",
                original_name: label,
            });
            // a disabled entity has no state
            if (seen) states[entity_id] = {state, attributes: {...attributes, friendly_name: `${name} ${label}`}};
        }
        return d;
    };
    fixtures.forEach((inputs, i) => {
        const keys = Object.keys(inputs);
        const model = keys.some((k) => /^b[3-6]_/.test(k)) ? "C4-KC120277" : i === 13 ? "C4-APD120" : "C4-DIM1-Z";
        const name = model === "C4-KC120277" ? `Keypad ${i + 1}` : `Dimmer ${i + 1}`;
        const d = addDevice(model, name);
        // a dimmer whose paddles have Targets is a pseudo 3-way or a keypad, as in the house: local control off, and
        // its load (smart bulbs, or nothing) kept on
        if (model === "C4-DIM1-Z" && keys.some((k) => /^b[12]_targets$/.test(k) && (inputs[k] as unknown[]).length)) {
            const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
            states[`switch.${slug}_paddle_local_control`].state = "off";
            states[`light.${slug}`] = {state: "on", attributes: {friendly_name: name, brightness: 255}};
        }
        automations.push({
            id: `c4_device_demo_${i + 1}`,
            entity_id: `automation.demo_${i + 1}`,
            alias: name,
            enabled: true,
            path: "control4/c4_device.yaml",
            inputs: {...inputs, ...DEMO_SET_UPS[i + 1], c4_device: d.id},
        });
    });
    for (const model of ["C4-KP6-Z", "C4-KP3-Z", "C4-4SF120", "LOZ-5S1-W", "C4-SW120277", "C4-FS1-Z"])
        addDevice(model, `New ${MODEL_NAMES[model].replace("Control4 ", "")}`);
    addDevice("C4-DIM1-Z", "Old extension dimmer", false);

    // Two remotes, with their screens' text entities as control4-z2m exposes them (only an SR260 has a text colour),
    // and the players they drive: an SR260 set up with c4_remote, an SR250 still on the older remote blueprints.
    const remoteAutomations: RemoteAutomation[] = [];
    const addRemote = (
        model: "C4-SR250B" | "C4-SR260",
        name: string,
        area: number,
        screen: {room: string; source: string; color?: string},
        battery: number,
    ) => {
        const d = addDevice(model, name);
        d.area_id = `area_${area}`;
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
        const ieee = d.identifiers[0][1].slice("zigbee2mqtt_".length);
        const texts: [string, string, string][] = [
            ["room_name", "LCD room", screen.room],
            ["active_source", "LCD source", screen.source],
            ...(screen.color ? [["color", "Text colour", screen.color] as [string, string, string]] : []),
        ];
        for (const [key, label, state] of texts) {
            const entity_id = `text.${slug}_${key}`;
            entities.push({entity_id, device_id: d.id, unique_id: `${ieee}_${key}`, platform: "mqtt", disabled_by: null, entity_category: "config"});
            states[entity_id] = {state, attributes: {friendly_name: `${name} ${label}`}};
        }
        // a remote runs on batteries, and reports how full they are
        entities.push({
            entity_id: `sensor.${slug}_battery`,
            device_id: d.id,
            unique_id: `${ieee}_battery_zigbee2mqtt`,
            platform: "mqtt",
            disabled_by: null,
            entity_category: "diagnostic",
        });
        states[`sensor.${slug}_battery`] = {
            state: String(battery),
            attributes: {device_class: "battery", unit_of_measurement: "%", state_class: "measurement", friendly_name: `${name} Battery`},
        };
        return d;
    };
    const remoteAutomation = (blueprint: RemoteAutomation["blueprint"], id: string, alias: string, inputs: Inputs) =>
        remoteAutomations.push({id, entity_id: `automation.${id}`, alias, enabled: true, path: `control4/${blueprint}.yaml`, inputs, blueprint});
    const box = "media_player.living_room_tv_box";
    const tv = "media_player.bedroom_tv";
    const sr260 = addRemote("C4-SR260", "Living room remote", 2, {room: "Living room", source: "YouTube", color: "#00ff00"}, 84);
    remoteAutomation("c4_remote", "c4_remote_living_room_remote", "Living room remote", {
        remote: sr260.id,
        preset: "apple_tv",
        remote_target: "remote.living_room_tv_box",
        volume_target: box,
        watch_action: [{action: "media_player.turn_on", target: {entity_id: box}}],
        room_off_action: [{action: "media_player.turn_off", target: {entity_id: box}}],
        screen_player: box,
        dark_entity: "binary_sensor.dark_inside",
        alert_entities: ["lock.front_door"],
        menu_1_key: "list",
        menu_1_title: "Lights",
        menu_1_kind: "entities",
        menu_1_entities: ["light.light_1", "light.light_2", "scene.dinner"],
    });
    const sr250 = addRemote("C4-SR250B", "Bedroom remote", 4, {room: "Bedroom 1", source: ""}, 61);
    remoteAutomation("c4_sr250_media_player", "bedroom_remote_tv", "Bedroom remote: TV", {
        remote: sr250.id,
        nav_remote: "remote.bedroom_tv",
        transport_player: tv,
        volume_player: tv,
    });
    remoteAutomation("c4_sr250_menu", "bedroom_remote_menus", "Bedroom remote: menus", {remote: sr250.id, watch_player: tv});
    remoteAutomation("c4_sr250_room_display", "bedroom_remote_room", "Bedroom remote: room", {remote: sr250.id});
    // A device in trouble of each kind, added last so the devices before keep their ids: a remote not set up yet whose
    // battery is low, and a dimmer that is off the network. With Zigbee2MQTT's availability on, Home Assistant has every
    // entity Zigbee2MQTT made for an offline device as unavailable; its Control4 events entity stays as it was.
    addRemote("C4-SR260", "Office remote", 9, {room: "Office", source: ""}, 12);
    const unplugged = addDevice("C4-DIM1-Z", "Unplugged dimmer");
    for (const e of entities) {
        if (e.device_id !== unplugged.id || e.unique_id.endsWith("_control4_event")) continue;
        // it had its last_seen and linkquality enabled, to find out why it drops off: they are unavailable with the rest
        e.disabled_by = null;
        states[e.entity_id] = {
            state: "unavailable",
            attributes: {friendly_name: states[e.entity_id]?.attributes?.friendly_name ?? `${unplugged.name} ${e.original_name}`},
        };
    }
    // the keypads fitted as Keypad 1 is, after every other device so those keep their ids
    Object.entries(LIKE_KEYPAD_1).forEach(([name, inputs], i) => {
        const d = addDevice("C4-KC120277", name);
        const number = fixtures.length + i + 1;
        if (inputs)
            automations.push({
                id: `c4_device_demo_${number}`,
                entity_id: `automation.demo_${number}`,
                alias: name,
                enabled: true,
                path: "control4/c4_device.yaml",
                inputs: {...inputs, c4_device: d.id},
            });
    });
    // the models added since, after every other device so those keep their ids: a KP2-Z, not set up
    addDevice("C4-KP2-Z", `New ${MODEL_NAMES["C4-KP2-Z"].replace("Control4 ", "")}`);
    // a device that has just joined: until its check-in names its model, control4-z2m gives it its generic one, no events
    // entity, and an empty "Reported model" reading (src/server/unsupported.ts)
    const joined = addDevice(GENERIC_MODEL, "Just joined", false);
    entities.push({
        entity_id: "sensor.just_joined_reported_model",
        device_id: joined.id,
        unique_id: `${joined.identifiers[0][1].replace("zigbee2mqtt_", "")}_reported_model_zigbee2mqtt`,
        platform: "mqtt",
        disabled_by: null,
        entity_category: "diagnostic",
    });
    states["sensor.just_joined_reported_model"] = {state: "unknown", attributes: {friendly_name: "Just joined Reported model"}};
    // the models added after it, last so every other device keeps its id, none set up: an FPD120, a 5D1-W, a V-ROSW120
    for (const model of ["C4-FPD120", "LOZ-5D1-W", "C4-V-ROSW120"]) addDevice(model, `New ${MODEL_NAMES[model].replace("Control4 ", "")}`);
    // and after those, a model Studio can't set up yet but can test
    addDevice(DEMO_UNKNOWN_MODEL, DEMO_UNKNOWN_NAME);
    // and a KD120, added when Studio could set one up
    addDevice("C4-KD120", `New ${MODEL_NAMES["C4-KD120"].replace("Control4 ", "")}`);
    for (const [e, name, state, attributes] of [
        [box, "Living room TV box", "playing", {app_name: "YouTube", supported_features: 1 | 4 | 8 | 16 | 32 | 256 | 4096 | 16384}],
        ["remote.living_room_tv_box", "Living room TV box", "on", {}],
        [tv, "Bedroom TV", "off", {supported_features: 4 | 8 | 128 | 256}],
        ["remote.bedroom_tv", "Bedroom TV", "off", {}],
        ["binary_sensor.dark_inside", "Dark inside", "off", {}],
        ["lock.front_door", "Front door", "locked", {}],
    ] as [string, string, string, Record<string, unknown>][])
        states[e] = {state, attributes: {friendly_name: name, ...attributes}};

    // LED alerts as a house has them: a dimmer's bottom LED pulsing while the garage door is open (it is), a door left
    // unlocked on two devices (dimmer at night), and a washer that blinks first, then holds its colour until it is dealt
    // with (it hasn't been).
    const idOf = (name: string) => devices.find((d) => d.name === name)?.id ?? "";
    const ledAlert = (id: string, alias: string, input: Inputs): C4Automation => ({
        id,
        entity_id: `automation.${id}`,
        alias,
        enabled: true,
        path: "control4/c4_kp_led_notify.yaml",
        inputs: input,
    });
    const ledAlerts: C4Automation[] = [
        ledAlert("c4_led_alert_garage_door_open", "Garage door open", {
            keypads: [idOf("Dimmer 20")],
            watch_entities: ["binary_sensor.garage_door"],
            buttons: "2",
            effect: "pulse",
            color: "red",
            speed: 150,
            brightness: 60,
            priority: 30,
        }),
        ledAlert("c4_led_alert_front_door_unlocked", "Front door unlocked", {
            keypads: [idOf("Dimmer 12"), idOf("Keypad 1")],
            watch_entities: ["lock.front_door"],
            trigger_to: "unlocked",
            buttons: "button_2",
            effect: "solid",
            color: "amber",
            brightness: 60,
            night_brightness: 15,
            night_entity: "input_boolean.night_mode",
            priority: 30,
        }),
        ledAlert("c4_led_alert_washer_finished", "Washer finished", {
            keypads: [idOf("Dimmer 2")],
            watch_entities: ["binary_sensor.washer_finished"],
            buttons: "2",
            effect: "solid",
            color: "orange",
            speed: 400,
            lead_in: 6,
            brightness: 70,
            night_brightness: 15,
            night_entity: "input_boolean.night_mode",
            priority: 20,
        }),
    ];
    for (const [e, name, state] of [
        ["binary_sensor.garage_door", "Garage door", "on"],
        ["binary_sensor.washer_finished", "Washer finished", "on"],
        ["input_boolean.night_mode", "Night mode", "off"],
    ])
        states[e] = {state, attributes: {friendly_name: name}};

    // States for every entity the automations name: lights at a level, the rest on or off.
    for (const a of automations)
        for (const m of JSON.stringify(a.inputs).matchAll(/\b(light|switch|fan|input_boolean|select|script|timer|input_number)\.[a-z0-9_]+\b/g)) {
            const e = m[0];
            // a service in an action (light.turn_on, timer.cancel, ...) is not an entity
            if (states[e] || /\.(turn_on|turn_off|toggle|increase_speed|decrease_speed|cancel|start|apply|reload)$/.test(e)) continue;
            const r = rand(e);
            const on = r < 0.45;
            states[e] = {
                state: e.startsWith("select.") ? "Green" : e.startsWith("input_number.") ? String(Math.round(r * 100)) : on ? "on" : "off",
                attributes: {friendly_name: titled(e), ...(e.startsWith("light.") && on ? {brightness: Math.round(40 + r * 400) % 256} : {})},
            };
        }
    // Dimmer 19's light is on low, as Night dim brings it on, so its LEDs (LED follow) show that level
    states["light.light_36"] = {state: "on", attributes: {friendly_name: titled("light.light_36"), brightness: 64}};
    states["light.reading_lamp"] = {state: "off", attributes: {friendly_name: "Reading lamp"}};
    for (const a of [...automations, ...remoteAutomations, ...ledAlerts])
        states[a.entity_id ?? ""] = {state: "on", attributes: {friendly_name: a.alias, id: a.id}};
    // Scripts and scenes for the editor's pickers.
    for (const [e, name] of [
        ["script.goodnight", "Goodnight"],
        ["script.movie_time", "Movie time"],
        ["scene.dinner", "Dinner"],
        ["scene.bright", "Bright"],
    ])
        states[e] = {state: "off", attributes: {friendly_name: name}};
    const others = demoOthers();
    for (const a of others) states[a.entityId] = {state: a.enabled ? "on" : "off", attributes: {friendly_name: a.alias, id: a.id}};
    return {
        devices,
        areas: AREAS.map((name, i) => ({area_id: `area_${i}`, name})),
        entities,
        states,
        automations,
        remoteAutomations,
        ledAlerts,
        automationIds: [...automations, ...remoteAutomations, ...ledAlerts, ...others].flatMap((a) => (a.id ? [a.id] : [])),
        others,
        // every device is on the first Zigbee2MQTT instance (z2m-demo.ts); the first keypad's keycaps are set (five, the
        // last double height), and those of the keypads fitted like it; the others' are not
        z2m: Object.fromEntries(
            devices.map((d) => {
                const ieee = d.identifiers[0][1].slice("zigbee2mqtt_".length);
                const options =
                    d.name === "Keypad 1" || (d.name ?? "") in LIKE_KEYPAD_1
                        ? KEYPAD_1_KEYCAPS
                        : d.model_id === DEMO_UNKNOWN_MODEL
                          ? DEMO_UNKNOWN_OPTIONS
                          : d.model_id === "C4-KD120"
                            ? DEMO_KD120_OPTIONS
                            : {};
                return [ieee, {base: "zigbee2mqtt", options}];
            }),
        ),
    };
}

/** The demo device numbered `n` (in the order demoSnapshot adds them): its device id and IEEE. */
const demoDevice = (n: number) => ({id: n.toString(16).padStart(32, "0"), ieee: `0x000fff00${n.toString(16).padStart(8, "0")}`});

/** A written-out automation that hears one device's holds on control4-z2m's shared topic, as a house writes one. */
function holdAutomation(id: string, alias: string, ieee: string, slots: Record<string, unknown>, actions: unknown[]): OtherAutomation {
    return {
        id,
        entityId: `automation.${id}`,
        alias,
        enabled: true,
        config: {
            id,
            alias,
            triggers: [{trigger: "mqtt", topic: "control4/event"}],
            conditions: [
                {
                    condition: "template",
                    value_template: `{{ trigger.payload_json.get('ieee') == '${ieee}' and trigger.payload_json.get('command') in ['remote_button_long_press', 'remote_button_long_release'] }}`,
                },
            ],
            actions: [
                {variables: {slots, evt: "{{ trigger.payload_json }}"}},
                {condition: "template", value_template: "{{ evt.get('button') in slots }}"},
                ...actions,
            ],
            mode: "restart",
        },
    };
}

/** The demo house's other automations. Keypad 9, which the README's screenshots show, has none. */
function demoOthers(): OtherAutomation[] {
    const keypad1 = demoDevice(1);
    const dimmer20 = demoDevice(20);
    return [
        holdAutomation(
            "keypad_1_hold_to_dim",
            "Keypad 1 hold to dim",
            keypad1.ieee,
            {
                button_1: ["light.light_1"],
                button_2: ["light.light_2", "light.light_3"],
                button_4: ["light.light_6"],
                button_5: ["light.light_1", "light.light_2"],
            },
            [{action: "mqtt.publish", data: {topic: "zigbee2mqtt/group_1/set", payload: '{"brightness_move": 70}'}}],
        ),
        holdAutomation("dimmer_20_fan_hold", "Dimmer 20 hold for fan speed", dimmer20.ieee, {button_1: "up", button_2: "down"}, [
            {action: "fan.increase_speed", target: {entity_id: "fan.fan_1"}},
        ]),
        {
            // the APD120's LED colours by day and night, written out before its c4_device automation watched its light
            id: "dimmer_14_led_look",
            entityId: "automation.dimmer_14_led_look",
            alias: "Dimmer 14 LED look",
            enabled: true,
            config: {
                id: "dimmer_14_led_look",
                alias: "Dimmer 14 LED look",
                triggers: [{trigger: "state", entity_id: "light.dimmer_14"}],
                actions: [
                    {
                        action: "mqtt.publish",
                        data: {
                            topic: `control4/${demoDevice(14).ieee}/set`,
                            payload:
                                '{"led_status": {"buttons": "button_1,button_2", "color": "{{ \'Cyan\' if is_state(\'light.dimmer_14\', \'on\') else \'Magenta\' }}"}}',
                        },
                    },
                ],
            },
        },
        {
            id: "downstairs_activity",
            entityId: "automation.downstairs_activity",
            alias: "Downstairs activity",
            enabled: true,
            config: {
                id: "downstairs_activity",
                alias: "Downstairs activity",
                use_blueprint: {path: "custom/activity_timer.yaml", input: {c4_devices: [keypad1.id, dimmer20.id], minutes: 30}},
            },
        },
    ];
}

/** The demo house's looks (src/server/appearance.ts): one keypad in Black with its engravings, one in Light Almond. */
export const DEMO_LOOKS: Record<string, Appearance> = {
    [(9).toString(16).padStart(32, "0")]: {finish: "Black", engravings: {"1": "Hall", "2": "Stairs", "3": "Porch lights", "4": "Good night"}},
    [(1).toString(16).padStart(32, "0")]: {finish: "Light Almond"},
};
