// Home Assistant's c4_device blueprint against Studio's copy (src/server/blueprint-check.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {compareBlueprints} from "../src/server/blueprint-check";

const bundled = fs.readFileSync(path.resolve(__dirname, "..", "blueprints", "c4_device.yaml"), "utf8");
const at = "control4-z2m/c4_device.yaml";

describe("the blueprint check", () => {
    it("says the same blueprint is the same", () => {
        expect(compareBlueprints(at, bundled, bundled, "v0.4.1")).toMatchObject({same: true, readable: true, onlyInstalled: [], onlyBundled: []});
    });

    it("names the inputs one has and the other lacks, and the defaults that differ", () => {
        const installed = bundled
            .replace("        b1_hold:\n", "        b1_sparkle:\n          default: false\n          selector:\n            boolean: {}\n        b1_hold:\n")
            .replace(/ {8}b6_quad:\n {10}name: [^\n]*\n {10}default: \[\]\n {10}selector:\n {12}action: \{\}\n/, "")
            .replace(/(tap_response:\n {10}name: [^\n]*\n {10}default: )auto/, "$1fast");
        const s = compareBlueprints(at, installed, bundled, "v0.4.1");
        expect(s).toMatchObject({same: false, readable: true, onlyInstalled: ["b1_sparkle"], onlyBundled: ["b6_quad"], changedDefaults: ["tap_response"]});
    });

    it("says when the installed blueprint can't be read", () => {
        expect(compareBlueprints(at, undefined, bundled, "v0.4.1")).toMatchObject({same: false, readable: false});
    });
});
