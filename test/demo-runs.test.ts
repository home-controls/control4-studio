// The demo house's runs (src/server/demo-runs.ts, and the demo store that keeps them): made-up traces in the shape of
// the real ones in test/fixtures, read by the same reader, so the demo's Recent list has every kind of run to show.
import fs from "node:fs";
import path from "node:path";

import {afterEach, describe, expect, it, vi} from "vitest";

import type {Inputs} from "../src/model/device-config";
import {runView, STORED_TRACES} from "../src/model/run-view";
import {demoSnapshot} from "../src/server/demo";
import {demoPress, demoRuns} from "../src/server/demo-runs";
import {listDevices} from "../src/server/inventory";
import type {LiveEvent} from "../src/server/live";
import {recentRuns} from "../src/server/runs";
import {demoStore} from "../src/server/store";

const ROOT = path.resolve(__dirname, "..");
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));
const real = (name: string) => JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", `c4-device-trace-${name}.json`), "utf8"));

/** The demo house, and one of its devices by name. */
async function house(name: string) {
    const store = demoStore(() => demoSnapshot(fixtures));
    const snap = await store.snapshot();
    const device = listDevices(snap).find((d) => d.name === name);
    if (!device) throw new Error(`no demo device ${name}`);
    return {store, device};
}
const runsOf = async (h: Awaited<ReturnType<typeof house>>) => {
    const result = await recentRuns(h.store, await h.store.snapshot(), h.device.id);
    if (!result.ok) throw new Error(result.error);
    return result;
};

afterEach(() => vi.useRealTimers());

