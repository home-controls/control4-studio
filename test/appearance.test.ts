// A device's look as Studio keeps it: the finishes and engravings (src/model/appearance.ts), the store in /data
// (src/server/appearance.ts), and what the device list and page are given (src/server/inventory.ts).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {cleanAppearance, DEFAULT_FINISH, ENGRAVING_MAX, FINISHES, finishOf, wrapEngraving} from "../src/model/appearance";
import {readCatalogue} from "../src/model/catalogue";
import type {Inputs} from "../src/model/device-config";
import {fileAppearances, memoryAppearances} from "../src/server/appearance";
import {demoSnapshot} from "../src/server/demo";
import {control4OwnLoads, deviceDetail, devicePreviews, listDevices, ownLoads, paddleDrives} from "../src/server/inventory";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));
const ID = "0123456789abcdef0123456789abcdef";

describe("a device's look", () => {
    it("keeps a known finish and engravings for buttons 1-6, trimmed, and nothing else", () => {
        expect(
            cleanAppearance({
                finish: "Black",
                engravings: {"1": "  Hall   lights ", "2": "", "7": "No such button", x: "?", "3": 4, "4": "x".repeat(60)},
                extra: true,
            }),
        ).toEqual({finish: "Black", engravings: {"1": "Hall lights", "4": "x".repeat(ENGRAVING_MAX)}});
        expect(cleanAppearance({finish: "Chartreuse"})).toBeNull();
        expect(cleanAppearance({finish: DEFAULT_FINISH, engravings: {}})).toBeNull();
        expect(cleanAppearance("Black")).toBeNull();
    });

    it("draws an unknown finish in the default one, and every finish has all its colours", () => {
        expect(finishOf("Chartreuse")).toBe(FINISHES[DEFAULT_FINISH]);
        for (const f of Object.values(FINISHES)) {
            expect(f.plate).toHaveLength(2);
            expect(f.cap).toHaveLength(3);
            for (const c of [...f.plate, ...f.cap, f.line, f.opening, f.ink, f.unlit]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
        }
    });

    it("wraps an engraving onto the key's lines, cutting what doesn't fit", () => {
        expect(wrapEngraving("Hall", 14)).toEqual(["HALL"]);
        expect(wrapEngraving("Kitchen island pendants", 14)).toEqual(["KITCHEN ISLAND", "PENDANTS"]);
        expect(wrapEngraving("Kitchen island pendants", 10)).toEqual(["KITCHEN", "ISLAND…"]);
        expect(wrapEngraving("Kitchen island pendants", 14, 1)).toEqual(["KITCHEN ISLAN…"]);
        expect(wrapEngraving("Supercalifragilistic", 8)).toEqual(["SUPERCA…"]);
        expect(wrapEngraving("   ", 8)).toEqual([]);
    });
});

describe("the store of looks", () => {
    it("sets, replaces and removes a device's look in memory", () => {
        const looks = memoryAppearances();
        expect(looks.set(ID, {finish: "Ivory", engravings: {"1": "Hall"}})).toEqual({finish: "Ivory", engravings: {"1": "Hall"}});
        expect(looks.get(ID)?.finish).toBe("Ivory");
        looks.set(ID, {finish: "White"});
        expect(looks.get(ID)).toBeNull();
        expect(looks.all()).toEqual({});
    });

    it("keeps looks in a file across restarts, and starts empty from a broken one", () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "c4s-looks-"));
        const file = path.join(dir, "data", "appearance.json");
        fileAppearances(file).set(ID, {finish: "Black", engravings: {"2": "Porch"}});
        expect(fileAppearances(file).get(ID)).toEqual({finish: "Black", engravings: {"2": "Porch"}});
        fs.writeFileSync(file, "{not json");
        expect(fileAppearances(file).all()).toEqual({});
        fs.rmSync(dir, {recursive: true, force: true});
    });
});

