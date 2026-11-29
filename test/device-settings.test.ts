// A device's own settings: the config entities Zigbee2MQTT exposes for it, as the inventory builds them
// (src/server/device-settings.ts, grouped and ordered by src/model/device-settings.ts), and setting one through a store
// (src/server/store.ts setDeviceSetting), on the demo house.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import type {Inputs} from "../src/model/device-config";
import {isSetTo, optionLabel, settingGroupOf, settingService, sortSettings} from "../src/model/device-settings";
import {demoSnapshot} from "../src/server/demo";
import {deviceDetail, type HaSnapshot, listDevices} from "../src/server/inventory";
import {demoStore, type Store, setDeviceSetting} from "../src/server/store";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));

const deviceNamed = (snap: HaSnapshot, name: string) => {
    const d = listDevices(snap).find((x) => x.name === name);
    if (!d) throw new Error(`the demo house has no ${name}`);
    return d;
};
const settingsOf = (snap: HaSnapshot, name: string) => deviceDetail(snap, deviceNamed(snap, name).id, catalogue)?.settings ?? [];

describe("a device's own settings", () => {
    it("are its enabled config switches, selects and numbers, with state, range, step, unit and options", () => {
        const s = settingsOf(demoSnapshot(fixtures), "Dimmer 2");
        expect(s.find((x) => x.key === "paddle_local_control")).toEqual({
            entity: "switch.dimmer_2_paddle_local_control",
            key: "paddle_local_control",
            kind: "switch",
            name: "Paddle controls local load",
            group: "paddle",
            state: "on",
        });
        expect(s.find((x) => x.key === "on_transition")).toMatchObject({
            kind: "number",
            name: "Turn-on fade",
            state: "0.5",
            min: 0,
            max: 60,
            step: 0.1,
            unit: "s",
        });
        expect(s.find((x) => x.key === "led_top_on_color")).toMatchObject({kind: "select", group: "leds", state: "white"});
        expect(s.find((x) => x.key === "led_top_on_color")?.options).toContain("warm_white");
        // its light, its events entity and the readings are not settings
        expect(s.some((x) => /^(light|event|sensor|button)\./.test(x.entity))).toBe(false);
    });

    it("are grouped Paddle and load, Dimming, LEDs, Timing and Other, in the order a person thinks of them", () => {
        const s = settingsOf(demoSnapshot(fixtures), "Dimmer 14");
        expect(deviceNamed(demoSnapshot(fixtures), "Dimmer 14").model).toBe("C4-APD120");
        expect(s.map((x) => x.key)).toEqual([
            "top_button_behaviour",
            "bottom_button_behaviour",
            "default_on_brightness",
            "min_brightness",
            "max_brightness",
            "on_transition",
            "off_transition",
            "hold_ramp_up",
            "hold_ramp_down",
            "cold_start_level",
            "cold_start_time",
            "led_brightness",
            "led_transition",
            "led_top_mode",
            "led_top_on_color",
            "led_top_off_color",
            "led_bottom_mode",
            "led_bottom_on_color",
            "led_bottom_off_color",
            "multiclick_time_1",
            "multiclick_time_2",
            "multiclick_time_3",
            "tx_power",
        ]);
        expect([...new Set(s.map((x) => x.group))]).toEqual(["paddle", "dimming", "leds", "timing", "other"]);
    });

    it("keep each keypad LED's mode and colours together, LED 2 after LED 1 and LED 10 after LED 9", () => {
        const keys = ["led_10_mode", "led_2_idle_color", "led_1_pressed_color", "led_9_mode", "led_1_mode", "backlight_color", "led_1_idle_color"];
        expect(sortSettings(keys.map((key) => ({key, group: settingGroupOf(key)}))).map((x) => x.key)).toEqual([
            "backlight_color",
            "led_1_mode",
            "led_1_idle_color",
            "led_1_pressed_color",
            "led_2_idle_color",
            "led_9_mode",
            "led_10_mode",
        ]);
    });

    it("show a setting Zigbee2MQTT adds with no change to Studio: under the group its name suggests, else Other", () => {
        const snap = demoSnapshot(fixtures);
        const d = deviceNamed(snap, "Dimmer 2");
        const ieee = d.ieee ?? "";
        for (const [entity_id, key, state, attributes] of [
            ["number.dimmer_2_double_tap_window", "double_tap_window", "300", {min: 100, max: 900, step: 10}],
            ["select.dimmer_2_power_on_behaviour", "power_on_behaviour", "previous", {options: ["off", "on", "previous"]}],
        ] as const) {
            snap.entities.push({
                entity_id,
                device_id: d.id,
                unique_id: `${ieee}_${key}_zigbee2mqtt`,
                platform: "mqtt",
                disabled_by: null,
                entity_category: "config",
            });
            snap.states[entity_id] = {state, attributes: {...attributes, friendly_name: `Dimmer 2 ${key.replace(/_/g, " ")}`}};
        }
        const s = settingsOf(snap, "Dimmer 2");
        expect(s.find((x) => x.key === "double_tap_window")).toMatchObject({group: "timing", name: "Double tap window", state: "300", min: 100});
        expect(s.find((x) => x.key === "power_on_behaviour")).toMatchObject({group: "other", options: ["off", "on", "previous"]});
        expect(s.at(-1)?.key).toBe("power_on_behaviour");
    });

    it("leave out a disabled one, and show one Home Assistant can't read as unavailable", () => {
        const snap = demoSnapshot(fixtures);
        snap.entities = snap.entities.map((e) => (e.entity_id === "number.dimmer_2_cold_start_time" ? {...e, disabled_by: "user"} : e));
        snap.states["number.dimmer_2_min_brightness"] = {state: "unavailable", attributes: {}};
        const s = settingsOf(snap, "Dimmer 2");
        expect(s.some((x) => x.key === "cold_start_time")).toBe(false);
        expect(s.find((x) => x.key === "min_brightness")?.state).toBeNull();
    });

    it("are called by the name they were given in Home Assistant, if any", () => {
        const snap = demoSnapshot(fixtures);
        snap.entities = snap.entities.map((e) => (e.entity_id === "number.dimmer_2_hold_ramp_up" ? {...e, name: "Hold to brighten"} : e));
        expect(settingsOf(snap, "Dimmer 2").find((x) => x.key === "hold_ramp_up")?.name).toBe("Hold to brighten");
    });

    it("mark one c4_device writes itself while its automation is on: a keypad's backlight, with Dim the backlight at night", () => {
        const snap = demoSnapshot(fixtures);
        const keypad = deviceNamed(snap, "Keypad 1");
        const backlight = () => settingsOf(snap, "Keypad 1").find((x) => x.key === "backlight_brightness");
        expect(snap.automations.find((a) => a.id === keypad.automation?.id)?.inputs.night_backlight).toBe(true);
        expect(backlight()?.setBy).toMatch(/Dim the backlight at night/);
        expect(
            settingsOf(snap, "Keypad 1")
                .filter((x) => x.setBy)
                .map((x) => x.key),
        ).toEqual(["backlight_brightness"]);
        // with the backlight left alone, or the automation turned off, the automation writes nothing
        const mine = snap.automations.find((a) => a.id === keypad.automation?.id);
        if (!mine) throw new Error("Keypad 1 has its automation");
        mine.inputs = {...mine.inputs, night_backlight: false};
        expect(backlight()?.setBy).toBeUndefined();
        mine.inputs = {...mine.inputs, night_backlight: true};
        mine.enabled = false;
        expect(backlight()?.setBy).toBeUndefined();
    });

    it("mark a dimmer's Default On Brightness while its Night dim names an entity: Night dim sets it", () => {
        const snap = demoSnapshot(fixtures);
        const dimmer = deviceNamed(snap, "Dimmer 2");
        const mine = snap.automations.find((a) => a.id === dimmer.automation?.id);
        if (!mine) throw new Error("Dimmer 2 has its automation");
        const defaultOn = () => settingsOf(snap, "Dimmer 2").find((x) => x.key === "default_on_brightness");
        mine.inputs = {...mine.inputs, night_dim_when: ""};
        expect(defaultOn()?.setBy).toBeUndefined();
        mine.inputs = {...mine.inputs, night_dim_when: "input_boolean.night_mode"};
        expect(defaultOn()?.setBy).toMatch(/Night dim/);
    });

    it("are none for a device Zigbee2MQTT exposes no settings for", () => {
        expect(settingsOf(demoSnapshot(fixtures), "New Fan controller")).toEqual([]);
    });
});

