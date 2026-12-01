// Export and import of what Studio keeps (src/server/export-import.ts), on the demo house: an export from one house
// imported into a second, fresh one (the stable add-on's into the pre-release add-on's), a device whose id changed, a
// file that is refused, a write that fails; and the two routes over a real connection, with the import's own size limit.
import fs from "node:fs";
import http from "node:http";
import type {AddressInfo} from "node:net";
import os from "node:os";
import path from "node:path";

import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {type Inputs, readConfig} from "../src/model/device-config";
import {IMPORT_MAX_BYTES, type ImportSummary, type StudioExport} from "../src/model/studio-export";
import {MAX_BODY, readBody, send, sendFile, sendThrown} from "../src/server/answers";
import {type Appearances, memoryAppearances} from "../src/server/appearance";
import {type Backups, fileBackups, KEEP, memoryBackups} from "../src/server/backups";
import {DEMO_LOOKS, demoSnapshot} from "../src/server/demo";
import {exportFile, exportName, type ImportResult, importFile, type Kept} from "../src/server/export-import";
import {type HaSnapshot, listDevices} from "../src/server/inventory";
import {listRemotes} from "../src/server/remotes";
import {configHash, type StoredConfig} from "../src/server/save";
import {demoStore, saveDevice} from "../src/server/store";

const ROOT = path.resolve(__dirname, "..");
const blueprint = (name: string) => fs.readFileSync(path.join(ROOT, "blueprints", `${name}.yaml`), "utf8");
const catalogue = readCatalogue(blueprint("c4_device"));
const alertCatalogue = readCatalogue(blueprint("c4_kp_led_notify"));
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "c4s-export-"));
afterAll(() => fs.rmSync(dir, {recursive: true, force: true}));

/** Now: a save keeps what it replaced under the time it really is. */
const NOW = Date.now();
const TODAY = new Date(NOW).toISOString();
const demoId = (n: number) => n.toString(16).padStart(32, "0");
/** The demo's black keypad with engravings, and its Light Almond one. */
const KEYPAD = demoId(9);
const ALMOND = demoId(1);

/** A house as Studio has it: the demo's devices, and what this add-on keeps (nothing, unless given). */
function house(o: {looks?: Appearances; backups?: Backups; snap?: HaSnapshot} = {}): Kept & {snap: HaSnapshot} {
    return {snap: o.snap ?? demoSnapshot(fixtures, NOW), looks: o.looks ?? memoryAppearances(), backups: o.backups ?? memoryBackups(), alertCatalogue};
}

/** The stable add-on's house: the demo's two looks, and earlier versions of a device's, a remote's and an alert's automation. */
async function stable() {
    const store = demoStore(() => demoSnapshot(fixtures, NOW));
    const backups = memoryBackups();
    const looks = memoryAppearances(DEMO_LOOKS);
    const snap = await store.snapshot();
    const keypad = listDevices(snap).find((d) => d.id === KEYPAD);
    const automation = keypad?.automation?.id ?? "";
    // a real save: what it replaced is the keypad's earlier version
    const stored = await store.storedConfig(automation);
    const config = readConfig(stored?.use_blueprint?.input ?? {}, catalogue);
    config.buttons[0].hold = !config.buttons[0].hold;
    const saved = await saveDevice(store, catalogue, KEYPAD, {config, baseHash: configHash(stored)}, backups);
    if (!saved.ok) throw new Error(saved.error);
    const remote = listRemotes(snap).find((r) => r.automation);
    const alert = snap.ledAlerts[0];
    const remoteConfig = (await store.storedConfig(remote?.automation?.id ?? "")) as StoredConfig;
    const alertConfig = (await store.storedConfig(alert.id)) as StoredConfig;
    backups.add(remote?.automation?.id ?? "", "2026-10-01T09:00:00.000Z", remoteConfig);
    backups.add(alert.id, "2026-10-02T09:00:00.000Z", alertConfig);
    return {kept: {snap: await store.snapshot(), looks, backups, alertCatalogue}, automation, stored, remote: remote?.automation?.id ?? "", alert: alert.id};
}