describe("the list and the page", () => {
    it("draw each device in its finish with its engravings, and say what it controls now", () => {
        const snap = demoSnapshot(fixtures);
        const kp = listDevices(snap).find((d) => d.model === "C4-KC120277" && d.automation);
        if (!kp) throw new Error("the demo house has a configurable keypad");
        const looks = {[kp.id]: {finish: "Black", engravings: {"1": "Hall"}}};
        const preview = devicePreviews(snap, catalogue, looks)[kp.id];
        expect(preview.finish).toBe("Black");
        expect(preview.buttons[0]).toMatchObject({caption: "Hall", engraved: true});
        expect(preview.load?.text).toEqual(expect.any(String));
        expect(deviceDetail(snap, kp.id, catalogue, looks[kp.id])?.appearance).toEqual(looks[kp.id]);
        expect(deviceDetail(snap, kp.id, catalogue)?.appearance).toBeNull();
    });

    it("show a device's own load before it is set up, and nothing for a keypad that controls nothing yet", () => {
        const snap = demoSnapshot(fixtures);
        const previews = devicePreviews(snap, catalogue);
        const list = listDevices(snap);
        const keypad = list.find((d) => !d.automation && d.model === "C4-KP3-Z");
        const fan = list.find((d) => !d.automation && d.model === "C4-4SF120");
        if (!keypad || !fan) throw new Error("the demo house has an unset keypad and fan");
        expect(previews[keypad.id].load).toBeNull();
        expect(previews[fan.id].load).toMatchObject({total: 1, name: fan.name});
    });
});

describe("a device's own loads", () => {
    it("are its enabled lights, switches and fans, not a setting Zigbee2MQTT exposes as a switch", () => {
        const snap = demoSnapshot(fixtures);
        const dimmer = listDevices(snap).find((d) => d.model === "C4-DIM1-Z");
        if (!dimmer) throw new Error("the demo house has a dimmer");
        const own = ownLoads(snap, dimmer.id);
        expect(own).toHaveLength(1);
        expect(own[0]).toMatch(/^light\./);
        expect(snap.entities.some((e) => e.device_id === dimmer.id && e.entity_category === "config" && e.entity_id.startsWith("switch."))).toBe(true);
        snap.entities = snap.entities.map((e) => (e.entity_id === own[0] ? {...e, disabled_by: "user"} : e));
        expect(ownLoads(snap, dimmer.id)).toEqual([]);
    });

    it("go to each paddle half with no Targets, and one switch to each of an outlet's receptacles", () => {
        const snap = demoSnapshot(fixtures);
        const list = listDevices(snap);
        const outlet = list.find((d) => d.model === "LOZ-5S1-W");
        const keypad = list.find((d) => d.model === "C4-KP6-Z");
        const paddle = list.find((d) => d.model === "C4-DIM1-Z" && d.automation);
        if (!outlet || !keypad || !paddle) throw new Error("the demo house has these");
        const o = deviceDetail(snap, outlet.id, catalogue);
        expect(o?.ownLoads.map((x) => x.length)).toEqual([1, 1]);
        expect(o?.ownLoads[0][0]).not.toBe(o?.ownLoads[1][0]);
        expect(deviceDetail(snap, keypad.id, catalogue)?.ownLoads.every((x) => x.length === 0)).toBe(true);
        expect(control4OwnLoads(snap).has(ownLoads(snap, paddle.id)[0])).toBe(true);
    });

    it("give a dimmable outlet's receptacles a light each, and the receptacle's one button its switch", () => {
        const snap = demoSnapshot(fixtures);
        const own = (model: string) => {
            const d = listDevices(snap).find((x) => x.model === model);
            if (!d) throw new Error(`the demo house has a ${model}`);
            return deviceDetail(snap, d.id, catalogue)?.ownLoads;
        };
        const dimmable = own("LOZ-5D1-W");
        expect(dimmable?.map((x) => x.length)).toEqual([1, 1]);
        expect(dimmable?.flat().every((e) => e.startsWith("light."))).toBe(true);
        expect(dimmable?.[0][0]).not.toBe(dimmable?.[1][0]);
        expect(own("C4-V-ROSW120")).toEqual([[expect.stringMatching(/^switch\./)]]);
    });
});

