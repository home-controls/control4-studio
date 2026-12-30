// Test this device: the questions it may ask (src/model/device-test.ts) and that the server refuses any other before
// anything is sent (src/server/device-test.ts), how an answer is told from the device's earlier state, the steps in order,
// what a press heard, the report and its link to the Device test form, and the whole test against the demo house's KD120
// (src/server/demo-test-device.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";
import {parse} from "yaml";

import type {Inputs} from "../src/model/device-config";
import {
    AFTER_END,
    type Answer,
    afterButton,
    answerTo,
    answerWords,
    DEVICE_TEST_FORM,
    endsPress,
    GESTURE_ORDER,
    heardFrom,
    heardWords,
    isReadOnlyQuestion,
    type Press,
    positionsOf,
    QUESTIONS,
    recordPress,
    replyIn,
    stepsFor,
    type TestResult,
    testFields,
    testFile,
    testLink,
    type WhoItIs,
} from "../src/model/device-test";
import {LINK_MAX, NEW_ISSUE} from "../src/model/problem-report";
import {DEMO_UNKNOWN_MODEL, demoSnapshot} from "../src/server/demo";
import {demoTestDevices, demoUntested} from "../src/server/demo-test-device";
import {deviceTests, exposesOf, NOT_ASKED} from "../src/server/device-test";
import type {LiveEvent} from "../src/server/live";
import type {MqttLink} from "../src/server/z2m-updater";

const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.resolve(__dirname, "fixtures", "c4-device-automations.json"), "utf8"));

describe("the questions", () => {
    it("are the read-only ones the KD120's test in #104 asked, the firmware's first", () => {
        expect(QUESTIONS[0]).toBe("c4.sy.fwv");
        expect(QUESTIONS).toHaveLength(20);
        expect(QUESTIONS).toContain("c4.dmx.btn 00 01");
        expect(QUESTIONS).toContain("c4.dmx.led 05 01");
        for (const q of QUESTIONS) expect(isReadOnlyQuestion(q), q).toBe(true);
    });

    it("are nothing else: a Set, another namespace, more words, or anything that isn't a question is refused", () => {
        for (const q of [
            "c4.sy.rbt",
            "c4.dmx.led 00 03 ff0000",
            "c4.dmx.btn 00",
            "c4.dmx.btn 00 01 02",
            "c4.dmx.btn 0 1",
            "c4.dmx.btn zz 01",
            "c4.dmx.dim 64",
            "c4.dmx.pwr\n",
            " c4.sy.fwv",
            "C4.SY.FWV",
            "c4.sy.fwv; c4.sy.rbt",
            "0s0001 c4.dmx.led 00 03 ff0000",
            "",
            42,
            null,
            {cmd: "c4.sy.fwv"},
            ["c4.sy.fwv"],
        ])
            expect(isReadOnlyQuestion(q), JSON.stringify(q)).toBe(false);
    });
});

describe("an answer", () => {
    const state = (reply: Record<string, unknown> | undefined) => JSON.stringify({state: "ON", brightness: 100, ...(reply ? {c4_reply: reply} : {})});
    const fwv = {sequence: "0041", status: "000", namespace: "c4.sy.fwv", data: ["05", "02", "1c"], raw_text: "0r0041 000 c4.sy.fwv 05 02 1c"};

    it("is read from the device's state", () => {
        expect(replyIn(state(fwv))).toEqual(fwv);
        expect(replyIn(state(undefined))).toBeNull();
        expect(replyIn("not json")).toBeNull();
    });

    it("is a new reply in the question's namespace: not the one the state already carried, nor another question's", () => {
        const seen = new Set(["0040 0r0040 000 c4.sy.fwv 05 02 1b"]);
        expect(answerTo("c4.sy.fwv", state(fwv), seen)).toEqual(fwv);
        expect(answerTo("c4.sy.fwv", state({...fwv, sequence: "0040", raw_text: "0r0040 000 c4.sy.fwv 05 02 1b"}), seen)).toBeNull();
        expect(answerTo("c4.dmx.led 00 00", state(fwv), seen)).toBeNull();
        expect(answerTo("c4.sy.fwv", state(undefined), seen)).toBeNull();
    });

    it("is said in words, or that none came", () => {
        expect(answerWords({question: "c4.sy.fwv", reply: replyIn(state(fwv)), ms: 140})).toBe("status 000, 05 02 1c (sequence 0041, 140 ms)");
        expect(answerWords({question: "c4.dmx.pwr", reply: null, ms: 5000})).toBe("no answer in 5 s");
        expect(answerWords({question: "c4.dmx.pwr", reply: null, ms: 0, error: "HTTP 502"})).toBe("not asked: HTTP 502");
    });
});

