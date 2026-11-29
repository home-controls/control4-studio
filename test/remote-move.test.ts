// Moving a remote from the older remote blueprints to c4_remote through the server (src/server/remote-move.ts, and
// saveRemote's turnOff in src/server/store.ts), on the demo house: its SR250 is set up with three older automations.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import type {Inputs} from "../src/model/device-config";
import {readRemoteRules} from "../src/model/remote-config";
import {OLDER_REMOTE_BLUEPRINTS, type OlderRemoteBlueprint} from "../src/model/remote-migration";
import {demoSnapshot} from "../src/server/demo";
import type {HaSnapshot} from "../src/server/inventory";
import {movePlan, olderAutomationsOf, olderDefaults} from "../src/server/remote-move";
import {listRemotes} from "../src/server/remotes";
import {demoStore, saveRemote} from "../src/server/store";

const ROOT = path.resolve(__dirname, "..");
const blueprint = (b: string) => fs.readFileSync(path.join(ROOT, "blueprints", `${b}.yaml`), "utf8");
const rules = readRemoteRules(blueprint("c4_remote"));
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));
const BUNDLED = Object.fromEntries(OLDER_REMOTE_BLUEPRINTS.map((b) => [b, blueprint(b)])) as Record<OlderRemoteBlueprint, string>;
const byName = (snap: HaSnapshot, name: string) => listRemotes(snap).find((x) => x.name === name) as NonNullable<ReturnType<typeof listRemotes>[number]>;
const nothingInstalled = async () => undefined;

async function planFor(snap: HaSnapshot, name: string) {
    const remote = byName(snap, name);
    const defaults = await olderDefaults(olderAutomationsOf(snap, remote.id), nothingInstalled, BUNDLED);
    return {remote, result: movePlan(snap, remote.id, rules, defaults)};
}

describe("moving a remote to c4_remote, through the server", () => {
    it("plans the demo SR250's move: the Apple TV preset its commands match, its players, Watch's menu", async () => {
        const {result} = await planFor(demoSnapshot(fixtures), "Bedroom remote");
        if (!result.ok) throw new Error(result.error);
        const {config, left, changes, replaces} = result.plan;
        expect(config.settings).toMatchObject({
            preset: "apple_tv",
            remote_target: "remote.bedroom_tv",
            transport: "media_player",
            transport_player: "media_player.bedroom_tv",
            volume_target: "media_player.bedroom_tv",
        });
        expect(config.keys.menu.command).toBe("menu");
        expect(config.menus[0]).toMatchObject({key: "watch", kind: "sources", player: "media_player.bedroom_tv"});
        expect(left).toEqual([]);
        expect(changes).toEqual(["Mute goes only to a volume player that can mute."]);
        expect(replaces.map((r) => r.alias)).toEqual(["Bedroom remote: TV", "Bedroom remote: menus", "Bedroom remote: room"]);
    });

    it("has no move for a remote on c4_remote already, or one with nothing to move", async () => {
        const snap = demoSnapshot(fixtures);
        expect((await planFor(snap, "Living room remote")).result).toMatchObject({ok: false, status: 409});
        snap.remoteAutomations = snap.remoteAutomations.filter((a) => a.blueprint === "c4_remote");
        expect((await planFor(snap, "Bedroom remote")).result).toMatchObject({ok: false, status: 409});
        expect(movePlan(snap, "f".repeat(32), rules, {})).toMatchObject({ok: false, status: 404});
    });

    it("fills in what an automation leaves out with Home Assistant's copy of its blueprint, else Studio's", async () => {
        const snap = demoSnapshot(fixtures);
        const older = olderAutomationsOf(snap, byName(snap, "Bedroom remote").id);
        // A copy in Home Assistant whose Menu command is "MENU": the automation leaves menu_command out, so it is "MENU".
        const theirs = blueprint("c4_sr250_media_player").replace(/(menu_command: .*default: )menu,/, "$1MENU,");
        expect(theirs).not.toBe(blueprint("c4_sr250_media_player"));
        const installed = async (p: string) => (p.endsWith("c4_sr250_media_player.yaml") ? theirs : undefined);
        const defaults = await olderDefaults(older, installed, BUNDLED);
        expect(defaults.c4_sr250_media_player?.menu_command).toBe("MENU");
        expect(defaults.c4_sr250_menu?.selection_timeout).toBe("00:01:00");
        const r = movePlan(snap, byName(snap, "Bedroom remote").id, rules, defaults);
        expect(r.ok && r.plan.config.keys.menu.command).toBe("MENU");
    });

    it("saves the new automation, then turns the older ones off: none is deleted", async () => {
        const store = demoStore(() => demoSnapshot(fixtures));
        const snap = await store.snapshot();
        const {remote, result} = await planFor(snap, "Bedroom remote");
        if (!result.ok) throw new Error(result.error);
        const turnOff = result.plan.replaces.map((r) => r.id);
        const saved = await saveRemote(store, rules, remote.id, {config: result.plan.config, baseHash: "none", turnOff});
        expect(saved).toMatchObject({ok: true, created: true, turnedOff: turnOff, stillOn: []});
        const after = byName(await store.snapshot(), "Bedroom remote");
        expect(after.automation?.enabled).toBe(true);
        expect(after.older.map((a) => [a.alias, a.enabled])).toEqual([
            ["Bedroom remote: TV", false],
            ["Bedroom remote: menus", false],
            ["Bedroom remote: room", false],
        ]);
        expect(after.problems).toEqual([]);
        const now = await store.snapshot();
        expect(now.states["automation.bedroom_remote_tv"].state).toBe("off");
        const id = saved.ok ? saved.id : "";
        expect(now.remoteAutomations.find((a) => a.id === id)?.inputs).toMatchObject({preset: "apple_tv", menu_1_key: "watch"});
    });

    it("turns off only this remote's own older automations, and nothing when the save fails", async () => {
        const store = demoStore(() => demoSnapshot(fixtures));
        const snap = await store.snapshot();
        const {remote, result} = await planFor(snap, "Bedroom remote");
        if (!result.ok) throw new Error(result.error);
        const config = result.plan.config;
        const other = byName(snap, "Living room remote").automation?.id as string;
        expect(await saveRemote(store, rules, remote.id, {config, baseHash: "none", turnOff: [other]})).toMatchObject({ok: false, status: 400});
        expect(await saveRemote(store, rules, remote.id, {config, baseHash: "none", turnOff: [1]})).toMatchObject({ok: false, status: 400});
        // stale: the editor thought the remote had a c4_remote automation
        expect(await saveRemote(store, rules, remote.id, {config, baseHash: "abc", turnOff: ["bedroom_remote_tv"]})).toMatchObject({ok: false, status: 409});
        expect(byName(await store.snapshot(), "Bedroom remote").older.every((a) => a.enabled)).toBe(true);
    });
});