describe("what a paddle drives, from the switch's own setting", () => {
    const setup = () => {
        const snap = demoSnapshot(fixtures);
        const list = listDevices(snap);
        const local = list.filter((d) => d.model === "C4-DIM1-Z" && d.automation);
        const stateOf = (id: string, re: RegExp) => snap.entities.find((e) => e.device_id === id && re.test(e.unique_id))?.entity_id ?? "";
        return {snap, list, local, stateOf};
    };

    it("reads a DIM1-Z's \"Paddle controls local load\": on, the paddle drives its load; off, it doesn't; unreadable, unknown", () => {
        const {snap, local, stateOf} = setup();
        const on = local.find((d) => snap.states[stateOf(d.id, /paddle_local_control/)]?.state === "on");
        const off = local.find((d) => snap.states[stateOf(d.id, /paddle_local_control/)]?.state === "off");
        if (!on || !off) throw new Error("the demo house has dimmers with local control on and off");
        expect(paddleDrives(snap, on.id, "C4-DIM1-Z", 2)).toEqual([true, true]);
        expect(paddleDrives(snap, off.id, "C4-DIM1-Z", 2)).toEqual([false, false]);
        snap.states[stateOf(off.id, /paddle_local_control/)] = {state: "unavailable"};
        expect(paddleDrives(snap, off.id, "C4-DIM1-Z", 2)).toEqual([null, null]);
    });

    it("reads an APD120's button behaviour per half: anything but event_only drives the load", () => {
        const {snap, list, stateOf} = setup();
        const apd = list.find((d) => d.model === "C4-APD120");
        if (!apd) throw new Error("the demo house has an APD120");
        expect(paddleDrives(snap, apd.id, "C4-APD120", 2)).toEqual([true, true]);
        snap.states[stateOf(apd.id, /bottom_button_behaviour/)] = {state: "event_only"};
        expect(paddleDrives(snap, apd.id, "C4-APD120", 2)).toEqual([true, false]);
        // a select the device doesn't have yet counts as its factory load_on / load_off, as the blueprint reads it
        snap.entities = snap.entities.filter((e) => !(e.device_id === apd.id && /top_button_behaviour/.test(e.unique_id)));
        expect(paddleDrives(snap, apd.id, "C4-APD120", 2)).toEqual([true, false]);
        const keypad = list.find((d) => d.model === "C4-KP3-Z");
        expect(keypad && paddleDrives(snap, keypad.id, "C4-KP3-Z", 3)).toEqual([null, null, null]);
        // an FPD120, which control4-z2m runs as an APD120, the same
        const fpd = list.find((d) => d.model === "C4-FPD120");
        if (!fpd) throw new Error("the demo house has an FPD120");
        snap.states[stateOf(fpd.id, /top_button_behaviour/)] = {state: "event_only"};
        expect(paddleDrives(snap, fpd.id, "C4-FPD120", 2)).toEqual([false, true]);
    });

    it("leaves a local-off switch's own load out: its smart-bulb power stays on, and only its Targets show", () => {
        const {snap, local, stateOf} = setup();
        const off = local.find((d) => snap.states[stateOf(d.id, /paddle_local_control/)]?.state === "off");
        if (!off) throw new Error("the demo house has a local-off dimmer");
        const own = ownLoads(snap, off.id)[0];
        expect(snap.states[own].state).toBe("on");
        const detail = deviceDetail(snap, off.id, catalogue);
        expect(detail?.paddle).toEqual([false, false]);
        expect(detail?.ownLoads).toEqual([[], []]);
        const load = devicePreviews(snap, catalogue)[off.id].load;
        expect(load?.parts.map((p) => p.name)).not.toContain(snap.states[own].attributes?.friendly_name);
    });

    it("names the other switches that work the same light: a pseudo 3-way's partners", () => {
        const {snap, local} = setup();
        const [a, b] = local;
        const auto = (id: string) => snap.automations.find((x) => x.inputs.c4_device === id);
        const aa = auto(a.id);
        const ba = auto(b.id);
        if (!aa || !ba) throw new Error("both have automations");
        aa.inputs = {...aa.inputs, b1_targets: ["light.stairs"], b2_targets: ["light.stairs"]};
        ba.inputs = {...ba.inputs, b1_targets: ["light.stairs"]};
        expect(deviceDetail(snap, a.id, catalogue)?.sharedWith).toContainEqual({id: b.id, name: b.name});
        expect(deviceDetail(snap, b.id, catalogue)?.sharedWith).toContainEqual({id: a.id, name: a.name});
    });
});