describe("the steps", () => {
    it("are who it is, ask it, each position's tap, double-tap and hold, and the report", () => {
        const steps = stepsFor([1, 4]);
        expect(steps.map((s) => (s.kind === "press" ? `${s.button} ${s.gesture}` : s.kind))).toEqual([
            "who",
            "ask",
            "1 tap",
            "1 double",
            "1 hold",
            "4 tap",
            "4 double",
            "4 hold",
            "report",
        ]);
    });

    it("skip the rest of a button's presses", () => {
        const steps = stepsFor([1, 4, 5]);
        expect(steps[afterButton(steps, 2, 1)]).toEqual({kind: "press", button: 4, gesture: "tap"});
        expect(steps[afterButton(steps, 6, 4)]).toEqual({kind: "press", button: 5, gesture: "tap"});
        expect(steps[afterButton(steps, 9, 5)]).toEqual({kind: "report"});
    });

    it("are each position the device has: its button_layout, else the buttons its actions name, else 1 to 6", () => {
        expect(positionsOf("1, 4, 5, 6", ["button_2_single"])).toEqual({positions: [1, 4, 5, 6], from: "layout"});
        expect(positionsOf(undefined, ["button_3_single", "button_1_hold", "button_1_single", "aux_top_single", "led_notification_start"])).toEqual({
            positions: [1, 3],
            from: "actions",
        });
        expect(positionsOf("", [])).toEqual({positions: [1, 2, 3, 4, 5, 6], from: "unknown"});
    });

    it("keep one try at each press, the last, in the steps' order", () => {
        const p = (button: number, gesture: Press["gesture"], saw: Press["saw"]): Press => ({button, gesture, heard: [], saw});
        let all: Press[] = [];
        all = recordPress(all, p(4, "tap", "nothing"));
        all = recordPress(all, p(1, "hold", "light"));
        all = recordPress(all, p(1, "tap", "light"));
        all = recordPress(all, p(4, "tap", "light"));
        expect(all.map((x) => `${x.button} ${x.gesture} ${x.saw}`)).toEqual(["1 tap light", "1 hold light", "4 tap light"]);
    });
});

describe("a press", () => {
    it("keeps control4-z2m's event without who the device is", () => {
        const payload = JSON.stringify({
            ieee: "0x000fff0000001234",
            device: "Hall keypad",
            base: "zigbee2mqtt",
            model: "C4-KD120",
            action: "button_4_single",
            button: "button_4",
            gesture: "single",
            command: "remote_button_short_press",
        });
        expect(heardFrom(payload, 1700)).toEqual({
            at: 1700,
            source: "zigbee2mqtt",
            action: "button_4_single",
            button: "button_4",
            payload: {model: "C4-KD120", action: "button_4_single", button: "button_4", gesture: "single", command: "remote_button_short_press"},
        });
        expect(heardFrom("nope", 0)).toBeNull();
    });

    it("is said in words: control4-z2m's actions with their times, then Home Assistant's events, or that nothing came", () => {
        expect(heardWords([])).toBe("nothing arrived");
        expect(heardWords([{at: 1700, source: "zigbee2mqtt", action: "button_4_single"}])).toBe("button_4_single +1.7 s; nothing in Home Assistant");
        expect(heardWords([{at: 100, source: "home-assistant", event: "remote_button_short_press", button: 3}])).toBe(
            "nothing from control4-z2m; Home Assistant: remote_button_short_press (button 3)",
        );
    });

    it("ends at the action that ends its gesture, for its button", () => {
        const h = (action: string) => ({at: 0, source: "zigbee2mqtt" as const, action});
        expect(endsPress("tap", 4, h("button_4_single"))).toBe(true);
        expect(endsPress("tap", 4, h("button_4_fast_single"))).toBe(false);
        expect(endsPress("tap", 4, h("button_5_single"))).toBe(false);
        expect(endsPress("double", 1, h("button_1_double"))).toBe(true);
        expect(endsPress("hold", 1, h("button_1_hold"))).toBe(false);
        expect(endsPress("hold", 1, h("button_1_hold_release"))).toBe(true);
    });
});

