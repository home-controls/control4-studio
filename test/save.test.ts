// What a save writes (src/server/save.ts) and the simple action forms (src/model/simple-actions.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {readConfig, setScene} from "../src/model/device-config";
import {readSimple, type SimpleAction, writeSimple} from "../src/model/simple-actions";
import {configHash, planSave, type StoredConfig, sameInputs, slug} from "../src/server/save";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
const device = {id: "a".repeat(32), name: "Hall Keypad"};

describe("saving a device's set-up", () => {
    const stored: StoredConfig = {
        id: "c4_device_hall",
        alias: "Hall",
        description: "Mine",
        mode: "parallel",
        use_blueprint: {path: "control4/c4_device.yaml", input: {c4_device: device.id, b1_targets: ["light.hall"]}},
    };

    it("changes only an existing automation's inputs, and only the edited ones", () => {
        const edited = readConfig(stored.use_blueprint?.input ?? {}, catalogue);
        edited.buttons[0].mode = "on";
        const plan = planSave({device, existing: {id: "c4_device_hall", config: stored}, edited, catalogue, blueprintPath: undefined, takenIds: new Set()});
        expect(plan).toEqual({
            id: "c4_device_hall",
            created: false,
            config: {...stored, use_blueprint: {path: "control4/c4_device.yaml", input: {c4_device: device.id, b1_targets: ["light.hall"], b1_mode: "on"}}},
        });
    });

    it("makes a new automation for a device without one, named for it, with an id no automation has", () => {
        const edited = setScene(readConfig({c4_device: device.id}, catalogue), 1, [{entity: "light.hall", state: "on", brightness_pct: 30}]);
        const plan = planSave({
            device,
            existing: undefined,
            edited,
            catalogue,
            blueprintPath: "home-controls/c4_device.yaml",
            takenIds: new Set(["c4_device_hall_keypad"]),
        });
        expect(plan.id).toBe("c4_device_hall_keypad_2");
        expect(plan.created).toBe(true);
        expect(plan.config).toMatchObject({alias: "Hall Keypad", use_blueprint: {path: "home-controls/c4_device.yaml"}});
        expect(plan.config.use_blueprint?.input).toEqual({
            c4_device: device.id,
            b1_targets: ["light.hall"],
            b1_mode: "scene",
            b1_action: [{action: "scene.apply", data: {entities: {"light.hall": {state: "on", brightness_pct: 30}}}}],
        });
    });

    it("refuses to make a new automation before the blueprint is in Home Assistant", () => {
        expect(() =>
            planSave({device, existing: undefined, edited: readConfig({}, catalogue), catalogue, blueprintPath: undefined, takenIds: new Set()}),
        ).toThrow(/blueprint is not in Home Assistant/);
    });

    it("always names its own device, whatever the edited set-up says", () => {
        const edited = readConfig({c4_device: "b".repeat(32)}, catalogue);
        const plan = planSave({device, existing: undefined, edited, catalogue, blueprintPath: "c4_device.yaml", takenIds: new Set()});
        expect(plan.config.use_blueprint?.input?.c4_device).toBe(device.id);
    });

    it("hashes a stored config, so a changed automation is noticed", () => {
        expect(configHash(undefined)).toBe("none");
        expect(configHash(stored)).toBe(configHash(structuredClone(stored)));
        expect(configHash(stored)).not.toBe(configHash({...stored, alias: "Hall 2"}));
    });

    it("takes inputs read back in another key order as the same", () => {
        const a: StoredConfig = {use_blueprint: {input: {c4_device: "x", b1_mode: "on", b1_hold: false}}};
        const b: StoredConfig = {use_blueprint: {input: {b1_hold: false, c4_device: "x", b1_mode: "on"}}};
        expect(sameInputs(a, b)).toBe(true);
        expect(sameInputs(a, {use_blueprint: {input: {c4_device: "x"}}})).toBe(false);
    });

    it("makes ids from names", () => {
        expect([slug("Hall Keypad"), slug("Guest's Bath — Fan"), slug("Café 2"), slug("!!")]).toEqual(["hall_keypad", "guest_s_bath_fan", "cafe_2", "device"]);
    });
});

