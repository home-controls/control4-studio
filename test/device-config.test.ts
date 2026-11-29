// The visual editor's mapping between a c4_device automation's inputs and the editor's model
// (src/model/device-config.ts), held to the copied blueprint and to real automations. That a Scene written
// with brightness_pct is Active within 2 points is tested with the blueprint (test/c4-device.test.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {catalogueGaps, holdWorks, type Inputs, readConfig, type SceneLight, sceneProblems, setScene, writeConfig} from "../src/model/device-config";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
/** The c4_device automations of a real house, with every name, id and entity replaced. */
const HOUSE: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));
const DEVICE = "0123456789abcdef0123456789abcdef";

/** What `inputs` changes `next` makes: each key whose value differs, or that one has and the other hasn't. */
function changedKeys(before: Inputs, next: Inputs): string[] {
    const keys = new Set([...Object.keys(before), ...Object.keys(next)]);
    return [...keys].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(next[k])).sort();
}

describe("the editor's catalogue of c4_device inputs", () => {
    it("reads every input with its section, default and selector, in the form's order", () => {
        const mode = catalogue.inputs.get("b2_mode");
        expect(mode).toMatchObject({section: "b2_section", name: "Tap does", default: "toggle", selectorKind: "select"});
        expect(((mode?.selector.options ?? []) as {value: string}[]).map((o) => o.value)).toContain("scene");
        expect(catalogue.inputs.get("c4_device")).toMatchObject({selectorKind: "device"});
        expect(catalogue.sections.map((s) => s.key).slice(0, 3)).toEqual(["device_section", "b1_section", "b2_section"]);
    });

    it("has no input the editor can neither show nor keep: a new blueprint input fails here first", () => {
        expect(catalogueGaps(catalogue)).toEqual([]);
    });

    it("names a new button input, a missing one, and a setting whose selector it cannot draw", () => {
        const yaml = fs
            .readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8")
            .replace("        b1_hold:\n", "        b1_sparkle:\n          selector:\n            boolean: {}\n        b1_hold:\n")
            .replace(/ {8}b4_quad:\n/, "        b4_quad_renamed:\n")
            .replace("        led_delay:\n", "        led_area:\n          selector:\n            area: {}\n        led_delay:\n");
        expect(catalogueGaps(readCatalogue(yaml))).toEqual([
            "b1_sparkle: a button input the editor does not know",
            "b4_quad: missing from the blueprint",
            "b4_quad_renamed: a button input the editor does not know",
            "led_area: a area selector the editor cannot draw",
        ]);
    });
});

describe("reading and writing a c4_device automation's inputs", () => {
    it("writes back every real automation unchanged when nothing was edited, key order included", () => {
        for (const inputs of HOUSE) {
            const written = writeConfig(readConfig(inputs, catalogue), inputs, catalogue);
            expect(written).toEqual(inputs);
            expect(Object.keys(written)).toEqual(Object.keys(inputs));
        }
    });

    it("shows an input the automation leaves out at the blueprint's default, and doesn't write it", () => {
        const inputs = {c4_device: DEVICE};
        const config = readConfig(inputs, catalogue);
        expect(config.device).toBe(DEVICE);
        expect(config.buttons).toHaveLength(6);
        expect(config.buttons[0]).toMatchObject({targets: [], mode: "toggle", hold: true, holdStyle: "stepped", tap: {kind: "none"}, on: "Green"});
        expect(config.settings.tap_response).toBe("auto");
        expect(writeConfig(config, inputs, catalogue)).toEqual(inputs);
    });

    it("writes only the input that changed", () => {
        const inputs = HOUSE[0];
        const config = readConfig(inputs, catalogue);
        config.buttons[1].mode = "on";
        config.settings.night_brightness = 12;
        expect(changedKeys(inputs, writeConfig(config, inputs, catalogue))).toEqual(["b2_mode", "night_brightness"]);
    });

    it('reads and writes "Keep its own load on" as a setting, though the Device section declares it', () => {
        const inputs = {c4_device: DEVICE};
        const config = readConfig(inputs, catalogue);
        expect([catalogue.inputs.get("keep_load_on")?.section, config.settings.keep_load_on]).toEqual(["device_section", false]);
        config.settings.keep_load_on = true;
        expect(writeConfig(config, inputs, catalogue)).toEqual({c4_device: DEVICE, keep_load_on: true});
    });

    it("says what a button's hold works: its lights, else a fan among its Targets, else nothing; a Room button the room's", () => {
        const config = readConfig(
            {
                c4_device: DEVICE,
                b1_targets: ["fan.ceiling"],
                b2_targets: ["fan.ceiling", "light.hall"],
                b3_targets: ["switch.heater"],
                b4_mode: "room_off",
                b5_targets: ["light.porch"],
            },
            catalogue,
        );
        expect([1, 2, 3, 4, 5, 6].map((n) => holdWorks(config, n))).toEqual(["fan", "lights", "nothing", "lights", "lights", "nothing"]);
    });

    it("reads and writes a button's Room Night Mode tap count, No by default", () => {
        const inputs = {c4_device: DEVICE};
        const config = readConfig(inputs, catalogue);
        expect(config.buttons.map((b) => b.roomNight)).toEqual(["none", "none", "none", "none", "none", "none"]);
        config.buttons[2].roomNight = "triple";
        expect(writeConfig(config, inputs, catalogue)).toEqual({c4_device: DEVICE, b3_room_night: "triple"});
    });

    it("writes a value set back to its default only if the automation already had that input", () => {
        const absent = {c4_device: DEVICE};
        const a = readConfig(absent, catalogue);
        a.buttons[0].mode = "on";
        a.buttons[0].mode = "toggle";
        expect(writeConfig(a, absent, catalogue)).toEqual(absent);

        const present = {c4_device: DEVICE, b1_mode: "off"};
        const p = readConfig(present, catalogue);
        p.buttons[0].mode = "toggle";
        expect(writeConfig(p, present, catalogue)).toEqual({c4_device: DEVICE, b1_mode: "toggle"});
    });

    it("reads and writes a button's Hold style, and the Smooth hold's settings, as their own inputs", () => {
        const inputs = HOUSE[0];
        const config = readConfig(inputs, catalogue);
        expect(config.buttons.map((b) => b.holdStyle)).toEqual(Array(6).fill("stepped"));
        expect(config.settings).toMatchObject({hold_rate: 25, z2m_base_topic: "zigbee2mqtt"});
        config.buttons[3].holdStyle = "smooth";
        config.settings.z2m_base_topic = "zigbee2mqtt_upstairs";
        const written = writeConfig(config, inputs, catalogue);
        expect(changedKeys(inputs, written)).toEqual(["b4_hold_style", "z2m_base_topic"]);
        expect(written).toMatchObject({b4_hold_style: "smooth", z2m_base_topic: "zigbee2mqtt_upstairs"});
        expect(readConfig(written, catalogue).buttons[3].holdStyle).toBe("smooth");
    });

    it("keeps an input the blueprint no longer declares", () => {
        const inputs = {c4_device: DEVICE, retired_option: 3};
        const config = readConfig(inputs, catalogue);
        config.buttons[0].hold = false;
        expect(writeConfig(config, inputs, catalogue)).toEqual({c4_device: DEVICE, retired_option: 3, b1_hold: false});
    });

    it("keeps any action it has no form for as YAML, templates and all", () => {
        const custom = HOUSE.find((i) => Array.isArray(i.b1_action) && (i.b1_action as unknown[]).length > 0) as Inputs;
        const tap = readConfig(custom, catalogue).buttons[0].tap;
        expect(tap).toEqual({kind: "yaml", value: custom.b1_action});
    });
});

