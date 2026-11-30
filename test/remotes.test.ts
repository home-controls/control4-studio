// The add-on's view of the remotes (src/server/remotes.ts), and saving a remote's c4_remote automation through a store
// (src/server/store.ts), on the demo house: an SR260 set up with c4_remote, an SR250 on the older remote blueprints,
// and an SR260 not set up yet.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import type {Inputs} from "../src/model/device-config";
import {readRemoteConfig, readRemoteRules} from "../src/model/remote-config";
import {OLDER_ONLY} from "../src/model/remote-migration";
import {memoryBackups} from "../src/server/backups";
import {compareBlueprints} from "../src/server/blueprint-check";
import {demoSnapshot} from "../src/server/demo";
import {type HaSnapshot, listDevices, NO_EVENTS, remoteBlueprintOf, remoteInputOf} from "../src/server/inventory";
import {listRemotes, remoteDetail, remotePreviews} from "../src/server/remotes";
import {configHash, planRemoteSave} from "../src/server/save";
import {demoStore, type Store, saveRemote} from "../src/server/store";

const ROOT = path.resolve(__dirname, "..");
const REMOTE_YAML = fs.readFileSync(path.join(ROOT, "blueprints", "c4_remote.yaml"), "utf8");
const rules = readRemoteRules(REMOTE_YAML);
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));
const demo = () => demoSnapshot(fixtures);
const byName = (snap: HaSnapshot, name: string) => {
    const r = listRemotes(snap).find((x) => x.name === name);
    if (!r) throw new Error(`no remote ${name}`);
    return r;
};

describe("the remote list", () => {
    it("lists the SR250 and the SR260s, room by room, with their automations, and no wall device", () => {
        const snap = demo();
        const list = listRemotes(snap);
        expect(list.map((r) => [r.name, r.model, r.area])).toEqual([
            ["Bedroom remote", "C4-SR250B", "Bedroom 1"],
            ["Living room remote", "C4-SR260", "Living room"],
            ["Office remote", "C4-SR260", "Office"],
        ]);
        const sr260 = byName(snap, "Living room remote");
        expect(sr260).toMatchObject({modelName: "SR260 remote", automation: {id: "c4_remote_living_room_remote", enabled: true}, older: [], problems: []});
        expect(sr260.eventsEntity).toBe("event.living_room_remote_control4_events");
        expect(sr260.ieee).toMatch(/^0x000fff00[0-9a-f]{8}$/);
        // the wall devices' list is as it was
        expect(listDevices(snap)).toHaveLength(43);
    });

    it("names a remote set up with the older remote blueprints, and what moving it is for", () => {
        const sr250 = byName(demo(), "Bedroom remote");
        expect(sr250.automation).toBeNull();
        expect(sr250.older.map((a) => [a.blueprint, a.id])).toEqual([
            ["c4_sr250_media_player", "bedroom_remote_tv"],
            ["c4_sr250_menu", "bedroom_remote_menus"],
            ["c4_sr250_room_display", "bedroom_remote_room"],
        ]);
        expect(sr250.problems).toEqual([
            "Set up with the older remote blueprints (c4_sr250_media_player, c4_sr250_menu, c4_sr250_room_display). Studio edits c4_remote: open the remote and click Move to c4_remote.",
        ]);
        // the remote's page leaves it out by this start, as its move banner says it
        expect(sr250.problems[0].startsWith(OLDER_ONLY)).toBe(true);
    });

    it("says when the older automations still run beside c4_remote, and stops saying it once they're off", () => {
        const snap = demo();
        const sr250 = byName(snap, "Bedroom remote");
        snap.remoteAutomations.push({
            id: "c4_remote_bedroom_remote",
            entity_id: "automation.c4_remote_bedroom_remote",
            alias: "Bedroom remote",
            enabled: true,
            path: "control4/c4_remote.yaml",
            inputs: {remote: sr250.id},
            blueprint: "c4_remote",
        });
        expect(byName(snap, "Bedroom remote").problems).toEqual([
            "Also set up with the older remote blueprints (c4_sr250_media_player, c4_sr250_menu, c4_sr250_room_display): a key press runs both. Turn those automations off.",
        ]);
        for (const a of snap.remoteAutomations) if (a.blueprint !== "c4_remote") a.enabled = false;
        expect(byName(snap, "Bedroom remote").problems).toEqual([]);
    });

    it("says when two c4_remote automations use one remote, and when it has no events entity", () => {
        const snap = demo();
        const mine = snap.remoteAutomations.find((a) => a.blueprint === "c4_remote");
        if (!mine) throw new Error("no c4_remote automation in the demo");
        snap.remoteAutomations.push({...mine, id: "second"});
        snap.entities = snap.entities.filter((e) => e.entity_id !== "event.living_room_remote_control4_events");
        expect(byName(snap, "Living room remote").problems).toEqual([NO_EVENTS, "2 c4_remote automations use this remote; its keys run each of them."]);
    });

    it("finds a menu dispatcher by its own name for the remote input", () => {
        const snap = demo();
        const sr260 = byName(snap, "Living room remote");
        snap.remoteAutomations.push({
            id: "lights_menu",
            entity_id: "automation.lights_menu",
            alias: "Lights menu",
            enabled: true,
            path: "control4-z2m/c4_sr260_menu_dispatcher.yaml",
            inputs: {sr260_device: sr260.id, menu_title: "Lights"},
            blueprint: "c4_sr260_menu_dispatcher",
        });
        expect(byName(snap, "Living room remote").older.map((a) => a.blueprint)).toEqual(["c4_sr260_menu_dispatcher"]);
        expect(remoteInputOf("c4_sr260_menu_dispatcher")).toBe("sr260_device");
    });

    it("knows the remote blueprints wherever they were imported to, and nothing else", () => {
        expect(["control4-z2m/c4_remote.yaml", "c4_remote.yaml", "x/c4_sr250_menu.yaml"].map(remoteBlueprintOf)).toEqual([
            "c4_remote",
            "c4_remote",
            "c4_sr250_menu",
        ]);
        expect(["control4/c4_device.yaml", "c4_remote_old.yaml", "c4_kp_led_notify.yaml"].map(remoteBlueprintOf)).toEqual([undefined, undefined, undefined]);
    });
});