describe("the simple action forms", () => {
    it("recognises one-step actions as people and Home Assistant write them", () => {
        expect(readSimple([{action: "light.turn_on", target: {entity_id: "light.a"}}])).toEqual({kind: "turn_on", entities: ["light.a"]});
        expect(readSimple([{service: "homeassistant.toggle", target: {entity_id: ["fan.b", "light.c"]}}])).toEqual({
            kind: "toggle",
            entities: ["fan.b", "light.c"],
        });
        expect(readSimple([{action: "script.turn_on", target: {entity_id: "script.night"}}])).toEqual({kind: "script", entities: ["script.night"]});
        expect(readSimple([{action: "script.night"}])).toEqual({kind: "script", entities: ["script.night"]});
        expect(readSimple([{action: "scene.turn_on", target: {entity_id: "scene.movie"}}])).toEqual({kind: "scene", entities: ["scene.movie"]});
    });

    it("recognises lights at a level, a fan's speed, an event and a script's variables", () => {
        expect(readSimple([{action: "light.turn_on", target: {entity_id: ["light.a", "light.b"]}, data: {brightness_pct: 100, transition: 2}}])).toEqual({
            kind: "light_level",
            entities: ["light.a", "light.b"],
            level: 100,
            fade: 2,
        });
        expect(readSimple([{action: "light.turn_on", target: {entity_id: "light.a"}, data: {transition: 1.5}}])).toEqual({
            kind: "light_level",
            entities: ["light.a"],
            fade: 1.5,
        });
        expect(readSimple([{action: "fan.turn_on", target: {entity_id: "fan.a"}, data: {percentage: 50}}])).toEqual({
            kind: "fan_speed",
            entities: ["fan.a"],
            speed: 50,
        });
        // a fan back at the speed a helper remembers, as a house writes it
        expect(
            readSimple([{action: "fan.turn_on", target: {entity_id: "fan.a"}, data: {percentage: "{{ states('input_number.fan_speed') | int(17) }}"}}]),
        ).toEqual({kind: "fan_speed", entities: ["fan.a"], speed: 17, speedFrom: "input_number.fan_speed"});
        expect(readSimple([{event: "bath_fan_manual", event_data: {action: "on"}}])).toEqual({
            kind: "event",
            entities: [],
            event: "bath_fan_manual",
            data: {action: "on"},
        });
        expect(readSimple([{event: "doorbell"}])).toEqual({kind: "event", entities: [], event: "doorbell"});
        expect(readSimple([{action: "script.night", data: {level: 5, quiet: true}}])).toEqual({
            kind: "script",
            entities: ["script.night"],
            data: {level: 5, quiet: true},
        });
        expect(readSimple([{action: "script.turn_on", target: {entity_id: "script.night"}, data: {variables: {room: "hall"}}}])).toEqual({
            kind: "script",
            entities: ["script.night"],
            data: {room: "hall"},
        });
    });

    it("leaves a template, other data, a condition or several steps to YAML", () => {
        for (const v of [
            [{action: "light.turn_on", target: {entity_id: "light.a"}, data: {brightness_pct: "{{ states('input_number.x') }}"}}],
            [{action: "light.turn_on", target: {entity_id: "light.a"}, data: {rgb_color: [255, 0, 0]}}],
            [{action: "light.turn_on", target: {entity_id: "switch.b"}}],
            [{action: "light.turn_on", target: {area_id: "hall"}}],
            [{action: "fan.turn_on", target: {entity_id: "fan.a"}, data: {percentage: "{{ 40 + 10 }}"}}],
            [{action: "fan.turn_on", target: {entity_id: "fan.a"}, data: {preset_mode: "auto"}}],
            [{action: "script.night", data: {keypad: "{{ dev }}"}}],
            [{action: "script.turn_on", target: {entity_id: "script.night"}, data: {wait: true}}],
            [{event: "x", event_data: {who: "{{ trigger.id }}"}}],
            [{event: "x", event_data: {nested: {a: 1}}}],
            [{if: []}],
            [
                {action: "light.turn_on", target: {entity_id: "light.a"}},
                {action: "light.turn_off", target: {entity_id: "light.b"}},
            ],
            [],
        ])
            expect(readSimple(v)).toBeUndefined();
    });

    it("writes each form as one step on its entities", () => {
        expect(writeSimple({kind: "turn_off", entities: ["light.a", "switch.b"]})).toEqual([
            {action: "homeassistant.turn_off", target: {entity_id: ["light.a", "switch.b"]}},
        ]);
        expect(writeSimple({kind: "script", entities: ["script.night"]})).toEqual([{action: "script.turn_on", target: {entity_id: ["script.night"]}}]);
        expect(writeSimple({kind: "toggle", entities: []})).toEqual([]);
        expect(readSimple(writeSimple({kind: "scene", entities: ["scene.movie"]}))).toEqual({kind: "scene", entities: ["scene.movie"]});
    });

    it("writes the new forms so they read back as themselves", () => {
        const forms: SimpleAction[] = [
            {kind: "light_level", entities: ["light.a"], level: 30, fade: 2},
            {kind: "light_level", entities: ["light.a"], level: 100},
            {kind: "fan_speed", entities: ["fan.a"], speed: 50},
            {kind: "fan_speed", entities: ["fan.a"], speed: 17, speedFrom: "input_number.fan_speed"},
            {kind: "event", entities: [], event: "bath_fan_manual", data: {action: "on"}},
            {kind: "event", entities: [], event: "doorbell"},
            {kind: "script", entities: ["script.night"], data: {room: "hall"}},
        ];
        for (const a of forms) expect(readSimple(writeSimple(a))).toEqual(a);
        expect(writeSimple({kind: "fan_speed", entities: ["fan.a"], speed: 17, speedFrom: "input_number.fan_speed"})).toEqual([
            {action: "fan.turn_on", target: {entity_id: ["fan.a"]}, data: {percentage: "{{ states('input_number.fan_speed') | int(17) }}"}},
        ]);
        expect(writeSimple({kind: "event", entities: []})).toEqual([]);
        expect(writeSimple({kind: "light_level", entities: [], level: 50})).toEqual([]);
    });
});