describe("the demo house's runs", () => {
    it("gives a device's automation five to start with: a tap, another tap count, one whose condition failed, an LED run and one that stopped on an error", async () => {
        const {runs, automation, kept} = await runsOf(await house("Keypad 9"));
        expect(automation).toBe("c4_device_demo_9");
        expect(runs).toHaveLength(kept);
        // newest first
        expect(runs.map((r) => [r.button, r.did, r.outcome])).toEqual([
            [null, "LEDs", "did"],
            [2, "Nothing", "nothing"],
            [2, "Tap", "did"],
            [1, "Double tap", "did"],
            [1, "Tap", "stopped"],
        ]);
        // what each acted on, by the demo house's names
        expect(runs[2].acts).toEqual([{what: "Toggled", on: ["Light 16"]}]);
        expect(runs[3].acts).toEqual([{what: "Turned on", on: ["Light 15", "Light 16"]}]);
        expect(runs[0].leds).toEqual([
            {buttons: "2", color: "Cyan", brightness: 75},
            {buttons: "1,3", color: "Magenta", brightness: 15},
        ]);
        expect(runs[1].why).toMatch(/condition did not pass for the fast tap count/);
        expect(runs[4].why).toMatch(/^It stopped on an error, .*MQTT/);
        // each has the id its trace link needs
        expect(runs.every((r) => /^[0-9a-f]{32}$/.test(r.id))).toBe(true);
    });

    it("shows a hold where the device has no multi-tap action: its ramp, said once", () => {
        const inputs: Inputs = {c4_device: "x", b1_targets: ["light.light_1"], b1_hold: true};
        const runs = demoRuns("c4_demo", inputs, Date.parse("2026-11-25T04:00:00Z")).map((r) => runView(r.summary, r.trace, (e) => e));
        expect(runs).toHaveLength(5);
        expect(runs.find((r) => r.did === "Hold")).toMatchObject({button: 1, outcome: "did", acts: [{what: "Brightened", on: ["light.light_1"]}]});
    });

    it("has none for a device with no automation, and says it has no automation", async () => {
        expect(await runsOf(await house("New 6-button keypad"))).toEqual({ok: true, automation: null, runs: [], kept: STORED_TRACES});
    });

    it("makes its traces in the shape Home Assistant gives them: the real ones' fields, steps by path", () => {
        const [made] = demoRuns("c4_device_demo_9", {...fixtures[8], c4_device: "x"}, Date.parse("2026-11-25T04:00:00Z"));
        const trace = made.trace as Record<string, unknown> & {trace: Record<string, {path: string; timestamp: string}[]>};
        // a run that stopped on an error also has Home Assistant's `error`
        expect(Object.keys(trace).sort()).toEqual([...Object.keys(real("tap")), "error"].sort());
        expect(Object.keys(made.summary).sort()).toEqual(
            Object.keys(trace)
                .filter((k) => k !== "trace")
                .sort(),
        );
        for (const [key, steps] of Object.entries(trace.trace)) {
            expect(steps.every((s) => s.path === key && !Number.isNaN(Date.parse(s.timestamp)))).toBe(true);
        }
        expect(Object.keys(trace.trace).slice(0, 2)).toEqual(["trigger/0", "condition/0"]);
    });

    it("adds a simulated press's runs: a tap with the runs that come with it, or nothing and why for a button with nothing set", () => {
        const inputs: Inputs = {...fixtures[8], c4_device: "x"};
        const now = Date.parse("2026-11-25T04:00:00Z");
        const kinds = (button: number, turn: number) => demoPress("a", inputs, button, turn, now).map((r) => r.summary.script_execution);
        expect(kinds(2, 0)).toEqual(["finished", "failed_conditions", "finished"]);
        // by turns: its double tap, and now and then an error
        expect(kinds(1, 2)).toEqual(["finished"]);
        expect(kinds(1, 5)).toEqual(["error"]);
        // Keypad 9 has nothing on its fifth button
        expect(kinds(5, 0)).toEqual(["failed_conditions"]);
    });

    it("gives the opened device a press every few seconds, each with its runs, and keeps the newest five as Home Assistant does", async () => {
        vi.useFakeTimers({now: Date.parse("2026-11-25T04:00:00Z")});
        const h = await house("Keypad 9");
        const presses: LiveEvent[] = [];
        h.store.subscribe?.((e) => presses.push(e));
        h.store.noteOpened(h.device.id);
        const before = (await runsOf(h)).runs.map((r) => r.id);
        await vi.advanceTimersByTimeAsync(4_000);
        const press = presses.find((e) => e.kind === "press");
        if (press?.kind !== "press") throw new Error("no press");
        const after = (await runsOf(h)).runs;
        expect(after).toHaveLength(STORED_TRACES);
        // the newest runs are the press's own, on the button pressed (the LEDs' run is no button's)
        const added = after.filter((r) => !before.includes(r.id));
        expect(added.length).toBeGreaterThan(0);
        expect(added.every((r) => r.button === press.button || r.button === null)).toBe(true);
        expect(added.some((r) => r.button === press.button)).toBe(true);
        expect(after[0].id).toBe(added[0].id);
    });

    it("stands still when given a time: nothing is pressed, and its runs are dated from that time whenever they are read", async () => {
        const at = Date.parse("2026-11-25T04:00:00Z");
        // the clock is a day on, and moves
        vi.useFakeTimers({now: at + 86_400_000});
        const store = demoStore(() => demoSnapshot(fixtures, at), "", "", "", at);
        const device = listDevices(await store.snapshot()).find((d) => d.name === "Keypad 9");
        if (!device) throw new Error("no Keypad 9");
        const h = {store, device};
        const events: LiveEvent[] = [];
        store.subscribe?.((e) => events.push(e));
        store.noteOpened(device.id);
        await vi.advanceTimersByTimeAsync(20_000);
        expect(events).toEqual([]);
        const {runs} = await runsOf(h);
        expect(runs).toHaveLength(STORED_TRACES);
        // the newest is the LED run of the press two minutes before the time given
        expect(Date.parse(runs[0].at)).toBe(at - 2 * 60_000 + 900);
        await vi.advanceTimersByTimeAsync(20_000);
        expect((await runsOf(h)).runs.map((r) => r.id)).toEqual(runs.map((r) => r.id));
    });
});