const text = (file: unknown) => JSON.stringify(file, null, 2);
/** An import, which the test expects to be read. */
function imported(kept: Kept, file: unknown, o: {replace?: boolean; apply?: boolean} = {}): {applied: boolean; summary: ImportSummary} {
    const r = importFile(kept, {text: typeof file === "string" ? file : text(file), ...o}, NOW);
    if (!r.ok) throw new Error(r.error);
    return {applied: r.applied, summary: r.summary};
}
const itemOf = (summary: ImportSummary, name: string) => summary.items.find((i) => i.name === name);
/** What a house keeps, without when it was exported. */
const keptIn = (kept: Kept) => ({...exportFile(kept, "0.8.0", NOW), exported: ""});

describe("an export", () => {
    it("has each device's look, and each automation's earlier versions under its device, remote or alert", async () => {
        const {kept, automation, stored, remote, alert} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        expect(file).toMatchObject({format: "control4-studio-export", version: 1, studio: "0.8.0", exported: TODAY});
        const keypad = file.devices.find((d) => d.id === KEYPAD);
        expect(keypad).toMatchObject({
            ieee: expect.stringMatching(/^0x[0-9a-f]{16}$/),
            name: "Keypad 9",
            model: "C4-KC120277",
            appearance: DEMO_LOOKS[KEYPAD],
            automation,
        });
        expect(keypad?.earlier?.map((v) => v.config)).toEqual([stored]);
        expect(file.devices.find((d) => d.id === ALMOND)).toMatchObject({appearance: {finish: "Light Almond"}});
        // only what Studio keeps something for
        expect(file.devices).toHaveLength(2);
        expect(file.remotes.map((r) => [r.automation, r.earlier?.map((v) => v.at)])).toEqual([[remote, ["2026-10-01T09:00:00.000Z"]]]);
        expect(file.alerts).toMatchObject([{id: alert, name: "Garage door open", devices: [{name: "Dimmer 20"}], earlier: [{at: "2026-10-02T09:00:00.000Z"}]}]);
        expect(exportName(file)).toBe(`control4-studio-export-${TODAY.slice(0, 10)}.json`);
    });

    it("changes nothing, and is empty for a house Studio keeps nothing for", async () => {
        const {kept} = await stable();
        const before = text(keptIn(kept));
        exportFile(kept, "0.8.0", NOW);
        expect(text(keptIn(kept))).toBe(before);
        expect(exportFile(house(), "0.8.0", NOW)).toMatchObject({devices: [], remotes: [], alerts: []});
    });
});

describe("an import into a second, fresh house", () => {
    it("shows what it would change and changes nothing, until it is applied", async () => {
        const {kept} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        const fresh = house();
        const shown = imported(fresh, file);
        expect(shown.applied).toBe(false);
        expect(shown.summary).toMatchObject({studio: "0.8.0", exported: TODAY, replace: false, missing: [], refused: [], changes: 9});
        expect(shown.summary.items.map((i) => [i.kind, i.name, i.by])).toEqual([
            ["device", "Keypad 1", "address"],
            ["device", "Keypad 9", "address"],
            ["remote", expect.any(String), "address"],
            ["alert", "Garage door open", "id"],
        ]);
        expect(keptIn(fresh)).toMatchObject({devices: [], remotes: [], alerts: []});
    });

    it("then has every finish, engraving and earlier version the first house had", async () => {
        const {kept} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        const fresh = house();
        expect(imported(fresh, file, {apply: true})).toMatchObject({applied: true, summary: {changes: 9}});
        expect(fresh.looks.all()).toEqual(DEMO_LOOKS);
        expect(keptIn(fresh)).toEqual(keptIn(kept));
    });

    it("a second time changes nothing", async () => {
        const {kept} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        const fresh = house();
        imported(fresh, file, {apply: true});
        const after = text(keptIn(fresh));
        for (const replace of [false, true]) {
            const again = imported(fresh, file, {apply: true, replace});
            expect(again.summary.changes).toBe(0);
            expect(text(keptIn(fresh))).toBe(after);
        }
    });

    it("keeps earlier versions as files, each under its own time", async () => {
        const {kept, automation} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        const folder = path.join(dir, "files");
        const fresh = house({backups: fileBackups(folder)});
        imported(fresh, file, {apply: true});
        const at = file.devices.find((d) => d.id === KEYPAD)?.earlier?.[0].at ?? "";
        expect(fs.readdirSync(path.join(folder, automation))).toEqual([`${at.replace(/[:.]/g, "-")}.json`]);
        expect(keptIn(fresh)).toEqual(keptIn(kept));
        expect(imported(fresh, file, {apply: true}).summary.changes).toBe(0);
    });
});

