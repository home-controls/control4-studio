// A device page's unsaved edits, as the browser keeps them (src/model/kept-draft.ts), and the move into Studio under way
// that comes back with them.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {readConfig} from "../src/model/device-config";
import type {DeviceMove} from "../src/model/device-move";
import {keepDraft, keptDraft} from "../src/model/kept-draft";

const catalogue = readCatalogue(fs.readFileSync(path.resolve(__dirname, "..", "blueprints", "c4_device.yaml"), "utf8"));
const config = (hold: boolean) => readConfig({c4_device: "a".repeat(32), b1_targets: ["light.cans"], b1_hold: hold}, catalogue);
const move = (...ids: string[]): DeviceMove => ({
    buttons: [{n: 1}],
    settings: {},
    moved: [],
    replaces: ids.map((id) => ({id, entityId: `automation.${id}`, alias: id})),
    left: [],
});
const now = (m: DeviceMove | null = null, baseHash = "h1") => ({baseHash, config: config(false), move: m});

describe("a kept draft", () => {
    it("comes back for the version it was made from, with nothing under way", () => {
        expect(keptDraft(keepDraft("h1", config(true), null), now())).toEqual({config: config(true), moving: null});
    });

    it("comes back with its move, so saving still turns off what it replaces", () => {
        const kept = keepDraft("h1", config(true), move("a", "b"));
        expect(keptDraft(kept, now(move("a", "b")))).toEqual({config: config(true), moving: move("a", "b")});
    });

    it("comes back turning off only what still can be, or as edits alone: a save must never be refused for the rest", () => {
        const kept = keepDraft("h1", config(true), move("a", "b"));
        expect(keptDraft(kept, now(move("b")))?.moving?.replaces.map((a) => a.id)).toEqual(["b"]);
        expect(keptDraft(kept, now())).toEqual({config: config(true), moving: null});
    });

    it("is none when nothing is kept, it can't be read, the automation has changed, or it changes nothing", () => {
        expect(keptDraft(null, now())).toBeNull();
        expect(keptDraft("{", now())).toBeNull();
        expect(keptDraft("null", now())).toBeNull();
        expect(keptDraft(keepDraft("h0", config(true), null), now())).toBeNull();
        expect(keptDraft(keepDraft("h1", config(false), null), now())).toBeNull();
    });
});