describe("one remote in full, and its screen", () => {
    it("reads its c4_remote automation, the entities it names, and its screen by day", () => {
        const snap = demo();
        const d = remoteDetail(snap, byName(snap, "Living room remote").id, rules);
        expect(d?.profile.model).toBe("C4-SR260");
        expect(d?.config.settings).toMatchObject({preset: "apple_tv", screen_player: "media_player.living_room_tv_box"});
        expect(d?.config.keys.watch.action.kind).toBe("yaml");
        expect(Object.keys(d?.entities ?? {}).sort()).toEqual(
            [
                "binary_sensor.dark_inside",
                "light.light_1",
                "light.light_2",
                "lock.front_door",
                "media_player.living_room_tv_box",
                "remote.living_room_tv_box",
                "scene.dinner",
            ].sort(),
        );
        expect(d?.screen).toEqual({line1: "Living room", line2: "YouTube", colour: {sent: "#00ff00", shown: "#00ff00"}});
    });

    it("shows a remote without c4_remote with c4_remote's defaults, and no text colour on an SR250", () => {
        const snap = demo();
        const sr250 = byName(snap, "Bedroom remote");
        const d = remoteDetail(snap, sr250.id, rules);
        expect(d?.config).toEqual(readRemoteConfig({remote: sr250.id}, rules));
        expect(d?.screen).toEqual({line1: "Bedroom 1", line2: "", colour: null});
        expect(remotePreviews(snap, rules)[sr250.id]).toEqual({screen: d?.screen});
    });

    it("has nothing for a device that isn't a remote", () => {
        const snap = demo();
        expect(remoteDetail(snap, listDevices(snap)[0].id, rules)).toBeUndefined();
    });
});

