// The add-on's view of the house (src/server/inventory.ts) and the LED preview (src/model/led-preview.ts), on the
// demo house built from the anonymized fixtures.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {type Inputs, readConfig, setScene} from "../src/model/device-config";
import {ledLook} from "../src/model/led-preview";
import {keypadButtons, PROFILES} from "../src/model/profiles";
import {demoSnapshot} from "../src/server/demo";
import {deviceDetail, type HaSnapshot, isC4DevicePath, listDevices} from "../src/server/inventory";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));
const demo = () => demoSnapshot(fixtures);

describe("the device list", () => {
    it("lists every Control4 device c4_device takes, with its automation, and nothing else", () => {
        const snap = demo();
        snap.devices.push({...snap.devices[0], id: "f".repeat(32), model_id: "C4-SR260", name: "A remote"});
        const list = listDevices(snap);
        expect(list).toHaveLength(43);
        expect(list.filter((d) => d.automation)).toHaveLength(35);
        expect(list.some((d) => d.model === "C4-SR260")).toBe(false);
    });

    it("says when a device has no Control4 events entity, so c4_device can't hear it", () => {
        const old = listDevices(demo()).find((d) => d.name === "Old extension dimmer");
        expect(old?.eventsEntity).toBeNull();
        expect(old?.problems[0]).toMatch(/^No Control4 events entity/);
    });

    it("says when two c4_device automations use one device", () => {
        const snap = demo();
        const a = snap.automations[0];
        snap.automations.push({...a, id: "second", alias: "Second"});
        expect(listDevices(snap).find((d) => d.id === a.inputs.c4_device)?.problems).toEqual([
            "2 c4_device automations use this device; buttons run each of them.",
        ]);
    });

    it("takes c4_device's blueprint wherever it was imported to", () => {
        expect(["control4/c4_device.yaml", "c4_device.yaml", "home-controls/c4_device.yaml"].every(isC4DevicePath)).toBe(true);
        expect(["c4_device_old.yaml", "control4/c4_kp_led_notify.yaml"].some(isC4DevicePath)).toBe(false);
    });
});

describe("one device in full", () => {
    it("names each button as the device does, and reads its automation", () => {
        const snap = demo();
        const kc = listDevices(snap).find((d) => d.name === "Keypad 1");
        const d = deviceDetail(snap, kc?.id ?? "", catalogue);
        expect(d?.buttons.map((b) => b.label)).toEqual(["Button 1", "Button 2", "Button 3", "Button 4", "Button 5"]);
        expect(d?.config.buttons[4].mode).toBe("room_master");
        expect(d?.entities["light.light_1"]?.name).toBe("Light 1");
    });

    it("shows a device with no automation at the blueprint's defaults", () => {
        const snap = demo();
        const fan = listDevices(snap).find((d) => d.model === "C4-4SF120");
        const d = deviceDetail(snap, fan?.id ?? "", catalogue);
        expect(d?.automation).toBeNull();
        expect(d?.buttons.map((b) => b.label)).toEqual(PROFILES["C4-4SF120"].buttons);
        expect(d?.config.buttons[0].mode).toBe("toggle");
    });

    it("draws a KC120277 with the buttons its automation uses, at least the default three", () => {
        const kc = PROFILES["C4-KC120277"];
        expect(keypadButtons(kc, [])).toHaveLength(3);
        expect(keypadButtons(kc, [1, 2, 5])).toHaveLength(5);
        expect(keypadButtons(PROFILES["C4-KP6-Z"], [1])).toHaveLength(6);
    });

    it("is undefined for a device that is not a Control4 one c4_device takes", () => {
        expect(deviceDetail(demo(), "0".repeat(32), catalogue)).toBeUndefined();
    });
});

describe("the LED preview", () => {
    const snap: Pick<HaSnapshot, "states"> = {
        states: {
            "light.a": {state: "on", attributes: {brightness: 102}},
            "light.b": {state: "off"},
        },
    };

    it("shows the ON colour while any target is on, the OFF colour when none is, at the day brightness", () => {
        const c = readConfig({c4_device: "x", b1_targets: ["light.a", "light.b"], b1_on: "Blue", b1_off: "Red"}, catalogue);
        expect(ledLook(c.buttons[0], c, snap.states, false)).toEqual({on: true, colour: "Blue", brightness: c.settings.led_on_brightness});
        c.settings.led_match = "all";
        expect(ledLook(c.buttons[0], c, snap.states, false)).toMatchObject({on: false, colour: "Red"});
    });

    it("uses the night colours and night brightness only when Night is on", () => {
        const c = readConfig({c4_device: "x", b1_targets: ["light.a"], b1_night_on: "Amber", night_enabled: true, night_brightness: 5}, catalogue);
        expect(ledLook(c.buttons[0], c, snap.states, true)).toEqual({on: true, colour: "Amber", brightness: 5});
        c.settings.night_enabled = false;
        expect(ledLook(c.buttons[0], c, snap.states, true).colour).toBe(c.buttons[0].on);
    });

    it("lights a Scene only while its lights are in their state and within 2 points of their level", () => {
        const base = readConfig({c4_device: "x"}, catalogue);
        const at = (pct: number) => {
            const c = setScene(base, 1, [
                {entity: "light.a", state: "on", brightness_pct: pct},
                {entity: "light.b", state: "off"},
            ]);
            return ledLook(c.buttons[0], c, snap.states, false).on;
        };
        // light.a is at 102 of 255 (40 %): 41 % (104.55) is within 5.1, 43 % (109.65) is not.
        expect([at(40), at(41), at(43)]).toEqual([true, true, false]);
    });

    it("shows a Room button on while any button's target or Room extra is on", () => {
        const c = readConfig({c4_device: "x", b1_targets: ["light.b"], b2_mode: "room_master", room_extra: ["light.a"]}, catalogue);
        expect(ledLook(c.buttons[1], c, snap.states, false).on).toBe(true);
    });
});