describe("an import where things differ", () => {
    it("finds a device that was paired again by its Zigbee address, under its new id and its new automation", async () => {
        const {kept} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        // the same keypad in another Home Assistant: a new device id, and its automation made again under another id
        const snap = demoSnapshot(fixtures, NOW);
        const paired = "f".repeat(32);
        for (const d of snap.devices) if (d.id === KEYPAD) d.id = paired;
        for (const e of snap.entities) if (e.device_id === KEYPAD) e.device_id = paired;
        for (const a of snap.automations)
            if (a.inputs.c4_device === KEYPAD) {
                a.inputs.c4_device = paired;
                a.id = "1700000000000";
            }
        const moved = house({snap});
        const r = imported(moved, file, {apply: true});
        expect(itemOf(r.summary, "Keypad 9")).toMatchObject({
            kind: "device",
            id: paired,
            by: "address",
            finish: {to: "Black", change: "set"},
            versions: {add: 1},
        });
        expect(moved.looks.get(paired)).toEqual(DEMO_LOOKS[KEYPAD]);
        expect(moved.looks.get(KEYPAD)).toBeNull();
        expect(moved.backups.list("1700000000000")).toEqual(file.devices.find((d) => d.id === KEYPAD)?.earlier);
        expect(r.summary.missing).toEqual([]);
    });

    it("lists a device that isn't in this Home Assistant, and leaves it out", async () => {
        const {kept} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        const snap = demoSnapshot(fixtures, NOW);
        snap.devices = snap.devices.filter((d) => d.id !== KEYPAD);
        const without = house({snap});
        const r = imported(without, file, {apply: true});
        expect(r.summary.missing).toEqual([
            {kind: "device", name: "Keypad 9", model: "C4-KC120277", ieee: expect.any(String), finish: true, engravings: 4, versions: 1},
        ]);
        expect(without.looks.all()).toEqual({[ALMOND]: DEMO_LOOKS[ALMOND]});
    });

    it("fills what is empty, and replaces a finish that differs only when asked to", async () => {
        const {kept} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        const mine = house({looks: memoryAppearances({[KEYPAD]: {finish: "Ivory", engravings: {"1": "Landing", "6": "Attic"}}})});
        expect(itemOf(imported(mine, file, {apply: true}).summary, "Keypad 9")).toMatchObject({finish: {to: "Black", from: "Ivory", change: "keep"}});
        expect(mine.looks.get(KEYPAD)).toEqual({
            finish: "Ivory",
            engravings: {"1": "Landing", "2": "Stairs", "3": "Porch lights", "4": "Good night", "6": "Attic"},
        });
        expect(itemOf(imported(mine, file, {apply: true, replace: true}).summary, "Keypad 9")).toMatchObject({finish: {change: "replace"}});
        expect(mine.looks.get(KEYPAD)).toEqual({
            finish: "Black",
            engravings: {"1": "Hall", "2": "Stairs", "3": "Porch lights", "4": "Good night", "6": "Attic"},
        });
    });

    it("keeps an automation's last ten earlier versions by time", async () => {
        const {kept, automation, stored} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        const keypad = file.devices.find((d) => d.id === KEYPAD);
        const at = (n: number) => new Date(Date.parse("2026-01-01T00:00:00.000Z") + n * 86_400_000).toISOString();
        if (keypad) keypad.earlier = Array.from({length: 14}, (_, i) => ({at: at(i), config: {...stored, alias: `Version ${i}`}}));
        const mine = house();
        for (const n of [20, 21, 22]) mine.backups.add(automation, at(n), {...stored, alias: `Version ${n}`});
        const r = imported(mine, file, {apply: true});
        expect(itemOf(r.summary, "Keypad 9")?.versions).toEqual({add: 7, here: 0, older: 7, drop: 0, unplaced: 0});
        expect(mine.backups.list(automation).map((b) => b.config.alias)).toEqual([22, 21, 20, 13, 12, 11, 10, 9, 8, 7].map((n) => `Version ${n}`));
        expect(mine.backups.list(automation)).toHaveLength(KEEP);
    });
});