/** A test's result, as the page has it at the report. */
function aResult(): TestResult {
    const who: WhoItIs = {
        model: "C4-KD120",
        reportedModel: null,
        definition: {model: "C4-KD120", vendor: "Control4", description: "Keypad dimmer (untested)"},
        exposes: ["light (state, brightness)", "action: 119 values"],
        softwareBuild: null,
        studio: "0.9.0",
        homeAssistant: "2026.12.1",
        zigbee2mqtt: "2.14.3",
        control4z2m: "0.6.0",
        positions: [1, 4],
        positionsFrom: "layout",
        names: [
            ["Hall keypad", "device 7"],
            ["Hall", "area 3"],
        ],
    };
    const answers: Answer[] = [
        {
            question: "c4.sy.fwv",
            reply: {sequence: "0041", status: "000", namespace: "c4.sy.fwv", data: ["05", "02", "1c"], raw_text: "0r0041 000 c4.sy.fwv 05 02 1c"},
            ms: 140,
        },
        {question: "c4.dmx.pwr", reply: null, ms: 5000},
    ];
    const presses: Press[] = GESTURE_ORDER.map((gesture) => ({
        button: 1,
        gesture,
        heard: [
            {at: 200, source: "zigbee2mqtt", action: `button_1_${gesture === "tap" ? "single" : gesture === "double" ? "double" : "hold_release"}`},
            {at: 210, source: "home-assistant", event: "remote_button_short_press", button: 1},
        ],
        saw: gesture === "hold" ? "nothing" : "light",
    }));
    return {who, answers, presses, skipped: [4]};
}

