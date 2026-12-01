// Saving a copy on several devices (src/model/copy-save.ts) through the server's own save (src/server/store.ts), on the
// demo house: each device saved as its own page saves it, one refused as stale while the others go through, and every
// device with its line.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {type CopySave, outcomeWords, saveCopies} from "../src/model/copy-save";
import {changes, copyDevice, placeOf} from "../src/model/copy-set-up";
import type {Inputs} from "../src/model/device-config";
import {memoryBackups} from "../src/server/backups";
import {demoSnapshot} from "../src/server/demo";
import {deviceDetail, listDevices} from "../src/server/inventory";
import {configHash} from "../src/server/save";
import {demoStore, type Store, saveDevice} from "../src/server/store";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));

/** A device's page as the server gives it: the device, and the hash of its automation. */
async function page(store: Store, name: string) {
    const snap = await store.snapshot();
    const device = deviceDetail(snap, listDevices(snap).find((d) => d.name === name)?.id ?? "", catalogue);
    if (!device) throw new Error(`no demo device ${name}`);
    const stored = device.automation ? await store.storedConfig(device.automation.id) : undefined;
    return {device, stored, baseHash: configHash(stored)};
}

/** Keypad 1's set-up as it would go onto each of `names`: what the page works out before anything is saved. */
async function planned(store: Store, names: string[]) {
    const from = placeOf((await page(store, "Keypad 1")).device);
    const copies: CopySave[] = [];
    for (const name of names) {
        const {device, baseHash} = await page(store, name);
        const copied = copyDevice(from, placeOf(device), {targets: false}, catalogue);
        expect(changes(copied, placeOf(device)), name).toBe(true);
        copies.push({id: device.id, name, config: copied.config, baseHash});
    }
    return copies;
}

const inputsOf = async (store: Store, name: string) => (await page(store, name)).stored?.use_blueprint?.input;

describe("saving a copy on several devices", () => {
    it("saves each as its own page would: the earlier version kept, a new automation for a device that had none", async () => {
        const store = demoStore(() => demoSnapshot(fixtures));
        const backups = memoryBackups();
        const before = {36: await page(store, "Keypad 36"), 37: await page(store, "Keypad 37")};
        const copies = await planned(store, ["Keypad 36", "Keypad 37", "Keypad 38"]);
        const outcomes = await saveCopies(copies, (c) => saveDevice(store, catalogue, c.id, {config: c.config, baseHash: c.baseHash}, backups));
        expect(outcomes).toEqual([
            {id: copies[0].id, name: "Keypad 36", saved: true, created: false},
            {id: copies[1].id, name: "Keypad 37", saved: true, created: false},
            {id: copies[2].id, name: "Keypad 38", saved: true, created: true},
        ]);
        expect(outcomeWords(outcomes)).toBe("Saved on 3 devices");

        // each has Keypad 1's buttons and settings, and its own Targets
        const source = await inputsOf(store, "Keypad 1");
        const now36 = await inputsOf(store, "Keypad 36");
        expect(now36).toMatchObject({c4_device: copies[0].id, b1_targets: ["light.light_1"], b5_mode: source?.b5_mode, pressed_colour: source?.pressed_colour});
        expect(await inputsOf(store, "Keypad 37")).toMatchObject({b1_targets: ["light.light_6"], b3_targets: ["light.light_4"], b5_mode: "room_master"});
        const made = await inputsOf(store, "Keypad 38");
        expect(made).toMatchObject({c4_device: copies[2].id, b5_mode: "room_master"});
        expect(made?.b1_targets).toBeUndefined();
        // what each save replaced is kept; a new automation replaced nothing
        expect(backups.list(before[36].device.automation?.id ?? "").map((b) => b.config)).toEqual([before[36].stored]);
        expect(backups.list(before[37].device.automation?.id ?? "").map((b) => b.config)).toEqual([before[37].stored]);
        expect(backups.list((await page(store, "Keypad 38")).device.automation?.id ?? "")).toEqual([]);
        // on each one's page, the copy is what it has
        for (const c of copies) expect((await page(store, c.name)).device.config).toEqual(c.config);
    });

    it("refuses the one whose automation changed since the copy was worked out, and saves the others", async () => {
        const store = demoStore(() => demoSnapshot(fixtures));
        const backups = memoryBackups();
        const copies = await planned(store, ["Keypad 36", "Keypad 37", "Keypad 38"]);
        // someone edits Keypad 37's automation in Home Assistant meanwhile
        const {device, stored} = await page(store, "Keypad 37");
        const id = device.automation?.id ?? "";
        const edited = {...stored, use_blueprint: {...stored?.use_blueprint, input: {...stored?.use_blueprint?.input, b2_mode: "off"}}};
        await store.save(id, edited);

        const outcomes = await saveCopies(copies, (c) => saveDevice(store, catalogue, c.id, {config: c.config, baseHash: c.baseHash}, backups));
        const stale = "This device's automation changed in Home Assistant since you opened it. Reload to see the new version (your edits here are dropped).";
        expect(outcomes).toEqual([
            {id: copies[0].id, name: "Keypad 36", saved: true, created: false},
            {id: device.id, name: "Keypad 37", saved: false, error: stale},
            {id: copies[2].id, name: "Keypad 38", saved: true, created: true},
        ]);
        expect(outcomeWords(outcomes)).toBe(`Saved on 2 devices. Not saved: Keypad 37 (${stale})`);
        // the edit made there stands, and no version of it was kept: nothing was saved over it
        expect(await store.storedConfig(id)).toEqual(edited);
        expect(backups.list(id)).toEqual([]);
        expect((await inputsOf(store, "Keypad 36"))?.b5_mode).toBe("room_master");
        expect((await inputsOf(store, "Keypad 38"))?.b5_mode).toBe("room_master");
    });

    it("gives a save that throws its own line, and goes on", async () => {
        const save = async (c: CopySave) => {
            if (c.name === "B") throw new Error("the connection to Home Assistant dropped");
            return {ok: true as const, created: false};
        };
        const config = (
            await page(
                demoStore(() => demoSnapshot(fixtures)),
                "Keypad 1",
            )
        ).device.config;
        const outcomes = await saveCopies(
            ["A", "B", "C"].map((name) => ({id: name, name, config, baseHash: "x"})),
            save,
        );
        expect(outcomes).toEqual([
            {id: "A", name: "A", saved: true, created: false},
            {id: "B", name: "B", saved: false, error: "the connection to Home Assistant dropped"},
            {id: "C", name: "C", saved: true, created: false},
        ]);
        expect(outcomeWords([outcomes[0]])).toBe("Saved on 1 device");
    });
});
