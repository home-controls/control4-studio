// The copied c4_device blueprint is the one blueprints/c4_device.source.json names (tools/sync-blueprint.mjs).
import {createHash} from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import {expect, it} from "vitest";

const DIR = path.resolve(__dirname, "..", "blueprints");

it("is the control4-z2m blueprint its source file names, unedited", () => {
    const source = JSON.parse(fs.readFileSync(path.join(DIR, "c4_device.source.json"), "utf8"));
    const sha256 = createHash("sha256")
        .update(fs.readFileSync(path.join(DIR, "c4_device.yaml")))
        .digest("hex");
    expect(source.repo).toBe("home-controls/control4-z2m");
    expect(sha256).toBe(source.sha256);
});