describe("the report", () => {
    it("fills the Device test form's fields, with what the device is, its answers and its presses, cleaned of the house's names", () => {
        const r = aResult();
        r.presses[0].heard.push({at: 900, source: "zigbee2mqtt", action: "button_1_tap_known", payload: {note: "pressed at the Hall keypad"}});
        const f = testFields(r);
        expect(f.model).toBe("C4-KD120");
        expect(f.firmware).toBe("05 02 1c");
        expect(f.versions).toBe("Control4 Studio 0.9.0, Home Assistant 2026.12.1, Zigbee2MQTT 2.14.3, control4-z2m 0.6.0");
        expect(f.answers.split("\n")).toEqual([
            "Zigbee2MQTT's definition: Control4 C4-KD120: Keypad dimmer (untested)",
            "Exposes: light (state, brightness); action: 119 values",
            "Button positions: 1, 4 (its button_layout)",
            "",
            "c4.sy.fwv: status 000, 05 02 1c (sequence 0041, 140 ms)",
            "c4.dmx.pwr: no answer in 5 s",
        ]);
        expect(f.presses.split("\n")).toEqual([
            "Button 1, Tap: button_1_single +0.2 s, button_1_tap_known +0.9 s; Home Assistant: remote_button_short_press (button 1); the light did something",
            "Button 1, Double-tap: button_1_double +0.2 s; Home Assistant: remote_button_short_press (button 1); the light did something",
            "Button 1, Hold: button_1_hold_release +0.2 s; Home Assistant: remote_button_short_press (button 1); the light did nothing",
            "Button 4: skipped",
        ]);
        expect(f.notes).toBe("");
    });

    it("keeps the presses of a button skipped part way, and says the rest were skipped", () => {
        const r = aResult();
        r.presses.push({button: 4, gesture: "tap", heard: [], saw: "nothing"});
        expect(testFields(r).presses.split("\n").slice(3)).toEqual(["Button 4, Tap: nothing arrived; the light did nothing", "Button 4, the rest: skipped"]);
        r.skipped = [];
        expect(testFields(r).presses.split("\n").slice(3)).toEqual([
            "Button 4, Tap: nothing arrived; the light did nothing",
            "Button 4, Double-tap: not tried",
            "Button 4, Hold: not tried",
        ]);
    });

    it("cleans what a field says of the house's names", () => {
        const r = aResult();
        r.who.reportedModel = "C4-KD120 in the Hall keypad";
        expect(testFields(r).model).toBe("C4-KD120 (checked in as C4-KD120 in the device 7)");
    });

    it("opens the Device test form with its fields filled by their ids, and its form has those fields", () => {
        const f = testFields(aResult());
        const {url, rest} = testLink(f);
        expect(url.startsWith(`${NEW_ISSUE}?template=device_test.yml&`)).toBe(true);
        const sent = Object.fromEntries(new URL(url).searchParams);
        expect(sent).toEqual({template: "device_test.yml", model: f.model, firmware: f.firmware, versions: f.versions, answers: f.answers, presses: f.presses});
        expect(rest).toBe("");
        const form = parse(fs.readFileSync(path.resolve(__dirname, "..", ".github", "ISSUE_TEMPLATE", "device_test.yml"), "utf8"));
        expect(form.labels).toEqual(["new-device"]);
        const ids = form.body.flatMap((b: {id?: string}) => (b.id ? [b.id] : []));
        expect(ids).toEqual(Object.keys(f));
    });

    it("cuts the presses first when the link is too long, and hands back the rest", () => {
        const f = testFields(aResult());
        const presses = Array.from({length: 400}, (_, i) => `Button ${i}, Tap: button_${i}_single +0.2 s; the light did something`).join("\n");
        const {url, rest} = testLink({...f, presses});
        expect(url.length).toBeLessThanOrEqual(LINK_MAX);
        const sent = new URL(url).searchParams.get("presses") ?? "";
        expect(sent.endsWith(DEVICE_TEST_FORM.pasteTheRest)).toBe(true);
        expect(`${sent.slice(0, -DEVICE_TEST_FORM.pasteTheRest.length - 1)}\n${rest}`).toBe(presses);
        expect(new URL(url).searchParams.get("answers")).toBe(f.answers);
    });

    it("downloads as a file with the same, cleaned, and the report as the person left it", () => {
        const r = aResult();
        r.presses[0].heard[0].payload = {note: "Hall keypad"};
        const report = {...testFields(r), notes: "Its LEDs stayed blue."};
        const file = testFile(r, report, "2026-12-18T12:00:00.000Z");
        expect(file).toMatchObject({format: "control4-studio-device-test", formatVersion: 1, at: "2026-12-18T12:00:00.000Z", report, skipped: [4]});
        const text = JSON.stringify(file);
        expect(text).not.toContain("Hall");
        expect(text).not.toContain('"names"');
        expect(text).toContain("device 7");
    });
});

describe("Zigbee2MQTT's exposes", () => {
    it("are said in short, with the actions the device can send", () => {
        const {words, actions} = exposesOf([
            {
                type: "light",
                features: [
                    {name: "state", property: "state"},
                    {name: "brightness", property: "brightness"},
                ],
            },
            {type: "enum", name: "action", property: "action", values: ["button_1_single", "button_4_hold"]},
            {type: "numeric", name: "power", property: "power"},
            {type: "switch", endpoint: "l2", features: [{name: "state", property: "state_l2"}]},
        ]);
        expect(words).toEqual(["light (state, brightness)", "action: 2 values", "power", "switch l2 (state_l2)"]);
        expect(actions).toEqual(["button_1_single", "button_4_hold"]);
    });
});

