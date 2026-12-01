// Copying a button's or a device's set-up (src/model/copy-set-up.ts): what comes over, what is left out and why, on
// each kind of device, and that a copy saved through writeConfig writes only what differs where it lands.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {type CopyPlace, changes, copyButton, copyDevice, placeOf} from "../src/model/copy-set-up";
import {type Inputs, readConfig, sceneProblems, writeConfig} from "../src/model/device-config";
import {PROFILES} from "../src/model/profiles";
import {demoSnapshot} from "../src/server/demo";
import {deviceDetail, listDevices} from "../src/server/inventory";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
/** The c4_device automations of a real house, with every name, id and entity replaced. */
const HOUSE: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));

/** A device of a model with these inputs: its paddle halves drive nothing unless `paddle` says so. */
function place(model: string, inputs: Inputs = {}, more: Partial<CopyPlace> = {}): CopyPlace {
    const profile = PROFILES[model];
    return {
        name: more.name ?? profile.name,
        model,
        labels: profile.buttons,
        paddle: profile.buttons.map(() => null),
        config: readConfig(inputs, catalogue),
        ...more,
    };
}

const SCENE = [{action: "scene.apply", data: {entities: {"light.a": "on", "light.b": {state: "on", brightness_pct: 40}}}}];
const SCRIPT = [{action: "script.turn_on", target: {entity_id: "script.goodnight"}}];

/** A keypad whose Button 1 has something in every part a copy can bring, and in the parts it never does. */
const FULL: Inputs = {
    b1_targets: ["light.a", "light.b"],
    b1_mode: "dim",
    b1_hold: true,
    b1_hold_style: "smooth",
    b1_action: SCRIPT,
    b1_double: SCRIPT,
    b1_triple: [{action: "light.turn_off", target: {entity_id: "light.c"}}],
    b1_room_night: "quad",
    b1_led: ["select.keypad_led_2_color"],
    b1_watch: ["binary_sensor.door"],
    b1_on: "Blue",
    b1_off: "Red",
    b1_night_on: "Amber",
    b1_night_off: "Off",
};
const keypad = () => place("C4-KP6-Z", FULL, {name: "Hall keypad"});

