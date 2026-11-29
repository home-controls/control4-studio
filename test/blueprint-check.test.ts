// Home Assistant's copy of a blueprint Studio edits against Studio's (src/server/blueprint-check.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";
import {Document, parseDocument} from "yaml";

import {INPUT_TAG} from "../src/model/catalogue";
import {blueprintContent, compareBlueprints} from "../src/server/blueprint-check";

const read = (file: string) => fs.readFileSync(path.resolve(__dirname, "..", "blueprints", file), "utf8");
const bundled = read("c4_device.yaml");
const at = "control4-z2m/c4_device.yaml";

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/**
 * A blueprint as Home Assistant writes it back when it saves one (blueprint/save, which Studio's install uses), as a
 * house's c4_remote showed: its own YAML style, `source_url` added, and every selector's defaults filled in.
 */
function asHomeAssistantSavesIt(yaml: string, change: (data: Record<string, unknown>) => void = () => {}): string {
    const data = parseDocument(yaml, {customTags: [INPUT_TAG as never]}).toJS() as Record<string, unknown>;
    (data.blueprint as Record<string, unknown>).source_url = "https://github.com/home-controls/control4-studio/blob/v0.6.0/blueprints/x.yaml";
    const fill = (node: unknown): void => {
        if (Array.isArray(node)) {
            for (const x of node) fill(x);
            return;
        }
        if (!isRecord(node)) return;
        for (const [k, v] of Object.entries(node)) {
            if (k === "selector" && isRecord(v)) {
                for (const [kind, s] of Object.entries(v)) {
                    const set = (isRecord(s) ? s : {}) as Record<string, unknown>;
                    v[kind] = set;
                    if (kind === "text") Object.assign(set, {multiline: set.multiline ?? false, multiple: set.multiple ?? false});
                    if (kind === "select") Object.assign(set, {multiple: set.multiple ?? false, custom_value: false, sort: false});
                    if (kind === "entity" || kind === "device" || kind === "area") {
                        set.multiple ??= false;
                        if (kind !== "device") set.reorder = false;
                        if (typeof set.domain === "string") set.domain = [set.domain];
                    }
                    if (kind === "number") Object.assign(set, {step: set.step ?? 1, mode: set.mode ?? "slider"});
                }
            } else fill(v);
        }
    };
    fill(data);
    change(data);
    const tag = {
        tag: "!input",
        identify: (v: unknown) => isRecord(v) && "__input" in v,
        resolve: (value: string) => ({__input: value}),
        stringify: (item: {value: unknown}) => String((item.value as {__input: string}).__input),
    };
    return new Document(data, {customTags: [tag as never]}).toString({lineWidth: 90, singleQuote: true});
}

describe("the blueprint check", () => {
    it("says the same blueprint is the same", () => {
        expect(compareBlueprints(at, bundled, bundled, "0.4.2")).toMatchObject({same: true, readable: true, onlyInstalled: [], onlyBundled: []});
    });

    it("says a copy Home Assistant rewrote when it saved it is the same, for both blueprints Studio installs", () => {
        for (const file of ["c4_device.yaml", "c4_remote.yaml"]) {
            const ours = read(file);
            const theirs = asHomeAssistantSavesIt(ours);
            expect(theirs).not.toBe(ours);
            expect(theirs).toContain("source_url:");
            expect(theirs).toContain("multiple: false");
            expect(blueprintContent(theirs), file).toBe(blueprintContent(ours));
            expect(compareBlueprints(`control4-z2m/${file}`, theirs, ours, "0.6.0"), file).toMatchObject({same: true, readable: true});
        }
    });

    it("still finds a real difference in a rewritten copy", () => {
        const ours = read("c4_remote.yaml");
        const theirs = asHomeAssistantSavesIt(ours, (data) => {
            const input = ((data.blueprint as Record<string, unknown>).input as Record<string, {input: Record<string, {default: unknown}>}>).menus_section
                .input;
            input.menu_timeout.default = 30;
        });
        expect(compareBlueprints("control4-z2m/c4_remote.yaml", theirs, ours, "0.6.0")).toMatchObject({same: false, changedDefaults: ["menu_timeout"]});
    });

    it("names the inputs one has and the other lacks, and the defaults that differ", () => {
        const installed = bundled
            .replace("        b1_hold:\n", "        b1_sparkle:\n          default: false\n          selector:\n            boolean: {}\n        b1_hold:\n")
            .replace(/ {8}b6_quad:\n {10}name: [^\n]*\n {10}default: \[\]\n {10}selector:\n {12}action: \{\}\n/, "")
            .replace(/(tap_response:\n {10}name: [^\n]*\n {10}default: )auto/, "$1fast");
        const s = compareBlueprints(at, installed, bundled, "0.4.2");
        expect(s).toMatchObject({same: false, readable: true, onlyInstalled: ["b1_sparkle"], onlyBundled: ["b6_quad"], changedDefaults: ["tap_response"]});
    });

    it("says when the installed blueprint can't be read", () => {
        expect(compareBlueprints(at, undefined, bundled, "0.4.2")).toMatchObject({same: false, readable: false});
    });
});