describe("a Scene button in the editor (ADR 0003)", () => {
    const den = "light.den";
    const hall = "light.hall";

    it("reads a Tap action that is one scene.apply as the Scene's lights", () => {
        const inputs = {
            c4_device: DEVICE,
            b3_mode: "scene",
            b3_targets: [den, hall],
            b3_action: [{action: "scene.apply", data: {entities: {[den]: {state: "on", brightness: 128}, [hall]: "off"}}}],
        };
        const b = readConfig(inputs, catalogue).buttons[2];
        expect(b.tap).toEqual({
            kind: "scene",
            lights: [
                {entity: den, state: "on", brightness: 128},
                {entity: hall, state: "off"},
            ],
        });
        expect(sceneProblems(b)).toEqual([]);
        expect(writeConfig(readConfig(inputs, catalogue), inputs, catalogue)).toEqual(inputs);
    });

    it("keeps a scene.apply it would write differently as YAML, so nothing changes unseen", () => {
        for (const action of [
            [{service: "scene.apply", data: {entities: {[den]: "off"}}}],
            [{action: "scene.apply", data: {entities: {[den]: "off"}, transition: 2}}],
            [{action: "scene.apply", data: {entities: {[den]: {state: "on", color_temp_kelvin: 2700}}}}],
        ]) {
            expect(readConfig({c4_device: DEVICE, b1_action: action}, catalogue).buttons[0].tap.kind).toBe("yaml");
        }
    });

    it("sets the Scene, its Targets and the Scene mode together, levels in percent", () => {
        const inputs = {c4_device: DEVICE};
        const lights: SceneLight[] = [
            {entity: den, state: "on", brightness_pct: 40},
            {entity: hall, state: "off"},
        ];
        const written = writeConfig(setScene(readConfig(inputs, catalogue), 3, lights), inputs, catalogue);
        expect(written).toEqual({
            c4_device: DEVICE,
            b3_targets: [den, hall],
            b3_mode: "scene",
            b3_action: [{action: "scene.apply", data: {entities: {[den]: {state: "on", brightness_pct: 40}, [hall]: "off"}}}],
        });
    });

    it("names what makes the blueprint show the Fault colour, and an LED watch that hides the Scene", () => {
        const config = readConfig({c4_device: DEVICE, b1_mode: "scene", b1_targets: [den]}, catalogue);
        expect(sceneProblems(config.buttons[0])).toEqual(["The Tap action is not one scene.apply."]);
        const s = setScene(config, 1, [{entity: den, state: "on", brightness_pct: 50}]);
        s.buttons[0].targets = [den, hall];
        s.buttons[0].watch = [hall];
        expect(sceneProblems(s.buttons[0])).toEqual([
            "The Scene and Targets name different lights.",
            "LED watches is set, so the LED follows those entities, not the Scene.",
        ]);
    });
});