describe("copying a button", () => {
    it("onto another button of its own device brings everything but the other LEDs it lights, and leaves itself alone", () => {
        const from = keypad();
        const r = copyButton({place: from, button: 1}, from, [1, 3], {targets: true});
        expect(r.refused).toBeUndefined();
        expect(r.config.buttons[0]).toEqual(from.config.buttons[0]);
        expect(r.config.buttons[2]).toEqual({...from.config.buttons[0], led: []});
        expect(r.config.buttons[1]).toEqual(from.config.buttons[1]);
        expect(r.came).toEqual([
            "Button 3: what a tap does, its Targets, hold to dim, the double tap, the triple tap, Room Night Mode's tap, the LED colours and its LED watches.",
        ]);
        expect(r.left).toEqual(["Button 3: the other LEDs it lights there are left out: those LED colour selects are that button's own."]);
        // the source is not changed
        expect(from.config).toEqual(keypad().config);
    });

    it("onto another device's button leaves that button's Targets and LED watches as they are, unless asked for", () => {
        const to = place("C4-KP3-Z", {b2_targets: ["light.z"], b2_watch: ["light.y"], b2_hold: false}, {name: "Stairs keypad"});
        const r = copyButton({place: keypad(), button: 1}, to, [2], {targets: false});
        const b = r.config.buttons[1];
        expect(b).toMatchObject({targets: ["light.z"], watch: ["light.y"], led: []});
        expect(b).toMatchObject({mode: "dim", hold: true, holdStyle: "smooth", roomNight: "quad", on: "Blue", off: "Red", nightOn: "Amber", nightOff: "Off"});
        expect([b.tap, b.double, b.triple, b.quad].map((a) => a.kind)).toEqual(["yaml", "yaml", "yaml", "none"]);
        expect(r.came).toEqual(["Button 2: what a tap does, hold to dim, the double tap, the triple tap, Room Night Mode's tap and the LED colours."]);
        expect(r.config.buttons[0]).toEqual(to.config.buttons[0]);

        const asked = copyButton({place: keypad(), button: 1}, to, [2], {targets: true}).config.buttons[1];
        expect(asked).toMatchObject({targets: ["light.a", "light.b"], watch: ["binary_sensor.door"], led: []});
    });

    it("says nothing came over, and changes nothing, when the button already has it all", () => {
        const from = keypad();
        const to = place("C4-KP6-Z", {...FULL, b1_targets: ["light.other"], b1_led: [], b1_watch: []});
        const r = copyButton({place: from, button: 1}, to, [1], {targets: false});
        expect(r.came).toEqual([]);
        expect(changes(r, to)).toBe(false);
    });

    it("leaves a hold out on a paddle half that drives its own load, and brings it to one that doesn't", () => {
        const plain = () => place("C4-KP6-Z", {...FULL, b1_led: []}, {name: "Hall keypad"});
        // a button holds to dim unless its automation says not: these say not
        const NO_HOLD = {b1_hold: false, b2_hold: false};
        const dimmer = (paddle: (boolean | null)[]) => place("C4-DIM1-Z", NO_HOLD, {paddle});
        const drives = copyButton({place: plain(), button: 1}, dimmer([true, true]), [1], {targets: false});
        expect(drives.config.buttons[0]).toMatchObject({hold: false, holdStyle: "stepped", mode: "dim"});
        expect(drives.left).toEqual(["Top: hold to dim is left out: here the paddle drives its own load, which a hold ramps by itself."]);
        expect(drives.came).toEqual(["Top: what a tap does, the double tap, the triple tap, Room Night Mode's tap and the LED colours."]);
        for (const paddle of [
            [false, false],
            [null, null],
        ]) {
            const r = copyButton({place: plain(), button: 1}, dimmer(paddle), [2], {targets: false});
            expect(r.config.buttons[1]).toMatchObject({hold: true, holdStyle: "smooth"});
            expect(r.left).toEqual([]);
        }
        // an APD120's halves each have their own setting
        const apd = copyButton({place: plain(), button: 1}, place("C4-APD120", NO_HOLD, {paddle: [true, false]}), [1, 2], {targets: false});
        expect(apd.config.buttons.slice(0, 2).map((b) => b.hold)).toEqual([false, true]);
        // one that drives its load and has a hold set anyway keeps it: nothing to say
        expect(copyButton({place: plain(), button: 1}, place("C4-DIM1-Z", {}, {paddle: [true, true]}), [1], {targets: false}).left).toEqual([]);
        // a button that doesn't hold takes the hold off, and leaves the style, which means nothing without one
        const off = copyButton({place: place("C4-KP6-Z", {b1_hold: false}), button: 1}, place("C4-KP6-Z", {b1_hold_style: "smooth"}), [1], {targets: false});
        expect(off.config.buttons[0]).toMatchObject({hold: false, holdStyle: "smooth"});
    });

    it("brings a Scene only with its lights: without them the tap stays as it was, and says so", () => {
        const from = place("C4-KP6-Z", {b2_mode: "scene", b2_action: SCENE, b2_targets: ["light.a", "light.b"], b2_double: SCRIPT}, {name: "Hall keypad"});
        expect(sceneProblems(from.config.buttons[1])).toEqual([]);
        const to = place("C4-KP6-Z", {b4_targets: ["light.z"], b4_mode: "on"});

        const without = copyButton({place: from, button: 2}, to, [4], {targets: false});
        expect(without.config.buttons[3]).toMatchObject({mode: "on", targets: ["light.z"], tap: {kind: "none"}, double: {kind: "yaml"}});
        expect(without.came).toEqual(["Button 4: the double tap."]);
        expect(without.left).toEqual([
            "Button 4: what a tap does stays as it is here, because it is a Scene there and a Scene is its lights: copy what it controls too to bring it.",
        ]);

        const whole = copyButton({place: from, button: 2}, to, [4], {targets: true});
        expect(whole.config.buttons[3]).toMatchObject({mode: "scene", targets: ["light.a", "light.b"], tap: from.config.buttons[1].tap});
        expect(sceneProblems(whole.config.buttons[3])).toEqual([]);
        expect(whole.came).toEqual(["Button 4: its Scene and the double tap."]);
        expect(whole.left).toEqual([]);
    });

    it("leaves a Scene button's own Scene alone when another Scene is copied without its lights", () => {
        const from = place("C4-KP6-Z", {b1_mode: "scene", b1_action: SCENE, b1_targets: ["light.a", "light.b"]});
        const own = [{action: "scene.apply", data: {entities: {"light.z": "off"}}}];
        const to = place("C4-KP6-Z", {b1_mode: "scene", b1_action: own, b1_targets: ["light.z"]});
        const r = copyButton({place: from, button: 1}, to, [1], {targets: false});
        expect(r.config).toEqual(to.config);
        expect(r.left).toEqual(["Button 1: its Scene stays as it is here: a Scene is its lights, and those are this button's own."]);
    });

    it("turns a Scene button into what is copied onto it: its lights stay as its Targets, its scene.apply goes", () => {
        const own = [{action: "scene.apply", data: {entities: {"light.z": "off"}}}];
        const to = place("C4-KP6-Z", {b1_mode: "scene", b1_action: own, b1_targets: ["light.z"]});
        const r = copyButton({place: place("C4-KP6-Z", {b3_mode: "off"}), button: 3}, to, [1], {targets: false});
        expect(r.config.buttons[0]).toMatchObject({mode: "off", targets: ["light.z"], tap: {kind: "none"}});
        expect(r.came).toEqual(["Button 1: what a tap does."]);
    });

    /** Each kind of device a button can land on, its Button 2 not holding: whether a hold comes, and whether the LED colours do. */
    const to = (model: string, paddle?: boolean[]) => () => place(model, {b2_hold: false}, paddle ? {paddle} : {});
    const KINDS: [name: string, to: () => CopyPlace, hold: boolean, leds: boolean][] = [
        ["a keypad", to("C4-KP3-Z"), true, true],
        ["a configurable keypad", to("C4-KC120277"), true, true],
        ["a dimmer whose paddle only reports taps", to("C4-DIM1-Z", [false, false]), true, true],
        ["a dimmer whose paddle drives its load", to("C4-DIM1-Z", [true, true]), false, true],
        ["a switch whose paddle drives its load", to("C4-SW120277", [true, true]), false, true],
        ["a fireplace switch", to("C4-FS1-Z"), true, false],
        ["a fan controller", to("C4-4SF120"), true, false],
        ["an outlet", to("LOZ-5S1-W"), true, false],
    ];
    const SOURCES: [name: string, from: () => CopyPlace, leds: boolean][] = [
        ["a keypad", () => place("C4-KP6-Z", FULL), true],
        ["a dimmer", () => place("C4-DIM1-Z", FULL), true],
        ["a fan controller", () => place("C4-4SF120", FULL), false],
        ["an outlet", () => place("LOZ-5S1-W", FULL), false],
    ];
    for (const [source, from, fromLeds] of SOURCES)
        for (const [kind, to, hold, leds] of KINDS)
            it(`from ${source} onto ${kind}: the taps always, a hold ${hold ? "too" : "never"}, the LED colours ${fromLeds && leds ? "too" : "never"}`, () => {
                const dest = to();
                const r = copyButton({place: from(), button: 1}, dest, [2], {targets: false});
                const b = r.config.buttons[1];
                expect(b).toMatchObject({mode: "dim", roomNight: "quad", targets: [], watch: [], led: []});
                expect([b.tap.kind, b.double.kind, b.triple.kind]).toEqual(["yaml", "yaml", "yaml"]);
                expect(b.hold).toBe(hold);
                expect(b.on).toBe(fromLeds && leds ? "Blue" : dest.config.buttons[1].on);
                const about = (word: string) => r.left.filter((l) => l.includes(word)).length;
                expect(about("hold to dim")).toBe(hold ? 0 : 1);
                // the colours that didn't come are said once, where one of the two has LEDs: between two without, there is nothing to say
                expect(about("LED colours")).toBe(fromLeds === leds ? 0 : 1);
                expect(r.left.every((l) => l.startsWith(`${dest.labels[1]}: `))).toBe(true);
            });

    it("says why the LED colours are left out, by which device has no LEDs c4_device drives", () => {
        const onto = copyButton({place: keypad(), button: 1}, place("LOZ-5S1-W"), [1], {targets: true});
        expect(onto.left).toEqual(["Outlet 1: the LED colours are left out, because c4_device drives no LEDs on a switched outlet."]);
        expect(onto.config.buttons[0]).toMatchObject({on: "Green", watch: [], targets: ["light.a", "light.b"]});
        const from = copyButton({place: place("C4-4SF120", {b1_mode: "on"}, {name: "Bedroom fan"}), button: 1}, place("C4-KP3-Z", {b1_on: "Blue"}), [1], {
            targets: false,
        });
        expect(from.left).toEqual(["Button 1: the LED colours stay as they are here, because Bedroom fan has no LEDs c4_device drives."]);
        expect(from.config.buttons[0]).toMatchObject({on: "Blue", mode: "on"});
    });

    it("refuses a button the device doesn't have, and changes nothing", () => {
        const to = place("C4-KP3-Z", {}, {name: "Stairs keypad"});
        const r = copyButton({place: keypad(), button: 1}, to, [2, 5], {targets: false});
        expect(r).toEqual({config: to.config, came: [], left: [], refused: "Stairs keypad has no button 5."});
        expect(copyButton({place: place("C4-DIM1-Z", {}, {name: "Porch dimmer"}), button: 3}, to, [1], {targets: false}).refused).toBe(
            "Porch dimmer has no button 3.",
        );
    });
});

