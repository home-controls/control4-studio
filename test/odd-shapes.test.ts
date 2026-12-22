// What an automation or a report may hold that Studio didn't write: lists that aren't lists, times in Home Assistant's
// two-part form, a paused player, a finish that is no finish, and secrets and addresses in the shapes logs give them.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {cleanAppearance, FINISHES, finishOf} from "../src/model/appearance";
import {longestWait} from "../src/model/automation-steps";
import {readCatalogue} from "../src/model/catalogue";
import {type Inputs, readConfig, writeConfig} from "../src/model/device-config";
import {loadState} from "../src/model/live-state";
import {durationSeconds} from "../src/model/remote-migration";
import {cleanText, nameTable} from "../src/model/report-clean";
import {demoSnapshot} from "../src/server/demo";
import {deviceDetail, devicePreviews} from "../src/server/inventory";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));

describe("a hand-written automation with one entity, or nothing, where a list goes", () => {
    const odd: [string, unknown, string[]][] = [
        ["b1_targets", null, []],
        ["b1_targets", "light.hall", ["light.hall"]],
        ["b1_watch", null, []],
        ["b1_watch", "light.hall", ["light.hall"]],
        ["room_extra", "light.hall", ["light.hall"]],
        ["room_extra", null, []],
    ];
    it.each(odd)("%s: %j doesn't take the device list down, and a save leaves it as it was written", (key, value, read) => {
        const snap = demoSnapshot(fixtures);
        const a = snap.automations[0];
        a.inputs = {...a.inputs, [key]: value};
        const id = String(a.inputs.c4_device);
        expect(Object.keys(devicePreviews(snap, catalogue))).toContain(id);
        expect(deviceDetail(snap, id, catalogue)?.id).toBe(id);
        const config = readConfig(a.inputs, catalogue);
        expect(key === "room_extra" ? config.roomExtra : key === "b1_watch" ? config.buttons[0].watch : config.buttons[0].targets).toEqual(read);
        expect(writeConfig(config, a.inputs, catalogue)).toEqual(a.inputs);
        config.buttons[0].targets = ["light.other"];
        expect(writeConfig(config, a.inputs, catalogue).b1_targets).toEqual(["light.other"]);
    });
});

describe("a time in two parts", () => {
    it("is hours and minutes, as Home Assistant reads it", () => {
        const waits = (t: unknown) => longestWait({triggers: [{trigger: "state", for: t}], actions: []});
        expect(waits("00:05")).toBe(300);
        expect(waits("00:05:00")).toBe(300);
        expect(waits("00:00:05.5")).toBe(5.5);
        expect(durationSeconds("00:02")).toBe(120);
        expect(durationSeconds("00:02:00")).toBe(120);
        expect(durationSeconds("45")).toBe(45);
    });
});

describe("a media player", () => {
    it("that is paused or idle is on, as c4_device counts it: a Toggle turns it off", () => {
        for (const state of ["playing", "paused", "idle", "on"])
            expect(loadState(["media_player.tv"], {"media_player.tv": {state, attributes: {}}})?.text).toBe("On");
        expect(loadState(["media_player.tv"], {"media_player.tv": {state: "off", attributes: {}}})?.text).toBe("Off");
    });
});

describe("a finish that is none", () => {
    it("isn't kept, even when every object has something by its name", () => {
        expect(cleanAppearance({finish: "constructor"})).toBeNull();
        expect(finishOf("constructor")).toBe(FINISHES.White);
    });
});

describe("a report", () => {
    const table = nameTable({entity: [["light.0x000fff0000a1b2c3_kitchen"]]});
    it.each([
        ["mqtt_password: hunter2", "mqtt_password: [token]"],
        ['{"mqtt_password":"hunter2"}', '{"mqtt_password":"[token]"}'],
        ["SUPERVISOR_TOKEN=abc123", "SUPERVISOR_TOKEN=[token]"],
        ["my_house_mqtt_broker_main_password: hunter2", "my_house_mqtt_broker_main_password: [token]"],
        ["client_secret: abc", "client_secret: [token]"],
        ["x-api-key: abc", "x-api-key: [token]"],
        ["password: 'my pass phrase'", "password: '[token]'"],
        ["Authorization: Basic dXNlcjpwYXNz", "Authorization: Basic [token]"],
    ])("loses the secret in %s", (text, clean) => expect(cleanText(text, table)).toBe(clean));

    it.each([
        ["connect ECONNREFUSED 2001:db8:1:2:3:4:5:6:8123", "connect ECONNREFUSED [ip]"],
        ["connect ECONNREFUSED 2001:db8::1:18123", "connect ECONNREFUSED [ip]"],
        ["2001:db8::1: connection refused", "[ip]: connection refused"],
        ["Local (2001:db8:12:34:a1b2:c3d4:e5f6:789a:51234)", "Local ([ip])"],
        ["getaddrinfo ENOTFOUND nas", "getaddrinfo ENOTFOUND [host]"],
        ["getaddrinfo EAI_AGAIN homeassistant.fritz.box", "getaddrinfo EAI_AGAIN [host]"],
    ])("loses the address in %s", (text, clean) => expect(cleanText(text, table)).toBe(clean));

    it("shortens a Zigbee address inside an id, once the names are out", () => {
        expect(cleanText("light.0x000fff0000a1b2c3_left", table)).toBe("light.0x…b2c3_left");
        expect(cleanText("reading automation c4_device_0x000fff0000a1b2c3: HTTP 500", table)).toBe("reading automation c4_device_0x…b2c3: HTTP 500");
        expect(cleanText("light.0x000fff0000a1b2c3_kitchen", table)).toBe("entity 1");
    });

    it("keeps the words around them", () => {
        const text = "Basic settings, the token was refused, at 12:34:56 in server.mjs:120:7, connect ECONNREFUSED [ip]";
        expect(cleanText(text, table)).toBe(text);
    });
});
