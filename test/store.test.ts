// Saving a device's set-up through a store (src/server/store.ts): the stale check, the backup, the write and the
// read-back, on the demo house; and what is kept when the save, or the backup, fails.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {type Inputs, readConfig} from "../src/model/device-config";
import {type Backups, KEEP, memoryBackups} from "../src/server/backups";
import {demoSnapshot} from "../src/server/demo";
import {listDevices} from "../src/server/inventory";
import {configHash} from "../src/server/save";
import {demoStore, type Store, saveDevice} from "../src/server/store";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));

async function setUp(pick: (d: ReturnType<typeof listDevices>[number]) => boolean) {
    const store = demoStore(() => demoSnapshot(fixtures));
    const device = listDevices(await store.snapshot()).find(pick);
    if (!device) throw new Error("no such demo device");
    const stored = device.automation ? await store.storedConfig(device.automation.id) : undefined;
    return {store, device, stored, config: readConfig(stored?.use_blueprint?.input ?? {c4_device: device.id}, catalogue)};
}

const inputsOf = async (store: Store, id: string) => (await store.storedConfig(id))?.use_blueprint?.input;

describe("saving a device", () => {
    it("writes the edit, keeps the old automation as a backup, and hands back the new hash", async () => {
        const {store, device, stored, config} = await setUp((d) => d.name === "Keypad 1");
        const backups = memoryBackups();
        const id = device.automation?.id ?? "";
        config.buttons[0].mode = "on";
        const result = await saveDevice(store, catalogue, device.id, {config, baseHash: configHash(stored)}, backups);
        expect(result).toMatchObject({ok: true, id, created: false});
        expect((await inputsOf(store, id))?.b1_mode).toBe("on");
        expect(backups.list(id)[0].config).toEqual(stored);
        expect(result.ok && result.baseHash).toBe(configHash(await store.storedConfig(id)));
    });

    it("leaves no backup of a save Home Assistant refused, so none of the 10 is used; the next save that goes through keeps one", async () => {
        const {store, device, stored, config} = await setUp((d) => d.name === "Keypad 1");
        const backups = memoryBackups();
        const id = device.automation?.id ?? "";
        for (let n = 1; n <= KEEP; n++) backups.write(id, {alias: `Version ${n}`});
        const kept = backups.list(id);
        config.buttons[0].mode = "on";
        const refusing: Store = {
            ...store,
            save: async () => {
                throw new Error("Home Assistant refused the automation: Message malformed");
            },
        };
        expect(await saveDevice(refusing, catalogue, device.id, {config, baseHash: configHash(stored)}, backups)).toEqual({
            ok: false,
            status: 502,
            error: "Home Assistant refused the automation: Message malformed",
        });
        expect(await store.storedConfig(id)).toEqual(stored);
        expect(backups.list(id)).toEqual(kept);

        expect(await saveDevice(store, catalogue, device.id, {config, baseHash: configHash(stored)}, backups)).toMatchObject({ok: true});
        expect(backups.list(id).map((b) => b.config)).toEqual([stored, ...kept.slice(0, -1).map((b) => b.config)]);
    });

    it("keeps the backup of a save that failed after Home Assistant took it", async () => {
        const {store, device, stored, config} = await setUp((d) => d.name === "Keypad 1");
        const backups = memoryBackups();
        const id = device.automation?.id ?? "";
        config.buttons[0].mode = "on";
        const dropping: Store = {
            ...store,
            save: async (automation, written) => {
                await store.save(automation, written);
                throw new Error("the connection to Home Assistant dropped");
            },
        };
        expect(await saveDevice(dropping, catalogue, device.id, {config, baseHash: configHash(stored)}, backups)).toMatchObject({ok: false, status: 502});
        expect((await inputsOf(store, id))?.b1_mode).toBe("on");
        expect(backups.list(id).map((b) => b.config)).toEqual([stored]);
    });

    it("saves nothing when the backup can't be kept, and says why: no save goes through without its earlier version", async () => {
        const {store, device, stored, config} = await setUp((d) => d.name === "Keypad 1");
        const id = device.automation?.id ?? "";
        const full: Backups = {
            ...memoryBackups(),
            write: () => {
                throw new Error("ENOSPC: no space left on device");
            },
        };
        config.buttons[0].mode = "on";
        expect(await saveDevice(store, catalogue, device.id, {config, baseHash: configHash(stored)}, full)).toEqual({
            ok: false,
            status: 500,
            error: "Nothing was changed: Studio couldn't keep a copy of what this replaces (ENOSPC: no space left on device).",
        });
        expect(await store.storedConfig(id)).toEqual(stored);
        // the editor's base still stands: the same save goes through once backups can be written
        const backups = memoryBackups();
        expect(await saveDevice(store, catalogue, device.id, {config, baseHash: configHash(stored)}, backups)).toMatchObject({ok: true});
        expect(backups.list(id).map((b) => b.config)).toEqual([stored]);
    });

    it("stops when the automation changed since the editor read it", async () => {
        const {store, device, stored, config} = await setUp((d) => d.name === "Keypad 1");
        const id = device.automation?.id ?? "";
        await store.save(id, {...stored, use_blueprint: {...stored?.use_blueprint, input: {...stored?.use_blueprint?.input, b2_mode: "off"}}});
        config.buttons[0].mode = "on";
        const result = await saveDevice(store, catalogue, device.id, {config, baseHash: configHash(stored)});
        expect(result).toMatchObject({ok: false, status: 409});
        expect((await inputsOf(store, id))?.b1_mode).toBeUndefined();
    });

    it("makes a new automation for a device that had none, and the device then has it", async () => {
        const {store, device, config} = await setUp((d) => d.model === "C4-KP6-Z");
        config.buttons[0].targets = ["light.light_1"];
        const result = await saveDevice(store, catalogue, device.id, {config, baseHash: "none"});
        expect(result).toMatchObject({ok: true, created: true, id: "c4_device_new_6_button_keypad"});
        const after = listDevices(await store.snapshot()).find((d) => d.id === device.id);
        expect(after?.automation?.id).toBe("c4_device_new_6_button_keypad");
        expect(await inputsOf(store, "c4_device_new_6_button_keypad")).toEqual({c4_device: device.id, b1_targets: ["light.light_1"]});
    });

    it("refuses a body it can't read, and a device that isn't Control4", async () => {
        const {store, device} = await setUp((d) => d.name === "Keypad 1");
        expect(await saveDevice(store, catalogue, device.id, {config: {buttons: []}, baseHash: "x"})).toMatchObject({ok: false, status: 400});
        expect(await saveDevice(store, catalogue, "0".repeat(32), {config: readConfig({}, catalogue), baseHash: "none"})).toMatchObject({
            ok: false,
            status: 404,
        });
    });
});
