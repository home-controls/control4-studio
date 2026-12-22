// What Studio keeps in /data survives a write that fails and a file that can't be read (src/server/backups.ts,
// appearance.ts), and an automation's entities are found inside its templates (inventory.ts namedEntities).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";

import {fileAppearances} from "../src/server/appearance";
import {fileBackups, writeWhole} from "../src/server/backups";
import {namedEntities} from "../src/server/inventory";

const ID = "0123456789abcdef0123456789abcdef";
let dir: string;
beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "c4s-"));
});
afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(dir, {recursive: true, force: true});
});

/** The disk is full: half of what is written gets there. */
const fullDisk = () => {
    const write = fs.writeFileSync;
    return vi.spyOn(fs, "writeFileSync").mockImplementation((file, text) => {
        write(file, String(text).slice(0, 5));
        throw new Error("ENOSPC: no space left on device");
    });
};

describe("a write that fails", () => {
    it("leaves no half of a backup, which would push a good one out of the ten kept", () => {
        const backups = fileBackups(dir);
        const disk = fullDisk();
        expect(() => backups.write("c4_hall", {alias: "Hall"})).toThrow("ENOSPC");
        disk.mockRestore();
        expect(fs.readdirSync(path.join(dir, "c4_hall"))).toEqual([]);
        backups.write("c4_hall", {alias: "Hall"});
        expect(backups.list("c4_hall").map((b) => b.config.alias)).toEqual(["Hall"]);
    });

    it("leaves the file that was there", () => {
        const file = path.join(dir, "x.json");
        writeWhole(file, "before");
        const disk = fullDisk();
        expect(() => writeWhole(file, "after")).toThrow("ENOSPC");
        disk.mockRestore();
        expect(fs.readFileSync(file, "utf8")).toBe("before");
    });

    it("leaves a device's look as it was, in what is held too", () => {
        const looks = fileAppearances(path.join(dir, "appearance.json"));
        looks.set(ID, {finish: "Ivory"});
        const disk = fullDisk();
        expect(() => looks.set(ID, {finish: "Black"})).toThrow("ENOSPC");
        disk.mockRestore();
        expect(looks.get(ID)?.finish).toBe("Ivory");
    });
});

describe("looks that can't be read", () => {
    it("are kept aside before the next one set writes the file again", () => {
        const file = path.join(dir, "appearance.json");
        fs.writeFileSync(file, '{"broken": ');
        vi.spyOn(console, "log").mockImplementation(() => {});
        const looks = fileAppearances(file);
        looks.set(ID, {finish: "Ivory"});
        expect(fs.readFileSync(`${file}.unreadable`, "utf8")).toBe('{"broken": ');
        expect(fileAppearances(file).get(ID)?.finish).toBe("Ivory");
    });
});

describe("looks that can't even be kept aside", () => {
    it("don't stop the page", () => {
        const file = path.join(dir, "appearance.json");
        fs.writeFileSync(file, "{");
        vi.spyOn(console, "log").mockImplementation(() => {});
        vi.spyOn(fs, "copyFileSync").mockImplementation(() => {
            throw new Error("EACCES: permission denied");
        });
        expect(fileAppearances(file).all()).toEqual({});
    });
});

describe("the entities an automation names", () => {
    it("are found after a word in a template", () => {
        expect(namedEntities({b1_tap: [{condition: "template", value_template: "{{ not light.hall in lit and is_state('switch.fan', 'on') }}"}]})).toEqual([
            "light.hall",
            "switch.fan",
        ]);
    });
});
