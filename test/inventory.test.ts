// The add-on's view of the house (src/server/inventory.ts), on the demo house built from the anonymized fixtures. The
// LED preview has its own tests, against the rendered blueprint (test/led-preview.test.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import type {Inputs} from "../src/model/device-config";
import {keypadButtons, PROFILES} from "../src/model/profiles";
import {demoSnapshot} from "../src/server/demo";
import {deviceDetail, isC4DevicePath, listDevices} from "../src/server/inventory";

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
