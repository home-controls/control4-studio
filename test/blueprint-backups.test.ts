// A blueprint's earlier copies (src/server/blueprint-backups.ts): the last 10 of each blueprint Studio installs, in
// memory and as the files /data/blueprint-backups has always had; how the page lists them; and installing Studio's copy
// and putting an earlier one back, on the demo house, for all three blueprints.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {afterAll, describe, expect, it} from "vitest";

import type {Inputs} from "../src/model/device-config";
import {KEEP} from "../src/server/backups";
import {
    type BlueprintBackups,
    copiesOf,
    fileBlueprintBackups,
    type Installing,
    installCopy,
    memoryBlueprintBackups,
    putBack,
    STUDIO_BLUEPRINTS,
} from "../src/server/blueprint-backups";
import {compareBlueprints} from "../src/server/blueprint-check";
import {demoSnapshot} from "../src/server/demo";
import {demoStore, type Store, type StudioBlueprint} from "../src/server/store";

const ROOT = path.resolve(__dirname, "..");
const bundled = (b: StudioBlueprint) => fs.readFileSync(path.join(ROOT, "blueprints", `${b}.yaml`), "utf8");
const BUNDLED: Record<StudioBlueprint, string> = {
    c4_device: bundled("c4_device"),
    c4_remote: bundled("c4_remote"),
    c4_kp_led_notify: bundled("c4_kp_led_notify"),
};
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "c4s-blueprints-"));
afterAll(() => fs.rmSync(dir, {recursive: true, force: true}));
const folder = () => fs.mkdtempSync(path.join(dir, "copies-"));

const KINDS: [string, () => BlueprintBackups][] = [
    ["in memory", memoryBlueprintBackups],
    ["as files", () => fileBlueprintBackups(folder())],
];

describe.each(KINDS)("a blueprint's earlier copies %s", (_kind, make) => {
    it("list what was kept, newest first, each blueprint's apart", () => {
        const b = make();
        for (const name of STUDIO_BLUEPRINTS) expect(b.list(name)).toEqual([]);
        const first = b.write("c4_device", "blueprint: 1\n");
        const second = b.write("c4_device", "blueprint: 2\n");
        b.write("c4_remote", "blueprint: remote\n");
        expect(b.list("c4_device")).toEqual([
            {at: second, yaml: "blueprint: 2\n"},
            {at: first, yaml: "blueprint: 1\n"},
        ]);
        expect(b.list("c4_remote").map((c) => c.yaml)).toEqual(["blueprint: remote\n"]);
        expect(b.list("c4_kp_led_notify")).toEqual([]);
    });

    it("keep everything until pruned, then the last 10 of that blueprint", () => {
        const b = make();
        for (let n = 1; n <= KEEP + 2; n++) b.write("c4_device", `blueprint: ${n}\n`);
        b.write("c4_remote", "blueprint: remote\n");
        b.prune("c4_device");
        expect(b.list("c4_device").map((c) => c.yaml)).toEqual(Array.from({length: KEEP}, (_, i) => `blueprint: ${KEEP + 2 - i}\n`));
        expect(b.list("c4_remote")).toHaveLength(1);
    });

    it("take one back by its time", () => {
        const b = make();
        const first = b.write("c4_remote", "blueprint: 1\n");
        b.write("c4_remote", "blueprint: 2\n");
        b.remove("c4_remote", first);
        b.remove("c4_device", first);
        expect(b.list("c4_remote").map((c) => c.yaml)).toEqual(["blueprint: 2\n"]);
    });
});