/** The demo house, its made-up model (a KD120 in all but name) and the device that has just joined, and a broker that records what is published to it. */
function demoTest() {
    const snap = demoSnapshot(fixtures, Date.parse("2026-12-18T12:00:00Z"));
    const kd120 = snap.devices.find((d) => d.model_id === DEMO_UNKNOWN_MODEL);
    const joined = snap.devices.find((d) => d.name === "Just joined");
    if (!kd120 || !joined) throw new Error("The demo house has no model Studio can't set up, or no device that has just joined.");
    const published: [string, string][] = [];
    const inner: MqttLink = {
        subscribe: async () => () => {},
        publish: async (topic, payload) => {
            published.push([topic, payload]);
        },
    };
    const listeners = new Set<(e: LiveEvent) => void>();
    // the house's devices Studio can't set up, as the demo server has them: the made-up model answers and presses, the other doesn't
    const untested = demoUntested(snap);
    expect(untested.map((d) => [d.model, d.positions, d.answers])).toEqual(
        expect.arrayContaining([
            [DEMO_UNKNOWN_MODEL, [1, 4, 5, 6], true],
            ["C4-Zigbee", [], false],
        ]),
    );
    const mqtt = demoTestDevices(inner, untested, (id, button, event) => {
        for (const fn of listeners) fn({kind: "press", device: id, button, event});
    });
    const sent: [string, string][] = [];
    const watched: MqttLink = {
        subscribe: (t, fn) => mqtt.subscribe(t, fn),
        publish: async (topic, payload) => {
            sent.push([topic, payload]);
            await mqtt.publish(topic, payload);
        },
    };
    const tests = deviceTests({
        mqtt: watched,
        events: (fn) => {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
        cue: (ieee, button, gesture) => mqtt.cue(ieee, button, gesture),
        waits: {devices: 1_000, settle: 20, answer: 1_000},
    });
    return {snap, kd120, joined, tests, sent, published};
}

describe("the server's test, against the demo house's made-up model", () => {
    it("finds who it is: Zigbee2MQTT's definition and exposes, the versions, its positions from its layout", async () => {
        const {snap, kd120, tests} = demoTest();
        const r = await tests.who(snap, kd120.id, {
            studio: "0.9.0",
            homeAssistant: undefined,
            overview: {instances: [{base: "zigbee2mqtt", version: "0.4.1", z2mVersion: "2.14.3"}]} as never,
        });
        if (!r.ok) throw new Error(r.error);
        expect(r.value).toMatchObject({
            model: DEMO_UNKNOWN_MODEL,
            reportedModel: null,
            definition: {model: DEMO_UNKNOWN_MODEL, vendor: "Control4", description: "Keypad dimmer (untested)"},
            studio: "0.9.0",
            homeAssistant: null,
            zigbee2mqtt: "2.14.3",
            control4z2m: "0.4.1",
            positions: [1, 4, 5, 6],
            positionsFrom: "layout",
        });
        expect(r.value.exposes).toContain("light (state, brightness)");
        expect(r.value.names.some(([name]) => name === kd120.name)).toBe(true);
    });

    it("is only for a Control4 device Studio can't set up, in Zigbee2MQTT", async () => {
        const {snap, tests} = demoTest();
        const keypad = snap.devices.find((d) => d.model_id === "C4-KP6-Z");
        for (const id of [keypad?.id ?? "", "f".repeat(32)]) {
            expect(await tests.who(snap, id, {studio: "0.9.0", homeAssistant: undefined, overview: undefined})).toMatchObject({ok: false, status: 404});
            expect(await tests.ask(snap, id, {question: "c4.sy.fwv"})).toMatchObject({ok: false, status: 404});
            expect(await tests.listen(snap, id, {button: 1, gesture: "tap"})).toMatchObject({ok: false, status: 404});
        }
    });

    it("refuses any question but a read-only one, and sends nothing", async () => {
        const {snap, kd120, tests, sent, published} = demoTest();
        for (const question of ["c4.dmx.led 00 03 ff0000", "c4.sy.rbt", "c4.sy.fwv x", "", 7, undefined])
            expect(await tests.ask(snap, kd120.id, {question})).toEqual({ok: false, status: 400, error: NOT_ASKED});
        expect(await tests.ask(snap, kd120.id, null)).toEqual({ok: false, status: 400, error: NOT_ASKED});
        expect(sent).toEqual([]);
        expect(published).toEqual([]);
    });

    it("asks a question as control4-z2m's c4_get and has the answer from the device's state", async () => {
        const {snap, kd120, tests, sent} = demoTest();
        const r = await tests.ask(snap, kd120.id, {question: "c4.dmx.led 01 00"});
        if (!r.ok) throw new Error(r.error);
        expect(sent).toEqual([[`zigbee2mqtt/${kd120.name}/set/c4_get`, "c4.dmx.led 01 00"]]);
        expect(r.value.question).toBe("c4.dmx.led 01 00");
        expect(r.value.reply).toMatchObject({status: "000", namespace: "c4.dmx.led", data: ["01", "00", "000000"]});
        expect(r.value.ms).toBeLessThan(1_000);
    });

    it("says no answer when the device gives none in time", async () => {
        const {snap, joined, tests, sent} = demoTest();
        const r = await tests.ask(snap, joined.id, {question: "c4.sy.fwv"});
        if (!r.ok) throw new Error(r.error);
        expect(sent).toEqual([["zigbee2mqtt/Just joined/set/c4_get", "c4.sy.fwv"]]);
        expect(r.value.reply).toBeNull();
        expect(r.value.ms).toBeGreaterThanOrEqual(1_000);
    });

    it("asks one question at a time", async () => {
        const {snap, kd120, tests} = demoTest();
        const first = tests.ask(snap, kd120.id, {question: "c4.dmx.dim"});
        expect(await tests.ask(snap, kd120.id, {question: "c4.dmx.pwr"})).toMatchObject({ok: false, status: 409});
        expect(await tests.listen(snap, kd120.id, {button: 1, gesture: "tap"})).toMatchObject({ok: false, status: 409});
        expect((await first).ok).toBe(true);
    });

    it("hears a press: control4-z2m's events and Home Assistant's, until the action that ends it", async () => {
        const {snap, kd120, tests} = demoTest();
        const r = await tests.listen(snap, kd120.id, {button: 4, gesture: "hold"});
        if (!r.ok) throw new Error(r.error);
        const actions = r.value.heard.filter((h) => h.source === "zigbee2mqtt").map((h) => h.action);
        expect(actions).toEqual(["button_4_press", "button_4_hold", "button_4_hold_release"]);
        expect(r.value.heard.filter((h) => h.source === "home-assistant").map((h) => h.event)).toEqual([
            "initial_switch_press",
            "remote_button_long_press",
            "remote_button_long_release",
        ]);
        // it stopped a moment after the hold's release, long before the 12 s a hold is given
        expect(r.value.ms).toBeLessThan(1_000 + AFTER_END + 500);
        for (const h of r.value.heard) expect(JSON.stringify(h)).not.toContain(kd120.name ?? "?");
    });

    it("hears nothing from a button the device hasn't got, for as long as it was asked to listen", async () => {
        const {snap, kd120, tests} = demoTest();
        const r = await tests.listen(snap, kd120.id, {button: 2, gesture: "tap", ms: 1_000});
        if (!r.ok) throw new Error(r.error);
        expect(r.value.heard).toEqual([]);
        expect(r.value.ms).toBeGreaterThanOrEqual(1_000);
    });

    it("refuses a listen that names no button or press", async () => {
        const {snap, kd120, tests} = demoTest();
        for (const body of [{button: 0, gesture: "tap"}, {button: 1.5, gesture: "tap"}, {button: 1, gesture: "triple"}, {button: "1", gesture: "tap"}, null])
            expect(await tests.listen(snap, kd120.id, body), JSON.stringify(body)).toMatchObject({ok: false, status: 400});
    });

    it("has no MQTT without Home Assistant's", async () => {
        const {snap, kd120} = demoTest();
        const none = deviceTests({mqtt: undefined});
        expect(await none.ask(snap, kd120.id, {question: "c4.sy.fwv"})).toMatchObject({ok: false, status: 501});
    });
});
