// What a save replaced, kept (src/server/backups.ts): the last 10 per automation, in memory and as files, and a write
// to Home Assistant with what it replaces kept (`replacing`): a refused write leaves no backup, and nothing is written
// to Home Assistant when the backup can't be.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {afterAll, describe, expect, it} from "vitest";

import {BackupError, type Backups, fileBackups, freeTime, KEEP, memoryBackups, replacing} from "../src/server/backups";
import type {StoredConfig} from "../src/server/save";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "c4s-backups-"));
afterAll(() => fs.rmSync(dir, {recursive: true, force: true}));

const config = (n: number): StoredConfig => ({id: "a", alias: `Version ${n}`, use_blueprint: {path: "control4/c4_device.yaml", input: {n}}});
const aliases = (b: Backups, id: string) => b.list(id).map((x) => x.config.alias);

const KINDS: [string, () => Backups][] = [
    ["in memory", memoryBackups],
    ["as files", () => fileBackups(fs.mkdtempSync(path.join(dir, "files-")))],
];

describe.each(KINDS)("backups %s", (_kind, make) => {
    it("list what was kept, newest first, each automation's apart", () => {
        const b = make();
        expect(b.list("a")).toEqual([]);
        const first = b.write("a", config(1));
        const second = b.write("a", config(2));
        b.write("other", config(9));
        expect(b.list("a")).toEqual([
            {at: second, config: config(2)},
            {at: first, config: config(1)},
        ]);
        expect(aliases(b, "other")).toEqual(["Version 9"]);
    });

    it("give two kept in the same millisecond each a time of its own", () => {
        const b = make();
        const times = [1, 2, 3].map((n) => b.write("a", config(n)));
        expect(new Set(times).size).toBe(3);
        expect([...times].sort()).toEqual(times);
        expect(aliases(b, "a")).toEqual(["Version 3", "Version 2", "Version 1"]);
    });

    it("keep everything until pruned, then the last 10", () => {
        const b = make();
        for (let n = 1; n <= KEEP + 3; n++) b.write("a", config(n));
        expect(b.list("a")).toHaveLength(KEEP + 3);
        b.prune("a");
        expect(aliases(b, "a")).toEqual(Array.from({length: KEEP}, (_, i) => `Version ${KEEP + 3 - i}`));
        b.prune("never kept");
    });

    it("take one back by its time, and only that one", () => {
        const b = make();
        b.write("a", config(1));
        const second = b.write("a", config(2));
        b.write("a", config(3));
        b.remove("a", second);
        b.remove("a", "2020-01-01T00:00:00.000Z");
        b.remove("a", "../../elsewhere");
        expect(aliases(b, "a")).toEqual(["Version 3", "Version 1"]);
    });

    it("add one kept elsewhere under its own time, in its place by time, and never twice", () => {
        const b = make();
        const now = b.write("a", config(3));
        expect(b.add("a", "2026-01-02T03:04:05.678Z", config(2))).toBe(true);
        expect(b.add("a", "2025-06-01T00:00:00.000Z", config(1))).toBe(true);
        expect(b.list("a")).toEqual([
            {at: now, config: config(3)},
            {at: "2026-01-02T03:04:05.678Z", config: config(2)},
            {at: "2025-06-01T00:00:00.000Z", config: config(1)},
        ]);
        // one is kept at that time already: the one here stays
        expect(b.add("a", "2026-01-02T03:04:05.678Z", config(9))).toBe(false);
        expect(b.add("a", now, config(9))).toBe(false);
        expect(aliases(b, "a")).toEqual(["Version 3", "Version 2", "Version 1"]);
    });

    it("add nothing under a time Studio wouldn't write, wherever it points", () => {
        const b = make();
        for (const at of [
            "",
            "yesterday",
            "2026-01-02",
            "2026-01-02T03:04:05Z",
            "2026-13-45T03:04:05.678Z",
            "../../elsewhere",
            "2026-01-02T03:04:05.678Z/../x",
        ])
            expect(b.add("a", at, config(1)), at).toBe(false);
        expect(b.list("a")).toEqual([]);
    });

    it("prune by time, whichever way each was kept", () => {
        const b = make();
        for (let n = 1; n <= KEEP; n++) b.write("a", config(n));
        // older than all ten: it goes; then one newer than all of them: the oldest written goes
        b.add("a", "2001-01-01T00:00:00.000Z", config(0));
        b.prune("a");
        expect(aliases(b, "a")).toEqual(Array.from({length: KEEP}, (_, i) => `Version ${KEEP - i}`));
        b.add("a", "2999-01-01T00:00:00.000Z", config(99));
        b.prune("a");
        expect(aliases(b, "a")).toEqual(["Version 99", ...Array.from({length: KEEP - 1}, (_, i) => `Version ${KEEP - i}`)]);
    });
});