describe("the files in /data/blueprint-backups", () => {
    it("are listed and pruned as before this was built: <time>-<blueprint>.yaml, written by an install", () => {
        const at = folder();
        // as main.ts wrote them: the time with - for : and ., then the blueprint file's name
        for (let day = 1; day <= KEEP + 1; day++)
            fs.writeFileSync(path.join(at, `2026-01-${String(day).padStart(2, "0")}T03-04-05-678Z-c4_device.yaml`), `old ${day}\n`);
        fs.writeFileSync(path.join(at, "2026-02-01T00-00-00-000Z-c4_remote.yaml"), "old remote\n");
        fs.writeFileSync(path.join(at, "notes.txt"), "not a copy");
        fs.writeFileSync(path.join(at, "2026-02-01T00-00-00-000Z-other.yaml"), "not Studio's");
        const b = fileBlueprintBackups(at);
        expect(b.list("c4_device")).toHaveLength(KEEP + 1);
        expect(b.list("c4_device")[0]).toEqual({at: "2026-01-11T03:04:05.678Z", yaml: "old 11\n"});
        expect(b.list("c4_remote")).toEqual([{at: "2026-02-01T00:00:00.000Z", yaml: "old remote\n"}]);
        expect(b.list("c4_kp_led_notify")).toEqual([]);

        // the next install's copy is named the same way, and the oldest go
        const now = b.write("c4_device", "new\n");
        b.prune("c4_device");
        expect(fs.readdirSync(at).filter((f) => f.endsWith("-c4_device.yaml"))).toHaveLength(KEEP);
        expect(fs.existsSync(path.join(at, `${now.replace(/[:.]/g, "-")}-c4_device.yaml`))).toBe(true);
        expect(b.list("c4_device").map((c) => c.yaml)).toEqual(["new\n", ...Array.from({length: KEEP - 1}, (_, i) => `old ${KEEP + 1 - i}\n`)]);
        // what isn't a copy of that blueprint stays
        expect(fs.readdirSync(at).sort()).toEqual(
            expect.arrayContaining(["notes.txt", "2026-02-01T00-00-00-000Z-other.yaml", "2026-02-01T00-00-00-000Z-c4_remote.yaml"]),
        );
    });

    it("are in a folder made when the first copy is kept", () => {
        const at = path.join(folder(), "not", "there", "yet");
        const b = fileBlueprintBackups(at);
        expect(b.list("c4_device")).toEqual([]);
        b.prune("c4_device");
        b.write("c4_device", "blueprint: 1\n");
        expect(b.list("c4_device")).toHaveLength(1);
    });
});

/** The older c4_device the demo house starts with: one input fewer, one default different. */
const older = (yaml: string) =>
    yaml
        .replace(/ {8}b6_quad:\n {10}name: [^\n]*\n {10}default: \[\]\n {10}selector:\n {12}action: \{\}\n/, "")
        .replace(/(tap_response:\n {10}name: [^\n]*\n {10}default: )auto/, "$1fast");

/** A blueprint with the same inputs and other rules: how its runs queue. */
const otherRules = (yaml: string) => yaml.replace(/^mode: \w+$/m, "mode: single");

describe("the list of earlier copies", () => {
    it("says how each differs from Studio's copy, and which one Home Assistant has now", async () => {
        const b = memoryBlueprintBackups();
        const ours = BUNDLED.c4_device;
        const old = older(ours);
        const extra = ours.replace(
            "        b1_hold:\n",
            "        b1_sparkle:\n          default: false\n          selector:\n            boolean: {}\n        b1_hold:\n",
        );
        const rules = otherRules(ours);
        expect(rules).not.toBe(ours);
        const times = [old, extra, rules, ours].map((yaml) => b.write("c4_device", yaml));
        expect(await copiesOf(b, "c4_device", old, ours)).toEqual([
            {at: times[3], current: false, studios: true, onlyCopy: [], onlyStudio: [], changedDefaults: []},
            {at: times[2], current: false, studios: false, onlyCopy: [], onlyStudio: [], changedDefaults: []},
            {at: times[1], current: false, studios: false, onlyCopy: ["b1_sparkle"], onlyStudio: [], changedDefaults: []},
            {at: times[0], current: true, studios: false, onlyCopy: [], onlyStudio: ["b6_quad"], changedDefaults: ["tap_response"]},
        ]);
        // Home Assistant's copy unread (outside the add-on): none is known to be the one it has
        expect((await copiesOf(b, "c4_device", undefined, ours)).map((c) => c.current)).toEqual([false, false, false, false]);
        // a copy that isn't YAML any more is still listed
        b.write("c4_device", "blueprint: [");
        expect((await copiesOf(b, "c4_device", ours, ours))[0]).toMatchObject({current: false, studios: false});
        expect((await copiesOf(b, "c4_device", ours, ours))[1]).toMatchObject({current: true, studios: true});
    });

    it("knows the copy Home Assistant rewrote when it saved it", async () => {
        const b = memoryBlueprintBackups();
        const ours = BUNDLED.c4_kp_led_notify;
        // as Home Assistant saves one: where it came from added, in its own words
        const theirs = ours.replace("blueprint:\n", "blueprint:\n  source_url: https://example.test/c4_kp_led_notify.yaml\n");
        expect(theirs).not.toBe(ours);
        b.write("c4_kp_led_notify", ours);
        expect(await copiesOf(b, "c4_kp_led_notify", theirs, ours)).toMatchObject([{current: true, studios: true}]);
    });
});

