// The Control4 devices Studio can't set up (src/server/unsupported.ts): every one is listed with why, so none is left
// out of Studio without a word, above all a device that has just joined and that control4-z2m can't name yet.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import type {Inputs} from "../src/model/device-config";
import {DEMO_UNKNOWN_MODEL, demoSnapshot} from "../src/server/demo";
import type {DeviceEntry, HaSnapshot} from "../src/server/inventory";
import {listDevices} from "../src/server/inventory";
import {listRemotes} from "../src/server/remotes";
import {GENERIC_MODEL, listUnsupported, whyElsewhere, whyUnsupported} from "../src/server/unsupported";

const ROOT = path.resolve(__dirname, "..");
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));

/** The demo house with one more device. */
function withDevice(entry: Partial<DeviceEntry> & {id: string}, change?: (snap: HaSnapshot) => void): HaSnapshot {
    const snap = demoSnapshot(fixtures);
    snap.devices.push({...snap.devices[0], name_by_user: null, area_id: null, ...entry});
    change?.(snap);
    return snap;
}

/** The one device of `id` among those Studio can't set up, or undefined. */
const theOne = (snap: HaSnapshot, id: string) => listUnsupported(snap).find((u) => u.id === id);

describe("the Control4 devices Studio can't set up", () => {
    it("are, in the demo house, the device that has just joined and the made-up model Test this device tests: every other is a model the blueprints take", () => {
        const listed = listUnsupported(demoSnapshot(fixtures)).map((u) => [u.name, u.model, u.reportedModel, u.testable]);
        expect(listed).toEqual(
            expect.arrayContaining([
                ["Just joined", GENERIC_MODEL, null, true],
                ["Keypad by the door", DEMO_UNKNOWN_MODEL, null, true],
            ]),
        );
        expect(listed).toHaveLength(2);
    });

    it("no longer include the KP2-Z, which c4_device takes", () => {
        const snap = withDevice({id: "9".repeat(32), model_id: "C4-KP2-Z", name: "Guest keypad"});
        expect(theOne(snap, "9".repeat(32))).toBeUndefined();
        expect(listDevices(snap).find((d) => d.id === "9".repeat(32))?.modelName).toBe("2-button keypad");
    });

    it.each([
        ["C4-FPD120", "Forward phase dimmer"],
        ["LOZ-5D1-W", "Dimmable outlet"],
        ["C4-V-ROSW120", "Switched receptacle"],
        ["C4-KD120", "Keypad dimmer"],
    ])("no longer include the %s, which c4_device takes", (model, name) => {
        const snap = withDevice({id: "8".repeat(32), model_id: model, name: "New device"});
        expect(theOne(snap, "8".repeat(32))).toBeUndefined();
        expect(listDevices(snap).find((d) => d.id === "8".repeat(32))?.modelName).toBe(name);
    });

    it("still include the IO module, which isn't a button device", () => {
        const snap = withDevice({id: "7".repeat(32), model_id: "C4-Z2IO-ZP", name: "Garage door"});
        expect(theOne(snap, "7".repeat(32))?.why).toBe("control4-z2m supports the C4-Z2IO-ZP, but Studio's blueprints can't set it up yet.");
    });

    it("include a model control4-z2m supports and the blueprints don't, and say so", () => {
        const snap = withDevice({id: "a".repeat(32), model_id: "C4-Z2IO-ZP", name: "Hall IO module"});
        expect(theOne(snap, "a".repeat(32))).toEqual({
            id: "a".repeat(32),
            name: "Hall IO module",
            area: null,
            model: "C4-Z2IO-ZP",
            reportedModel: null,
            why: "control4-z2m supports the C4-Z2IO-ZP, but Studio's blueprints can't set it up yet.",
            // in Zigbee2MQTT: Test this device can ask it questions and hear its buttons
            testable: true,
        });
        expect(listDevices(snap).some((d) => d.id === "a".repeat(32))).toBe(false);
    });

    it("include a device that has just joined, before its check-in names its model", () => {
        const u = theOne(withDevice({id: "b".repeat(32), model_id: GENERIC_MODEL, name: "0x000fff0000aaaaaa"}), "b".repeat(32));
        expect(u?.model).toBe(GENERIC_MODEL);
        expect(u?.reportedModel).toBeNull();
        expect(u?.why).toMatch(/^control4-z2m doesn't know its model yet\. Press one of its buttons/);
    });

    it("name the model a device checked in as, when this control4-z2m doesn't support it", () => {
        const id = "c".repeat(32);
        const snap = withDevice({id, model_id: GENERIC_MODEL, name: "New thing"}, (s) => {
            s.entities.push(
                {
                    entity_id: "sensor.new_thing_reported_model",
                    device_id: id,
                    unique_id: "0x000fff0000cccccc_reported_model_zigbee2mqtt",
                    platform: "mqtt",
                    disabled_by: null,
                },
                {
                    entity_id: "text.new_thing_c4_model",
                    device_id: id,
                    unique_id: "0x000fff0000cccccc_c4_model_zigbee2mqtt",
                    platform: "mqtt",
                    disabled_by: null,
                },
            );
            s.states["sensor.new_thing_reported_model"] = {state: "C4-KCZ-1", attributes: {}};
        });
        const u = theOne(snap, id);
        expect(u?.reportedModel).toBe("C4-KCZ-1");
        expect(u?.why).toBe("It checked in as a C4-KCZ-1, which this control4-z2m doesn't support yet. Update control4-z2m, or ask for the model to be added.");
    });

    it("leave out remotes and other makers' devices", () => {
        const snap = withDevice({id: "d".repeat(32), model_id: "C4-SR260", name: "Remote"}, (s) =>
            s.devices.push({...s.devices[0], id: "e".repeat(32), model_id: "MS-105Z", manufacturer: "Moes", name: "Puck"}),
        );
        expect(theOne(snap, "d".repeat(32)) ?? theOne(snap, "e".repeat(32))).toBeUndefined();
        expect(listRemotes(snap).some((r) => r.id === "d".repeat(32))).toBe(true);
    });

    it("take a Control4 model by its name when Home Assistant has no manufacturer for it", () => {
        const u = theOne(withDevice({id: "f".repeat(32), model_id: "C4-Z2IO-ZP", manufacturer: null, name: "IO module"}), "f".repeat(32));
        expect(u?.model).toBe("C4-Z2IO-ZP");
    });

    describe("a Control4 device Home Assistant has through another integration (issue #119)", () => {
        /** The demo house's first device's IEEE, as 00:0f:ff:… (ZHA's way of writing it). */
        const colons = (snap: HaSnapshot) => snap.devices[0].identifiers[0][1].slice("zigbee2mqtt_0x".length).match(/../g)?.join(":") as string;
        /** An entry ZHA keeps for a device, as Home Assistant lists it: no model_id, its model the device's own. */
        const zha =
            (id: string, ieee: string, extra: Partial<DeviceEntry> = {}) =>
            (s: HaSnapshot) =>
                s.devices.push({
                    ...s.devices[0],
                    id,
                    identifiers: [["zha", ieee]],
                    connections: [["zigbee", ieee]],
                    model_id: null,
                    model: "C4-APD120",
                    manufacturer: "Control4",
                    name_by_user: "Under Stairs",
                    area_id: null,
                    ...extra,
                });

        it("is left out when it is the same Zigbee device as one in Zigbee2MQTT, so no device shows twice", () => {
            const snap = demoSnapshot(fixtures);
            zha("1".repeat(32), colons(snap))(snap);
            expect(theOne(snap, "1".repeat(32))).toBeUndefined();
            expect(listDevices(snap).some((d) => d.id === snap.devices[0].id)).toBe(true);
        });

        it("is matched by its zigbee connection alone, however the IEEE is written", () => {
            const snap = demoSnapshot(fixtures);
            const ieee = colons(snap).toUpperCase();
            zha("2".repeat(32), ieee, {identifiers: [["zha", "something else"]], connections: [["zigbee", ieee]]})(snap);
            expect(theOne(snap, "2".repeat(32))).toBeUndefined();
        });

        it("is listed when no device in Zigbee2MQTT is it, and says which integration it is in", () => {
            const snap = demoSnapshot(fixtures);
            zha("3".repeat(32), "00:0f:ff:00:00:12:34:56")(snap);
            expect(theOne(snap, "3".repeat(32))).toEqual({
                id: "3".repeat(32),
                name: "Under Stairs",
                area: null,
                model: "C4-APD120",
                reportedModel: null,
                why: whyElsewhere("ZHA"),
                // not in Zigbee2MQTT: Studio can't ask it anything
                testable: false,
            });
        });

        it("is listed when it has no IEEE at all (the Control4 integration), and says so", () => {
            const snap = withDevice({id: "4".repeat(32), identifiers: [["control4", "123"]], model_id: null, model: "C4-APD120", name: "Under Stairs"});
            expect(theOne(snap, "4".repeat(32))?.why).toBe(
                "Home Assistant has it through the Control4 integration, not Zigbee2MQTT, and Studio sets up the devices control4-z2m runs. If it has moved to Zigbee2MQTT, this entry is left over: delete it in Home Assistant.",
            );
        });
    });

    it("say plainly when neither control4-z2m nor Studio knows a model", () => {
        expect(whyUnsupported("C4-NEW1", null)).toBe("Neither control4-z2m nor Studio knows the C4-NEW1.");
    });
});