describe("how a setting is set", () => {
    it("is select.select_option, number.set_value or switch.turn_on / turn_off, with the value as Home Assistant takes it", () => {
        expect(settingService("select.x_top_button_behaviour", "event_only")).toEqual({
            domain: "select",
            service: "select_option",
            data: {option: "event_only"},
        });
        expect(settingService("number.x_on_transition", 1.5)).toEqual({domain: "number", service: "set_value", data: {value: 1.5}});
        expect(settingService("switch.x_paddle_local_control", false)).toEqual({domain: "switch", service: "turn_off", data: {}});
        expect(settingService("switch.x_paddle_local_control", true)?.service).toBe("turn_on");
        expect(settingService("number.x_on_transition", "1.5")).toBeUndefined();
        expect(settingService("light.x", true)).toBeUndefined();
    });

    it("is done once the state reads the value set", () => {
        expect(isSetTo("number", 0.5, "0.5")).toBe(true);
        expect(isSetTo("number", 100, "100.0")).toBe(true);
        expect(isSetTo("switch", false, "off")).toBe(true);
        expect(isSetTo("select", "toggle", "load_on")).toBe(false);
        expect(isSetTo("switch", true, null)).toBe(false);
        expect(optionLabel("warm_white")).toBe("Warm white");
    });
});