describe("installing a copy, and putting one back", () => {
    /** The demo house, with its older c4_device, and the other two blueprints another copy too. */
    function house() {
        const store = demoStore(() => demoSnapshot(fixtures), BUNDLED.c4_device, otherRules(BUNDLED.c4_remote), otherRules(BUNDLED.c4_kp_led_notify));
        const at = async (blueprint: StudioBlueprint): Promise<Installing> => {
            const p = `control4/${blueprint}.yaml`;
            return {blueprint, path: p, replaced: await store.installedBlueprint(p), read: store.installedBlueprint};
        };
        return {store, at, has: (blueprint: StudioBlueprint) => store.installedBlueprint(`control4/${blueprint}.yaml`)};
    }

    it.each(STUDIO_BLUEPRINTS)("installs Studio's %s with the replaced copy kept, then puts that copy back", async (blueprint) => {
        const {store, at, has} = house();
        const backups = memoryBlueprintBackups();
        const before = await has(blueprint);
        expect(before).not.toBe(BUNDLED[blueprint]);

        expect(await installCopy(store, backups, await at(blueprint), BUNDLED[blueprint], "https://example.test/blueprint.yaml")).toEqual({ok: true});
        expect(await has(blueprint)).toBe(BUNDLED[blueprint]);
        expect(backups.list(blueprint).map((c) => c.yaml)).toEqual([before]);
        for (const other of STUDIO_BLUEPRINTS.filter((b) => b !== blueprint)) expect(backups.list(other)).toEqual([]);

        // put back: Home Assistant has the earlier copy again, and Studio's, which it replaced, is kept too
        const [kept] = backups.list(blueprint);
        expect(await putBack(store, backups, await at(blueprint), kept.at)).toEqual({ok: true});
        expect(await has(blueprint)).toBe(before);
        expect(backups.list(blueprint).map((c) => c.yaml)).toEqual([BUNDLED[blueprint], before]);
        expect((await copiesOf(backups, blueprint, await has(blueprint), BUNDLED[blueprint])).map((c) => [c.current, c.studios])).toEqual([
            [false, true],
            [true, false],
        ]);
        // and Studio's copy can be put back the same way
        expect(await putBack(store, backups, await at(blueprint), backups.list(blueprint)[0].at)).toEqual({ok: true});
        expect(compareBlueprints("", await has(blueprint), BUNDLED[blueprint], "")).toMatchObject({same: true});
        expect(backups.list(blueprint)).toHaveLength(3);
    });

    it("puts a copy back as it was, saying itself where it came from", async () => {
        const {store, at} = house();
        const backups = memoryBlueprintBackups();
        const calls: unknown[][] = [];
        const recording: Store = {...store, installBlueprint: async (...args) => void calls.push(args)};
        await installCopy(recording, backups, await at("c4_remote"), BUNDLED.c4_remote, "https://example.test/c4_remote.yaml");
        await putBack(recording, backups, await at("c4_remote"), backups.list("c4_remote")[0].at);
        expect(calls).toEqual([
            ["control4/c4_remote.yaml", BUNDLED.c4_remote, "https://example.test/c4_remote.yaml"],
            ["control4/c4_remote.yaml", otherRules(BUNDLED.c4_remote), undefined],
        ]);
    });

    it("keeps the last 10: the eleventh install removes the oldest copy", async () => {
        const {store, at, has} = house();
        const backups = memoryBlueprintBackups();
        for (let n = 1; n <= KEEP + 1; n++) await installCopy(store, backups, await at("c4_device"), `blueprint: ${n}\n`);
        expect(await has("c4_device")).toBe(`blueprint: ${KEEP + 1}\n`);
        const kept = backups.list("c4_device").map((c) => c.yaml);
        expect(kept).toHaveLength(KEEP);
        expect(kept[0]).toBe(`blueprint: ${KEEP}\n`);
        // the demo's own older copy, the first one replaced, is the one that went
        expect(kept.at(-1)).toBe("blueprint: 1\n");
    });

    it("installs a blueprint Home Assistant doesn't have yet (or Studio can't read) with nothing to keep", async () => {
        const {store, at, has} = house();
        const backups = memoryBlueprintBackups();
        expect(await installCopy(store, backups, {...(await at("c4_remote")), replaced: undefined}, BUNDLED.c4_remote)).toEqual({ok: true});
        expect(await has("c4_remote")).toBe(BUNDLED.c4_remote);
        expect(backups.list("c4_remote")).toEqual([]);
    });

    it("refuses a put-back that names no copy Studio has, and changes nothing", async () => {
        const {store, at, has} = house();
        const backups = memoryBlueprintBackups();
        const before = await has("c4_device");
        await installCopy(store, backups, await at("c4_device"), BUNDLED.c4_device);
        const [kept] = backups.list("c4_device");
        expect(await putBack(store, backups, await at("c4_device"), "2020-01-01T00:00:00.000Z")).toMatchObject({ok: false, status: 404});
        // another blueprint's copy is not this one's
        expect(await putBack(store, backups, await at("c4_remote"), kept.at)).toMatchObject({ok: false, status: 404});
        for (const time of [undefined, null, 5, {at: kept.at}, [kept.at]])
            expect(await putBack(store, backups, await at("c4_device"), time)).toMatchObject({ok: false, status: 400});
        expect(await has("c4_device")).toBe(BUNDLED.c4_device);
        expect(backups.list("c4_device").map((c) => c.yaml)).toEqual([before]);
    });

    it("says so when the server can't install blueprints", async () => {
        const {store, at} = house();
        const backups = memoryBlueprintBackups();
        const reading: Store = {...store, installBlueprint: undefined};
        expect(await installCopy(reading, backups, await at("c4_device"), BUNDLED.c4_device)).toMatchObject({ok: false, status: 501});
        expect(backups.list("c4_device")).toEqual([]);
    });

    it("leaves no copy of an install Home Assistant refused, and none of the 10 is gone", async () => {
        const {store, at, has} = house();
        const backups = memoryBlueprintBackups();
        for (let n = 1; n <= KEEP; n++) backups.write("c4_device", `blueprint: ${n}\n`);
        const kept = backups.list("c4_device");
        const before = await has("c4_device");
        const refusing: Store = {
            ...store,
            installBlueprint: async () => {
                throw new Error("Home Assistant refused a command");
            },
        };
        await expect(installCopy(refusing, backups, await at("c4_device"), BUNDLED.c4_device)).rejects.toThrow("Home Assistant refused a command");
        await expect(putBack(refusing, backups, await at("c4_device"), kept[0].at)).rejects.toThrow("Home Assistant refused a command");
        expect(await has("c4_device")).toBe(before);
        expect(backups.list("c4_device")).toEqual(kept);
    });

    it("keeps the copy when an install failed after it replaced the blueprint (the reload failed)", async () => {
        const {store, at, has} = house();
        const backups = memoryBlueprintBackups();
        const before = await has("c4_device");
        const halfway: Store = {
            ...store,
            installBlueprint: async (p, yaml) => {
                await store.installBlueprint?.(p, yaml);
                throw new Error("the connection to Home Assistant dropped");
            },
        };
        await expect(installCopy(halfway, backups, await at("c4_device"), BUNDLED.c4_device)).rejects.toThrow("dropped");
        expect(await has("c4_device")).toBe(BUNDLED.c4_device);
        expect(backups.list("c4_device").map((c) => c.yaml)).toEqual([before]);
    });

    it("installs nothing when the replaced copy can't be kept, and says why", async () => {
        const {store, at, has} = house();
        const before = await has("c4_device");
        const full: BlueprintBackups = {
            ...memoryBlueprintBackups(),
            write: () => {
                throw new Error("ENOSPC: no space left on device");
            },
        };
        expect(await installCopy(store, full, await at("c4_device"), BUNDLED.c4_device)).toEqual({
            ok: false,
            status: 500,
            error: "Nothing was changed: Studio couldn't keep a copy of what this replaces (ENOSPC: no space left on device).",
        });
        expect(await has("c4_device")).toBe(before);
    });
});