describe("copying a device", () => {
    const dimmers = HOUSE.filter((h) => !Object.keys(h).some((k) => /^b[3-6]_/.test(k)));

    it("onto itself changes nothing, for every automation of a real house", () => {
        for (const inputs of HOUSE) {
            const model = dimmers.includes(inputs) ? "C4-DIM1-Z" : "C4-KC120277";
            for (const targets of [false, true]) {
                const p = place(model, inputs, {paddle: [true, false]});
                const r = copyDevice(p, p, {targets}, catalogue);
                expect(r.config).toEqual(p.config);
                expect(r).toMatchObject({came: [], left: []});
                expect(changes(r, p)).toBe(false);
                // a note at most: two keypads whose keycaps aren't set
                expect(r.refused).toBeUndefined();
            }
        }
    });

    const FROM: Inputs = {
        c4_device: "a".repeat(32),
        room_extra: ["light.extra_a"],
        b1_targets: ["light.a"],
        b1_mode: "on",
        b1_hold_style: "smooth",
        b1_watch: ["light.watch_a"],
        b2_mode: "scene",
        b2_action: SCENE,
        b2_targets: ["light.a", "light.b"],
        b3_hold: false,
        b3_double: SCRIPT,
        b3_on: "Blue",
        tap_response: "instant",
        night_entity: "input_boolean.night_mode",
        night_brightness: 5,
        room_lights: ["light.room_a"],
        z2m_base_topic: "zigbee2mqtt_upstairs",
    };
    const TO: Inputs = {
        c4_device: "b".repeat(32),
        room_extra: ["light.extra_b"],
        b1_targets: ["light.z"],
        b1_hold: false,
        b1_watch: ["light.watch_z"],
        b2_targets: ["light.y"],
        b3_targets: ["light.x"],
        night_brightness: 20,
        room_lights: ["light.room_b"],
    };

    it("onto another of its model brings every button and the settings; what the other controls stays its own", () => {
        const from = place("C4-KP6-Z", FROM, {name: "Hall keypad"});
        const to = place("C4-KP6-Z", TO, {name: "Stairs keypad"});
        const r = copyDevice(from, to, {targets: false}, catalogue);
        expect(r.refused).toBeUndefined();
        const c = r.config;
        expect(c.device).toBe("b".repeat(32));
        expect(c.roomExtra).toEqual(["light.extra_b"]);
        expect(c.buttons.map((b) => b.targets)).toEqual([["light.z"], ["light.y"], ["light.x"], [], [], []]);
        expect(c.buttons[0]).toMatchObject({mode: "on", hold: true, holdStyle: "smooth", watch: ["light.watch_z"]});
        // Button 2 is a Scene there: without its lights it stays as it is here
        expect(c.buttons[1]).toEqual(to.config.buttons[1]);
        expect(c.buttons[2]).toMatchObject({hold: false, on: "Blue", double: {kind: "yaml"}});
        expect(c.settings).toMatchObject({
            tap_response: "instant",
            night_entity: "input_boolean.night_mode",
            night_brightness: 5,
            room_lights: ["light.room_b"],
            z2m_base_topic: "zigbee2mqtt",
        });
        expect(r.came).toEqual([
            "Button 1: what a tap does and hold to dim.",
            "Button 3: hold to dim, the double tap and the LED colours.",
            "Automation settings: Single-tap response, Night follows and Night brightness (%).",
        ]);
        expect(r.left).toEqual([
            "Button 2: what a tap does stays as it is here, because it is a Scene there and a Scene is its lights: copy what it controls too to bring it.",
            "Zigbee2MQTT base topic stays as it is here: it is this device's own.",
        ]);
    });

    it("brings what it controls too when asked: Targets, Scene lights, LED watches, Room extras and Room lights, never the device or its base topic", () => {
        const from = place("C4-KP6-Z", FROM, {name: "Hall keypad"});
        const to = place("C4-KP6-Z", TO, {name: "Stairs keypad"});
        const r = copyDevice(from, to, {targets: true}, catalogue);
        expect(r.config).toEqual({...from.config, device: "b".repeat(32), settings: {...from.config.settings, z2m_base_topic: "zigbee2mqtt"}});
        expect(r.came).toEqual([
            "Button 1: what a tap does, its Targets, hold to dim and its LED watches.",
            "Button 2: its Scene.",
            "Button 3: its Targets, hold to dim, the double tap and the LED colours.",
            "Automation settings: Single-tap response, Night follows, Room lights, Night brightness (%) and Room extras.",
        ]);
        expect(r.left).toEqual(["Zigbee2MQTT base topic stays as it is here: it is this device's own."]);
    });

    it("leaves a hold out on the halves of the other dimmer that drive its own load", () => {
        const from = place("C4-DIM1-Z", {b1_targets: ["light.a"]}, {paddle: [false, false]});
        const r = copyDevice(from, place("C4-DIM1-Z", {b1_hold: false, b2_hold: false}, {paddle: [true, true]}), {targets: false}, catalogue);
        expect(r.config.buttons.map((b) => b.hold)).toEqual([false, false, true, true, true, true]);
        expect(r.came).toEqual([]);
        // buttons with the same thing to say share a line
        expect(r.left).toEqual(["Top and Bottom: hold to dim is left out: here the paddle drives its own load, which a hold ramps by itself."]);
    });

    it("says once what several buttons have in common", () => {
        const colours = {on: "Blue", led: ["select.hall_keypad_led_1_color"]};
        const from = place("C4-KP6-Z", Object.fromEntries([1, 2, 4].flatMap((n) => Object.entries(colours).map(([k, v]) => [`b${n}_${k}`, v]))));
        const r = copyDevice(from, place("C4-KP6-Z", {b6_hold: false}), {targets: false}, catalogue);
        expect(r.came).toEqual(["Buttons 1, 2 and 4: the LED colours.", "Button 6: hold to dim."]);
        expect(r.left).toEqual(["Buttons 1, 2 and 4: the other LEDs it lights there are left out: those LED colour selects are that button's own."]);
    });

    it("refuses another model, and changes nothing", () => {
        const to = place("C4-KP3-Z", TO, {name: "Stairs keypad"});
        const r = copyDevice(place("C4-KP6-Z", FROM), to, {targets: true}, catalogue);
        expect(r).toEqual({
            config: to.config,
            came: [],
            left: [],
            refused: "Stairs keypad is a 3-button keypad, not a 6-button keypad: a device's set-up goes onto the same model only.",
        });
        expect(changes(r, to)).toBe(false);
    });

    describe("a KC120277", () => {
        const kc = (name: string, layout: string | null, numbering = "fitted", inputs: Inputs = {}) =>
            place("C4-KC120277", inputs, {name, keycaps: {layout, numbering}});
        const from = kc("Hall keypad", "1, 2, 3, 4, 5", "fitted", {b4_mode: "room_off", night_brightness: 5});

        it("copies onto one with the same keycaps, however its layout is written", () => {
            const r = copyDevice(from, kc("Stairs keypad", "1,2,3 4;5"), {targets: false}, catalogue);
            expect(r.refused).toBeUndefined();
            expect(r.note).toBeUndefined();
            expect(r.config.buttons[3].mode).toBe("room_off");
            expect(r.came).toEqual(["Button 4: what a tap does.", "Automation settings: Night brightness (%)."]);
        });

        it("refuses one with other keycaps, or numbered another way, and says which", () => {
            expect(copyDevice(from, kc("Stairs keypad", "1, 3, 5"), {targets: false}, catalogue).refused).toBe(
                "Its keycaps are fitted differently (“1, 3, 5” here, “1, 2, 3, 4, 5” on Hall keypad), so its buttons are not the same keys. Copy button by button.",
            );
            expect(copyDevice(from, kc("Stairs keypad", "1, 2, 3, 4, 5", "pairs"), {targets: false}, catalogue).refused).toBe(
                "Its buttons are numbered differently (pairs here, fitted on Hall keypad), so its buttons are not the same keys. Copy button by button.",
            );
        });

        it("refuses when only one's keycaps are set, naming the one to set", () => {
            const unset = kc("Stairs keypad", null, "pairs");
            const why =
                "'s keycaps are not set, so Studio can't tell that the two keypads are fitted alike. Set them on its page (Keycaps, under its drawing), or copy button by button.";
            expect(copyDevice(from, unset, {targets: false}, catalogue).refused).toBe(`Stairs keypad${why}`);
            expect(copyDevice(unset, from, {targets: false}, catalogue).refused).toBe(`Stairs keypad${why}`);
            // a layout no kit makes is as good as none
            expect(copyDevice(from, kc("Stairs keypad", "9"), {targets: false}, catalogue).refused).toBe(`Stairs keypad${why}`);
        });

        it("goes ahead when neither's are set, with a note to check", () => {
            const r = copyDevice(kc("Hall keypad", null, "pairs", {b2_mode: "off"}), kc("Stairs keypad", null, "pairs"), {targets: false}, catalogue);
            expect(r.refused).toBeUndefined();
            expect(r.note).toBe("Neither keypad's keycaps are set, so Studio can't check that the two are fitted alike: check each button on its page.");
            expect(r.config.buttons[1].mode).toBe("off");
        });
    });

    it("saved, writes only the inputs that differ where it lands: a default stays a default, and what is its own stays", () => {
        for (const targets of [false, true])
            for (const [i, source] of dimmers.entries()) {
                const dest = dimmers[(i + 7) % dimmers.length];
                const from = place("C4-DIM1-Z", source);
                const to = place("C4-DIM1-Z", dest);
                const copied = copyDevice(from, to, {targets}, catalogue);
                const written = writeConfig(copied.config, dest, catalogue);
                expect(written.c4_device).toBe(dest.c4_device);
                for (const key of new Set([...Object.keys(written), ...Object.keys(dest)])) {
                    const input = catalogue.inputs.get(key);
                    const before = key in dest ? dest[key] : input?.default;
                    const there = key in source ? source[key] : input?.default;
                    // an input the copy didn't change is as the destination had it: there or not
                    if (JSON.stringify(written[key]) === JSON.stringify(dest[key]) && key in written === key in dest) continue;
                    // one it changed is new here, has the source's value, and is not what the destination gave already
                    expect(JSON.stringify(written[key]), key).toBe(JSON.stringify(there));
                    expect(JSON.stringify(written[key]), key).not.toBe(JSON.stringify(before));
                }
                // read back, it is the copy
                expect(readConfig(written, catalogue)).toEqual(copied.config);
            }
    });

    it("writes no input at all for a copy that changes nothing", () => {
        const dest: Inputs = {c4_device: "b".repeat(32), b1_targets: ["light.z"]};
        const to = place("C4-KP6-Z", dest);
        const copied = copyDevice(place("C4-KP6-Z", {c4_device: "a".repeat(32), b1_targets: ["light.a"]}), to, {targets: false}, catalogue);
        expect(changes(copied, to)).toBe(false);
        expect(writeConfig(copied.config, dest, catalogue)).toEqual(dest);
    });
});

