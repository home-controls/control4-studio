// The copied control4-z2m contract is the one contract/control4-z2m.source.json names (tools/sync-contract.mjs).
import {createHash} from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import {expect, it} from "vitest";

const DIR = path.resolve(__dirname, "..", "contract");

it("is the control4-z2m contract its source file names, unedited", () => {
    const source = JSON.parse(fs.readFileSync(path.join(DIR, "control4-z2m.source.json"), "utf8"));
    const sha256 = createHash("sha256")
        .update(fs.readFileSync(path.join(DIR, "control4-z2m.json")))
        .digest("hex");
    expect(source.repo).toBe("home-controls/control4-z2m");
    expect(sha256).toBe(source.sha256);
});