describe("saving a remote", () => {
    async function setUp(name: string) {
        const store = demoStore(demo, "", REMOTE_YAML);
        const remote = byName(await store.snapshot(), name);
        const stored = remote.automation ? await store.storedConfig(remote.automation.id) : undefined;
        return {store, remote, stored, config: readRemoteConfig(stored?.use_blueprint?.input ?? {remote: remote.id}, rules)};
    }
    const inputsOf = async (store: Store, id: string) => (await store.storedConfig(id))?.use_blueprint?.input;

    it("writes the edit, keeps the old automation as a backup, and hands back the new hash", async () => {
        const {store, remote, stored, config} = await setUp("Living room remote");
        const backups = memoryBackups();
        const id = remote.automation?.id ?? "";
        config.keys.select.command = "OK";
        config.settings.night_level = 25;
        const result = await saveRemote(store, rules, remote.id, {config, baseHash: configHash(stored)}, backups);
        expect(result).toMatchObject({ok: true, id, created: false});
        expect(await inputsOf(store, id)).toEqual({...stored?.use_blueprint?.input, select_command: "OK", night_level: 25});
        expect(backups.list(id)[0].config).toEqual(stored);
        expect(result.ok && result.baseHash).toBe(configHash(await store.storedConfig(id)));
    });

    it("leaves no backup of a save Home Assistant refused", async () => {
        const {store, remote, stored, config} = await setUp("Living room remote");
        const backups = memoryBackups();
        const id = remote.automation?.id ?? "";
        config.keys.select.command = "OK";
        const refusing: Store = {
            ...store,
            save: async () => {
                throw new Error("Home Assistant refused the automation: Message malformed");
            },
        };
        expect(await saveRemote(refusing, rules, remote.id, {config, baseHash: configHash(stored)}, backups)).toMatchObject({ok: false, status: 502});
        expect(await store.storedConfig(id)).toEqual(stored);
        expect(backups.list(id)).toEqual([]);
    });

    it("stops when the automation changed since the editor read it", async () => {
        const {store, remote, stored, config} = await setUp("Living room remote");
        const id = remote.automation?.id ?? "";
        await store.save(id, {...stored, use_blueprint: {...stored?.use_blueprint, input: {...stored?.use_blueprint?.input, up_command: "UP"}}});
        config.keys.select.command = "OK";
        expect(await saveRemote(store, rules, remote.id, {config, baseHash: configHash(stored)})).toMatchObject({ok: false, status: 409});
        expect((await inputsOf(store, id))?.select_command).toBeUndefined();
    });

    it("makes a new c4_remote automation for a remote that had none, beside c4_device's blueprint", async () => {
        const {store, remote, config} = await setUp("Bedroom remote");
        config.settings.preset = "roku";
        config.settings.remote_target = "remote.bedroom_tv";
        const result = await saveRemote(store, rules, remote.id, {config, baseHash: "none"});
        expect(result).toMatchObject({ok: true, created: true, id: "c4_remote_bedroom_remote"});
        expect(await inputsOf(store, "c4_remote_bedroom_remote")).toEqual({remote: remote.id, preset: "roku", remote_target: "remote.bedroom_tv"});
        expect((await store.storedConfig("c4_remote_bedroom_remote"))?.use_blueprint?.path).toBe("control4/c4_remote.yaml");
        // the remote now has it, and its older automations, still on, run beside it
        const after = byName(await store.snapshot(), "Bedroom remote");
        expect(after.automation?.id).toBe("c4_remote_bedroom_remote");
        expect(after.problems[0]).toMatch(/^Also set up with the older remote blueprints/);
    });

    it("refuses a body it can't read, and a device that isn't a remote", async () => {
        const {store, remote, config} = await setUp("Living room remote");
        expect(await saveRemote(store, rules, remote.id, {config: {keys: {}, settings: []}, baseHash: "x"})).toMatchObject({ok: false, status: 400});
        expect(await saveRemote(store, rules, remote.id, {config: {...config, keys: {up: {command: 1}}}, baseHash: "x"})).toMatchObject({
            ok: false,
            status: 400,
        });
        expect(await saveRemote(store, rules, remote.id, {config: {...config, menus: [{key: "list", kind: "custom"}]}, baseHash: "x"})).toMatchObject({
            ok: false,
            status: 400,
        });
        expect(await saveRemote(store, rules, listDevices(await store.snapshot())[0].id, {config, baseHash: "none"})).toMatchObject({ok: false, status: 404});
    });

    it("can't make a new automation before c4_remote is in Home Assistant", () => {
        const plan = () =>
            planRemoteSave({
                device: {id: "r", name: "Den remote"},
                existing: undefined,
                edited: readRemoteConfig({}, rules),
                rules,
                blueprintPath: undefined,
                takenIds: new Set(),
            });
        expect(plan).toThrow(/c4_remote blueprint is not in Home Assistant/);
    });

    it("gives a new automation an id no other automation has", () => {
        const plan = planRemoteSave({
            device: {id: "r", name: "Den remote"},
            existing: undefined,
            edited: readRemoteConfig({}, rules),
            rules,
            blueprintPath: "control4-z2m/c4_remote.yaml",
            takenIds: new Set(["c4_remote_den_remote", "c4_remote_den_remote_2"]),
        });
        expect(plan).toMatchObject({
            id: "c4_remote_den_remote_3",
            created: true,
            config: {alias: "Den remote", use_blueprint: {path: "control4-z2m/c4_remote.yaml", input: {remote: "r"}}},
        });
    });
});

describe("the c4_remote blueprint check", () => {
    it("says when Home Assistant's c4_remote is Studio's, and which inputs an older copy lacks", () => {
        const at = "control4-z2m/c4_remote.yaml";
        expect(compareBlueprints(at, REMOTE_YAML, REMOTE_YAML, "0.6.0")).toMatchObject({same: true, readable: true});
        const older = REMOTE_YAML.replace(/ {8}screen_player:\n(?: {10}[^\n]*\n)+/, "");
        expect(older).not.toBe(REMOTE_YAML);
        expect(compareBlueprints(at, older, REMOTE_YAML, "0.6.0")).toMatchObject({same: false, onlyBundled: ["screen_player"], onlyInstalled: []});
        expect(compareBlueprints(at, undefined, REMOTE_YAML, "0.6.0")).toMatchObject({same: false, readable: false});
    });

    it("is what the demo house has installed, and an install replaces it", async () => {
        const store = demoStore(demo, "", REMOTE_YAML);
        expect(await store.installedBlueprint("control4/c4_remote.yaml")).toBe(REMOTE_YAML);
        expect(await store.blueprintPath(await store.snapshot(), "c4_remote")).toBe("control4/c4_remote.yaml");
        await store.installBlueprint?.("control4/c4_remote.yaml", "blueprint: {}", "");
        expect(await store.installedBlueprint("control4/c4_remote.yaml")).toBe("blueprint: {}");
        // c4_device's copy is its own
        expect(await store.installedBlueprint("control4/c4_device.yaml")).toBe("");
    });
});