describe("an import that is refused", () => {
    it("is refused whole, with nothing changed, when the file isn't one this Studio reads", async () => {
        const {kept} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        const fresh = house();
        const refused = (body: unknown): ImportResult => importFile(fresh, body, NOW);
        expect(refused({text: "not json", apply: true})).toEqual({
            ok: false,
            status: 400,
            error: "This isn't a Control4 Studio export: it isn't JSON. Nothing was changed.",
        });
        expect(refused({text: text({devices: file.devices}), apply: true})).toEqual({
            ok: false,
            status: 400,
            error: "This isn't a Control4 Studio export: it doesn't say it is one. Nothing was changed.",
        });
        expect(refused({text: text({...file, version: 2, studio: "0.9.0"}), apply: true})).toMatchObject({
            status: 400,
            error: expect.stringMatching(/^This export is from a newer Control4 Studio \(0\.9\.0\).* Nothing was changed\.$/),
        });
        // a request that isn't the page's
        for (const body of [null, [], "text", {}, {text: 5}, {file}])
            expect(refused(body)).toEqual({ok: false, status: 400, error: "The page sent a request this server can't read."});
        expect(keptIn(fresh)).toMatchObject({devices: [], remotes: [], alerts: []});
    });

    it("keeps nothing a stranger's file shouldn't put here, and says what it left out", async () => {
        const {kept, automation, remote, alert} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        const keypad = file.devices.find((d) => d.id === KEYPAD) as StudioExport["devices"][number];
        const good = keypad.earlier?.[0] as {at: string; config: Record<string, unknown>};
        const strange = {
            ...file,
            devices: [
                {
                    ...keypad,
                    appearance: {finish: "Chrome", engravings: {"1": `Hall ${"x".repeat(100)}`, "9": "Ninth"}, script: "<script>"},
                    earlier: [
                        good,
                        {at: "../../../outside", config: good.config},
                        {at: "2026-02-02T02:02:02.000Z", config: {use_blueprint: {path: "other.yaml", input: {}}}},
                    ],
                },
            ],
        };
        const fresh = house({backups: fileBackups(path.join(dir, "strange"))});
        const r = imported(fresh, strange, {apply: true});
        expect(r.summary.refused).toEqual([
            "Keypad 9: 1 earlier version left out (no time Studio can read).",
            "Keypad 9: 1 earlier version left out (not a c4_device set-up).",
        ]);
        expect(fresh.looks.get(KEYPAD)).toEqual({engravings: {"1": `Hall ${"x".repeat(27)}`}});
        expect(fresh.backups.list(automation)).toEqual([good]);
        // one folder for each automation, one file in the keypad's, and nothing anywhere else
        expect(fs.readdirSync(path.join(dir, "strange"))).toEqual([automation, alert, remote].sort());
        expect(fs.readdirSync(path.join(dir, "strange", automation))).toHaveLength(1);
        expect(fs.readdirSync(dir)).not.toContain("outside");
    });

    it("says so when Studio can't write, and that importing again finishes it", async () => {
        const {kept} = await stable();
        const file = exportFile(kept, "0.8.0", NOW);
        const full = house({
            backups: {
                ...memoryBackups(),
                add: () => {
                    throw new Error("ENOSPC: no space left on device");
                },
            },
        });
        expect(importFile(full, {text: text(file), apply: true}, NOW)).toEqual({
            ok: false,
            status: 500,
            error: "Studio couldn't write everything from the file (ENOSPC: no space left on device). What it wrote stays: import the file again to finish.",
        });
        // without `apply` nothing is written, so nothing fails
        expect(importFile(full, {text: text(file)}, NOW)).toMatchObject({ok: true, applied: false});
    });
});