describe("setting one through a store", () => {
    const setUp = async (name: string) => {
        const store = demoStore(() => demoSnapshot(fixtures));
        return {store, device: deviceNamed(await store.snapshot(), name)};
    };
    const stateOf = async (store: Store, entity: string) => (await store.snapshot()).states[entity]?.state;

    it("sets it in Home Assistant and answers once the device reports the new value", async () => {
        const {store, device} = await setUp("Dimmer 2");
        const r = await setDeviceSetting(store, catalogue, device.id, {entity: "number.dimmer_2_default_on_brightness", value: 40});
        expect(r).toEqual({ok: true, entity: "number.dimmer_2_default_on_brightness", state: "40", confirmed: true});
        expect(await stateOf(store, "number.dimmer_2_default_on_brightness")).toBe("40");
        const s = await setDeviceSetting(store, catalogue, device.id, {entity: "select.dimmer_2_led_top_on_color", value: "blue"});
        expect(s).toMatchObject({ok: true, state: "blue", confirmed: true});
    });

    it("turns a DIM1-Z's paddle off its load, and the page then reads the paddle as not driving it", async () => {
        const {store, device} = await setUp("Dimmer 2");
        expect(deviceDetail(await store.snapshot(), device.id, catalogue)?.paddle).toEqual([true, true]);
        const r = await setDeviceSetting(store, catalogue, device.id, {entity: "switch.dimmer_2_paddle_local_control", value: false});
        expect(r).toMatchObject({ok: true, state: "off", confirmed: true});
        expect(deviceDetail(await store.snapshot(), device.id, catalogue)?.paddle).toEqual([false, false]);
    });

    it("takes only a value the setting takes: on or off, one of its options, a number in its range", async () => {
        const {store, device} = await setUp("Dimmer 2");
        const set = (entity: string, value: unknown) => setDeviceSetting(store, catalogue, device.id, {entity, value});
        expect(await set("number.dimmer_2_default_on_brightness", 140)).toEqual({ok: false, status: 400, error: "Default on brightness takes 0 to 100 %."});
        expect(await set("number.dimmer_2_default_on_brightness", "40")).toMatchObject({ok: false, status: 400});
        expect(await set("select.dimmer_2_led_top_on_color", "chartreuse")).toMatchObject({ok: false, status: 400});
        expect(await set("switch.dimmer_2_paddle_local_control", "off")).toMatchObject({ok: false, status: 400});
        expect(await set("number.dimmer_2_default_on_brightness", {value: 1})).toMatchObject({ok: false, status: 400});
        expect(await stateOf(store, "number.dimmer_2_default_on_brightness")).toBe("100");
    });

    it("sets only this device's settings: not its light, and not another device's", async () => {
        const {store, device} = await setUp("Dimmer 2");
        const set = (entity: string, value: unknown) => setDeviceSetting(store, catalogue, device.id, {entity, value});
        expect(await set("light.dimmer_2", true)).toEqual({ok: false, status: 404, error: "That is not one of this device's settings."});
        expect(await set("number.dimmer_3_default_on_brightness", 40)).toMatchObject({ok: false, status: 404});
        expect(await setDeviceSetting(store, catalogue, "f".repeat(32), {entity: "number.dimmer_2_default_on_brightness", value: 40})).toMatchObject({
            ok: false,
            status: 404,
        });
    });

    it("leaves one its automation writes to the automation", async () => {
        const {store, device} = await setUp("Keypad 1");
        const r = await setDeviceSetting(store, catalogue, device.id, {entity: "number.keypad_1_backlight_brightness", value: 50});
        expect(r).toMatchObject({ok: false, status: 409});
        expect(r.ok || r.error).toMatch(/Dim the backlight at night/);
    });

    it("says so when the device doesn't report the new value in time, and when Home Assistant refuses", async () => {
        const {store, device} = await setUp("Dimmer 2");
        // a device that never answers: Home Assistant takes the call, the state stays
        const silent: Store = {...store, setSetting: async () => {}};
        expect(await setDeviceSetting(silent, catalogue, device.id, {entity: "number.dimmer_2_min_brightness", value: 20}, 50)).toEqual({
            ok: true,
            entity: "number.dimmer_2_min_brightness",
            state: "10",
            confirmed: false,
        });
        const refusing: Store = {
            ...store,
            setSetting: async () => {
                throw new Error("Value 20 for number.dimmer_2_min_brightness is outside valid range");
            },
        };
        expect(await setDeviceSetting(refusing, catalogue, device.id, {entity: "number.dimmer_2_min_brightness", value: 20})).toEqual({
            ok: false,
            status: 502,
            error: "Home Assistant didn't set Min brightness: Value 20 for number.dimmer_2_min_brightness is outside valid range",
        });
        const {setSetting: _, ...cannot} = store;
        expect(await setDeviceSetting(cannot, catalogue, device.id, {entity: "number.dimmer_2_min_brightness", value: 20})).toMatchObject({
            ok: false,
            status: 501,
        });
    });
});
