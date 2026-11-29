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
import {deviceDetail, devicePreviews, listDevices} from "../src/server/inventory";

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

    it("say nothing about loads for a device that isn't set up", () => {
        const snap = demoSnapshot(fixtures);
        const unset = listDevices(snap).find((d) => !d.automation);
        expect(unset && devicePreviews(snap, catalogue)[unset.id].load).toBeNull();
    });
});
