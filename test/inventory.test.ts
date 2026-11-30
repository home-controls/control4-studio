// The add-on's view of the house (src/server/inventory.ts), on the demo house built from the anonymized fixtures. The
// LED preview has its own tests, against the rendered blueprint (test/led-preview.test.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import type {Inputs} from "../src/model/device-config";
import {keypadButtons, PROFILES} from "../src/model/profiles";
import {demoSnapshot} from "../src/server/demo";
import {deviceDetail, devicePreviews, isC4DevicePath, listDevices} from "../src/server/inventory";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));
const alertCatalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_kp_led_notify.yaml"), "utf8"));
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

describe("the device list's drawings, in the demo house", () => {
    const drawn = (snap = demo()) => {
        const previews = devicePreviews(snap, catalogue, {}, alertCatalogue);
        return (name: string) => previews[listDevices(snap).find((d) => d.name === name)?.id ?? ""];
    };

    it("draw the alert a device shows on the LEDs it names, and say which", () => {
        const of = drawn();
        const washer = of("Dimmer 2");
        expect(washer.buttons.map((b) => b.led?.alert?.name)).toEqual([undefined, "Washer finished"]);
        expect(washer.buttons[1].led).toMatchObject({colour: "Orange", brightness: 70, alert: {effect: "solid"}});
        expect(washer.alert).toBe("Washer finished is showing: orange on Bottom.");
        expect(of("Dimmer 20").buttons[1].led).toEqual({
            colour: "Red",
            brightness: 60,
            alert: {name: "Garage door open", effect: "pulse", speed: 150, index: 0, of: 1},
        });
        // the front door is locked: its alert shows on neither of its devices
        expect([of("Dimmer 12").alert, of("Keypad 1").alert]).toEqual([null, null]);
    });

    it("stop drawing an alert once it clears, or its automation is turned off", () => {
        const cleared = demo();
        cleared.states["binary_sensor.washer_finished"] = {state: "off"};
        expect(drawn(cleared)("Dimmer 2").alert).toBeNull();
        const off = demo();
        for (const a of off.ledAlerts) a.enabled = false;
        expect(drawn(off)("Dimmer 2").buttons.every((b) => !b.led?.alert)).toBe(true);
    });

    it("draw no alert when the alert blueprint's inputs aren't given", () => {
        const snap = demo();
        const id = listDevices(snap).find((d) => d.name === "Dimmer 2")?.id ?? "";
        expect(devicePreviews(snap, catalogue)[id].alert).toBeNull();
    });

    it("draw a Scene whose set-up is wrong in the Fault colour", () => {
        const fault = drawn()("Dimmer 23");
        expect(fault.buttons[0]).toMatchObject({problem: true, led: {colour: "Red", brightness: 75, fault: true}});
        expect(fault.buttons[1].led?.fault).toBeUndefined();
    });

    it("draw LED follow: the LED at its light's brightness", () => {
        // light.light_36 is at 64 of 255: 25 %
        expect(drawn()("Dimmer 19").buttons[0].led).toEqual({colour: "Cyan", brightness: 25});
    });

    it("draw the night look while the entity Night follows names is on", () => {
        const snap = demo();
        snap.states["input_boolean.night_mode"] = {state: "on"};
        const of = drawn(snap);
        // Dimmer 19's night follows it: its night colour, at the night brightness
        expect(of("Dimmer 19").buttons[0].led).toEqual({colour: "Red", brightness: 7});
        // Dimmer 23's night is by the clock: drawn by day
        expect(of("Dimmer 23").buttons[1].led).toEqual(drawn()("Dimmer 23").buttons[1].led);
    });
});