describe("a time no kept copy has", () => {
    it("is now, or the first millisecond after that is free", () => {
        const now = Date.parse("2026-01-02T03:04:05.678Z");
        expect(freeTime(() => false, now)).toBe("2026-01-02T03:04:05.678Z");
        const taken = new Set(["2026-01-02T03:04:05.678Z", "2026-01-02T03:04:05.679Z"]);
        expect(freeTime((t) => taken.has(t), now)).toBe("2026-01-02T03:04:05.680Z");
    });
});

describe("a write to Home Assistant, with what it replaces kept", () => {
    /** Backups with ten kept already, and a write of the eleventh. */
    function full() {
        const backups = memoryBackups();
        for (let n = 1; n <= KEEP; n++) backups.write("a", config(n));
        return {backups, before: aliases(backups, "a"), keep: () => backups.write("a", config(KEEP + 1))};
    }
    const refused = () => Promise.reject(new Error("Home Assistant refused the automation: no"));

    it("keeps the copy before the write is sent, and removes the oldest once it went through", async () => {
        const {backups, before, keep} = full();
        let keptAtWrite: (string | undefined)[] = [];
        const written = await replacing({
            backups,
            id: "a",
            keep,
            write: async () => {
                keptAtWrite = aliases(backups, "a");
                return "written";
            },
            unchanged: async () => false,
        });
        expect(written).toBe("written");
        expect(keptAtWrite).toEqual([`Version ${KEEP + 1}`, ...before]);
        expect(aliases(backups, "a")).toEqual([`Version ${KEEP + 1}`, ...before.slice(0, -1)]);
    });

    it("leaves no backup of a write Home Assistant refused, and none of the 10 is gone", async () => {
        const {backups, before, keep} = full();
        await expect(replacing({backups, id: "a", keep, write: refused, unchanged: async () => true})).rejects.toThrow(
            "Home Assistant refused the automation: no",
        );
        expect(aliases(backups, "a")).toEqual(before);
    });

    it("keeps the backup of a write that failed but changed Home Assistant, or may have", async () => {
        for (const unchanged of [async () => false, () => Promise.reject(new Error("can't read"))]) {
            const {backups, before, keep} = full();
            await expect(replacing({backups, id: "a", keep, write: refused, unchanged})).rejects.toThrow("refused");
            expect(aliases(backups, "a")).toEqual([`Version ${KEEP + 1}`, ...before]);
        }
    });

    it("never sends the write when the backup can't be kept, and says why", async () => {
        let sent = false;
        const write = async () => {
            sent = true;
        };
        const keep = () => {
            throw new Error("ENOSPC: no space left on device");
        };
        const failed = replacing({backups: memoryBackups(), id: "a", keep, write, unchanged: async () => true});
        await expect(failed).rejects.toBeInstanceOf(BackupError);
        await expect(failed).rejects.toThrow("Nothing was changed: Studio couldn't keep a copy of what this replaces (ENOSPC: no space left on device).");
        expect(sent).toBe(false);
    });

    it("writes with nothing to keep (a new automation), and prunes nothing", async () => {
        const {backups, before} = full();
        backups.write("a", config(KEEP + 1));
        await replacing({backups, id: "a", keep: () => undefined, write: async () => {}, unchanged: async () => true});
        expect(aliases(backups, "a")).toEqual([`Version ${KEEP + 1}`, ...before]);
    });

    it("still answers a write that went through when the oldest can't be removed", async () => {
        const backups = {
            ...memoryBackups(),
            prune: () => {
                throw new Error("EBUSY");
            },
        };
        await expect(
            replacing({backups, id: "a", keep: () => backups.write("a", config(1)), write: async () => "written", unchanged: async () => true}),
        ).resolves.toBe("written");
        expect(aliases(backups, "a")).toEqual(["Version 1"]);
    });
});