describe("the routes", () => {
    let server: http.Server;
    let base: string;
    let kept: Kept;

    /** The two routes, answered as main.ts answers them. */
    async function api(route: string, req: http.IncomingMessage, res: http.ServerResponse) {
        if (req.method === "POST" && route === "import") {
            const r = importFile(kept, await readBody(req, IMPORT_MAX_BYTES), NOW);
            return r.ok ? send(req, res, 200, r) : send(req, res, r.status, {error: r.error});
        }
        if (route === "export") {
            const file = exportFile(kept, "0.8.0", NOW);
            return sendFile(req, res, exportName(file), file);
        }
        return send(req, res, 404, {error: "No such API."});
    }

    beforeAll(async () => {
        server = http.createServer((req, res) => {
            api((req.url ?? "/").replace(/^\/api\//, ""), req, res).catch((e: unknown) => sendThrown(req, res, e));
        });
        await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/`;
    });
    afterAll(() => {
        server.closeAllConnections();
        server.close();
    });
    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
    });
    afterEach(() => vi.restoreAllMocks());

    const post = (body: string) => fetch(`${base}import`, {method: "POST", body});

    it("answer the export as a file to save, named with the day, that a person can read", async () => {
        kept = (await stable()).kept;
        const res = await fetch(`${base}export`);
        expect(res.status).toBe(200);
        expect(res.headers.get("content-disposition")).toBe(`attachment; filename="control4-studio-export-${TODAY.slice(0, 10)}.json"`);
        expect(res.headers.get("content-type")).toBe("application/json");
        const body = await res.text();
        expect(body).toBe(`${JSON.stringify(exportFile(kept, "0.8.0", NOW), null, 2)}\n`);
        expect(body).toContain('\n  "about": "What Control4 Studio keeps for itself');
    });

    it("take the export back: what it would change, then the change", async () => {
        const exported = await (await fetch(`${base}export`)).text();
        kept = house();
        const shown = await post(JSON.stringify({text: exported}));
        expect([shown.status, await shown.json()]).toEqual([200, {ok: true, applied: false, summary: expect.objectContaining({changes: 9})}]);
        expect(kept.looks.all()).toEqual({});
        const done = await post(JSON.stringify({text: exported, replace: true, apply: true}));
        expect([done.status, await done.json()]).toEqual([200, {ok: true, applied: true, summary: expect.objectContaining({changes: 9, replace: true})}]);
        expect(kept.looks.all()).toEqual(DEMO_LOOKS);
        const refused = await post(JSON.stringify({text: "{}"}));
        expect([refused.status, await refused.json()]).toEqual([
            400,
            {error: "This isn't a Control4 Studio export: it doesn't say it is one. Nothing was changed."},
        ]);
    });

    it("read an import larger than any other request, up to its own limit, and nothing past it", async () => {
        kept = house();
        // an export with ten earlier versions of dozens of automations is larger than the 1 MB every other route reads
        const file = exportFile((await stable()).kept, "0.8.0", NOW);
        const padded = JSON.stringify({text: JSON.stringify({...file, padding: "x".repeat(3 * MAX_BODY)}), apply: true});
        expect(padded.length).toBeGreaterThan(3 * MAX_BODY);
        expect(padded.length).toBeLessThan(IMPORT_MAX_BYTES);
        const taken = await post(padded);
        expect([taken.status, await taken.json()]).toEqual([200, expect.objectContaining({applied: true})]);
        expect(kept.looks.all()).toEqual(DEMO_LOOKS);

        // just under the limit is read (and refused for what it is, not for its size); just over is not read at all
        const most = JSON.stringify({text: "x".repeat(IMPORT_MAX_BYTES - 11)});
        expect(most.length).toBe(IMPORT_MAX_BYTES);
        expect((await post(most)).status).toBe(400);
        kept = house();
        const over = JSON.stringify({text: JSON.stringify({...file, padding: "x".repeat(IMPORT_MAX_BYTES)}), apply: true});
        const res = await post(over);
        expect([res.status, await res.json()]).toEqual([413, {error: "request too large"}]);
        expect(kept.looks.all()).toEqual({});
        // Home Assistant's Supervisor passes an add-on at most 16 MiB: Studio's own limit is under it, so Studio answers
        expect(IMPORT_MAX_BYTES).toBeLessThan(16 * 1024 * 1024);
    });

    it("are in main.ts as they are here: the import read up to its own limit, the export sent as a file", () => {
        const main = fs.readFileSync(path.join(ROOT, "src", "server", "main.ts"), "utf8");
        expect(main).toContain("readBody(req, IMPORT_MAX_BYTES)");
        expect(main).toContain("sendFile(req, res, exportName(file), file)");
    });
});