describe("the demo house", () => {
    const snap = demoSnapshot(HOUSE);
    const detail = (name: string) => {
        const d = deviceDetail(snap, listDevices(snap).find((x) => x.name === name)?.id ?? "", catalogue);
        if (!d) throw new Error(`no demo device ${name}`);
        return d;
    };

    it("has three keypads Keypad 1's set-up copies onto, and says why it doesn't go onto Keypad 9", () => {
        const from = placeOf(detail("Keypad 1"));
        for (const name of ["Keypad 36", "Keypad 37", "Keypad 38"]) {
            const to = placeOf(detail(name));
            const r = copyDevice(from, to, {targets: false}, catalogue);
            expect(r.refused, name).toBeUndefined();
            expect(changes(r, to), name).toBe(true);
            expect(r.config.buttons.map((b) => b.targets)).toEqual(to.config.buttons.map((b) => b.targets));
            expect(r.config.buttons[4].mode).toBe("room_master");
        }
        expect(copyDevice(from, placeOf(detail("Keypad 9")), {targets: false}, catalogue).refused).toMatch(/^Keypad 9's keycaps are not set/);
        expect(copyDevice(from, placeOf(detail("Dimmer 2")), {targets: false}, catalogue).refused).toBe(
            "Dimmer 2 is an in-wall dimmer, not a configurable keypad: a device's set-up goes onto the same model only.",
        );
    });

    it("reads a paddle that drives its own load from the device's page", () => {
        // Dimmer 2 has no Targets: its paddle drives its load, so a keypad button's hold has nothing to do there
        const dimmer = detail("Dimmer 2");
        expect(dimmer.paddle).toEqual([true, true]);
        const to = placeOf(dimmer);
        to.config.buttons[0].hold = false;
        const r = copyButton({place: place("C4-KP6-Z"), button: 1}, to, [1], {targets: false});
        expect(r.config.buttons[0].hold).toBe(false);
        expect(r.left).toEqual(["Top: hold to dim is left out: here the paddle drives its own load, which a hold ramps by itself."]);
    });
});
