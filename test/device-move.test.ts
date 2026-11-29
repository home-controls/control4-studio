// Moving a device's set-up from other automations into its c4_device automation (src/model/device-move.ts): what
// comes over, what saving turns off, what doesn't move; then the same on the demo house, and the save that turns the
// replaced automations off (src/server/store.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {type Inputs, readConfig} from "../src/model/device-config";
import {applyMove, type MoveInput, planDeviceMove} from "../src/model/device-move";
import {type DeviceRefs, type OtherAutomation, usesOf} from "../src/model/other-automations";
import {demoSnapshot} from "../src/server/demo";
import {deviceDetail, listDevices} from "../src/server/inventory";
import {configHash} from "../src/server/save";
import {demoStore, saveDevice} from "../src/server/store";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));

const ID = "a".repeat(32);
const IEEE = "0x000fff0000001234";
const REFS: DeviceRefs = {id: ID, ieee: IEEE, eventsEntity: "event.hall_control4_events", entities: ["event.hall_control4_events"], buttons: 5};

const automation = (alias: string, config: Record<string, unknown>, enabled = true): OtherAutomation => ({
    id: alias.toLowerCase().replace(/\W+/g, "_"),
    entityId: `automation.${alias.toLowerCase().replace(/\W+/g, "_")}`,
    alias,
    enabled,
    config: {alias, ...config},
});

/** A written-out hold on control4-z2m's shared topic, as a house writes one. */
const hold = (alias: string, buttons: string[], actions: unknown[]) =>
    automation(alias, {
        triggers: [{trigger: "mqtt", topic: "control4/event"}],
        conditions: [
            {
                condition: "template",
                value_template: `{{ trigger.payload_json.ieee == '${IEEE}' and trigger.payload_json.command in ['remote_button_long_press', 'remote_button_long_release'] and trigger.payload_json.button in ${JSON.stringify(buttons)} }}`,
            },
        ],
        actions,
    });

/** A keypad: lights on Buttons 1, 2 and 4, none on 3, Room master on 5. */
const keypad = () =>
    readConfig(
        {
            c4_device: ID,
            b1_targets: ["light.cans"],
            b1_hold: false,
            b2_targets: ["light.accent_1", "light.accent_2"],
            b2_hold: false,
            b3_hold: false,
            b4_targets: ["light.stairs"],
            b4_hold: false,
            b5_mode: "room_master",
            b5_hold: false,
        },
        catalogue,
    );

const plan = (others: OtherAutomation[], o: Partial<MoveInput> = {}) =>
    planDeviceMove({
        uses: usesOf(REFS, others),
        others,
        config: keypad(),
        labels: ["Button 1", "Button 2", "Button 3", "Button 4", "Button 5"],
        ownLoads: [],
        paddle: [],
        keptOn: new Set(),
        has: (k) => catalogue.inputs.has(k) || k === "keep_load_on",
        ...o,
    });

describe("a written-out hold", () => {
    const smooth = hold(
        "Hall hold to dim",
        ["button_1", "button_2", "button_4", "button_5"],
        [{action: "mqtt.publish", data: {topic: "zigbee2mqtt/1/set", payload: '{"brightness_move": 70}'}}],
    );

    it("becomes c4_device's Smooth hold on those buttons, and is turned off when saved", () => {
        const m = plan([smooth]);
        expect(m?.buttons).toEqual([1, 2, 4, 5].map((n) => ({n, holdStyle: "smooth"})));
        expect(m?.moved).toEqual([{automation: "Hall hold to dim", what: "Hold to dim on Buttons 1, 2, 4 and 5, Smooth"}]);
        expect(m?.replaces.map((a) => a.entityId)).toEqual(["automation.hall_hold_to_dim"]);
        expect(m?.left).toEqual([]);
    });

    it("moves nothing from a turned-off automation, and only turns one off when its hold is set up here already", () => {
        const off = {...smooth, enabled: false};
        expect(plan([off])).toBeNull();
        const config = keypad();
        for (const n of [1, 2, 4, 5]) Object.assign(config.buttons[n - 1], {hold: true, holdStyle: "smooth"});
        const m = plan([smooth], {config});
        expect(m?.buttons).toEqual([]);
        expect(m?.replaces.map((a) => a.alias)).toEqual(["Hall hold to dim"]);
        expect(m?.moved[0].what).toBe("Hold to dim on Buttons 1, 2, 4 and 5 is set up here already");
    });

    it("is a Stepped hold when it ramps the lights itself, not with level moves", () => {
        const stepped = hold("Hall hold", ["button_1"], [{action: "light.turn_on", target: {entity_id: "light.cans"}, data: {brightness_step_pct: 10}}]);
        expect(plan([stepped])?.buttons).toEqual([{n: 1}]);
    });

    it("stays on, and says so, when a button it holds has no lights here to dim", () => {
        const m = plan([hold("Hall hold", ["button_1", "button_3"], [{action: "mqtt.publish", data: {payload: '{"brightness_move": 70}'}}])]);
        expect(m?.buttons).toEqual([{n: 1, holdStyle: "smooth"}]);
        expect(m?.replaces).toEqual([]);
        expect(m?.left[0].what).toMatch(/^holds Button 3, which have no lights here to dim/);
    });

    describe("that steps a fan's speed", () => {
        const fanHold = hold(
            "Fan hold",
            ["button_1", "button_2"],
            [
                {action: "fan.increase_speed", target: {entity_id: "fan.ceiling"}},
                {delay: {milliseconds: "{{ (state_attr('fan.ceiling', 'percentage_step') | float) * 48 }}"}},
            ],
        );
        const fanButtons = (targets: string[][]) => {
            const config = keypad();
            for (const [i, t] of targets.entries()) config.buttons[i].targets = t;
            return config;
        };

        it("becomes c4_device's fan hold on the buttons whose Targets are that fan, and is turned off when saved", () => {
            const m = plan([fanHold], {config: fanButtons([["fan.ceiling"], ["fan.ceiling"]])});
            expect(m?.buttons).toEqual([{n: 1}, {n: 2}]);
            expect(m?.moved).toEqual([{automation: "Fan hold", what: "Hold steps the fan's speed on Buttons 1 and 2"}]);
            expect(m?.replaces.map((a) => a.alias)).toEqual(["Fan hold"]);
        });

        it("stays on, and says so, while a button it holds has another fan, or a light, among its Targets", () => {
            const m = plan([fanHold], {config: fanButtons([["fan.ceiling"], ["fan.ceiling", "light.cans"]])});
            expect(m?.buttons).toEqual([{n: 1}]);
            expect(m?.replaces).toEqual([]);
            expect(m?.left).toEqual([
                {automation: "Fan hold", what: "steps a fan's speed while Button 2 is held: make that fan its Targets, with no light, first"},
            ]);
            expect(plan([fanHold], {config: fanButtons([["fan.desk"], ["fan.desk"]])})?.buttons).toEqual([]);
        });

        it("isn't moved by a blueprint with no fan hold", () => {
            const m = plan([fanHold], {config: fanButtons([["fan.ceiling"], ["fan.ceiling"]]), has: (k) => k !== "fan_hold_tick" && catalogue.inputs.has(k)});
            expect(m?.left).toEqual([{automation: "Fan hold", what: "steps a fan's speed while held, which c4_device's hold can't do yet"}]);
        });
    });
});

describe("an automation that keeps a load on for its smart bulbs", () => {
    const keepOn = automation("Loads stay on", {
        triggers: [{trigger: "state", entity_id: ["light.hall", "light.porch", "light.stairs_load"], to: "off", for: {seconds: 5}}],
        actions: [{action: "light.turn_on", target: {entity_id: "{{ loads }}"}, data: {brightness_pct: 100}}],
    });
    const dimmer = {ownLoads: ["light.hall"], paddle: [false, false]};

    it("becomes Keep its own load on, and stays on until every load it keeps on has moved", () => {
        const m = plan([keepOn], dimmer);
        expect(m?.settings).toEqual({keep_load_on: true});
        expect(m?.moved[0].what).toBe("Keep its own load on (it also keeps 2 other loads on, so it stays on until those devices have moved too)");
        expect(m?.replaces).toEqual([]);
        // the last device to move turns it off
        expect(plan([keepOn], {...dimmer, keptOn: new Set(["light.porch", "light.stairs_load"])})?.replaces.map((a) => a.alias)).toEqual(["Loads stay on"]);
    });

    it("doesn't move while the paddle drives the load, or before the blueprint has the setting", () => {
        expect(plan([keepOn], {...dimmer, paddle: [true, true]})?.left[0].what).toMatch(/the paddle drives it/);
        expect(plan([keepOn], {...dimmer, has: (k) => k !== "keep_load_on"})?.left[0].what).toMatch(/needs a newer c4_device blueprint/);
    });
});

describe("what doesn't move", () => {
    it("lists an LED look, an LED alert and a written-out tap with what to do instead", () => {
        const named = {conditions: [{condition: "template", value_template: IEEE}]};
        const m = plan([
            automation("LED look", {...named, actions: [{action: "mqtt.publish", data: {payload: '{"led_status": {}}'}}]}),
            automation("Door alert", {...named, actions: [{action: "mqtt.publish", data: {topic: "control4/request/led_effect"}}]}),
            automation("Double tap", {
                triggers: [{trigger: "mqtt", topic: "control4/event"}],
                conditions: [{condition: "template", value_template: `{{ evt.ieee == '${IEEE}' and evt.command == 'remote_button_double_press' }}`}],
            }),
        ]);
        expect(m?.buttons).toEqual([]);
        // by name, as the list under the drawing has them
        expect(m?.left.map((l) => `${l.automation}: ${l.what}`)).toEqual([
            "Door alert: flashes its LEDs for an alert: make it an LED alert here, then take its LED steps out",
            "Double tap: runs on double: set that up on the button here, then turn it off",
            "LED look: sets its LED colours: set each button's LED watches and colours here, then turn it off",
        ]);
    });

    it("is nothing for a device no other automation sets up", () => {
        expect(plan([])).toBeNull();
        expect(plan([automation("Lamp", {actions: [{action: "light.turn_on", target: {entity_id: "light.lamp"}}]})])).toBeNull();
    });
});

describe("applying a move", () => {
    it("turns each moved button's hold on in its style, and sets the moved settings", () => {
        const next = applyMove(keypad(), {buttons: [{n: 1, holdStyle: "smooth"}, {n: 4}], settings: {keep_load_on: true}, moved: [], replaces: [], left: []});
        expect(next.buttons.map((b) => [b.hold, b.holdStyle])).toEqual([
            [true, "smooth"],
            [false, "stepped"],
            [false, "stepped"],
            [true, "stepped"],
            [false, "stepped"],
            [true, "stepped"],
        ]);
        expect(next.settings.keep_load_on).toBe(true);
    });
});

describe("the demo house's moves", () => {
    const snap = () => demoSnapshot(fixtures);
    const detail = (s: ReturnType<typeof snap>, name: string) => {
        const d = s.devices.find((x) => x.name === name);
        return d && deviceDetail(s, d.id, catalogue);
    };

    it("moves Keypad 1's written-out hold to the Smooth hold, and leaves Dimmer 20's fan hold and the APD120's LED look", () => {
        const s = snap();
        expect(detail(s, "Keypad 1")?.move?.buttons).toEqual([1, 2, 4, 5].map((n) => ({n, holdStyle: "smooth"})));
        expect(detail(s, "Keypad 1")?.move?.replaces.map((a) => a.alias)).toEqual(["Keypad 1 hold to dim"]);
        expect(detail(s, "Dimmer 20")?.move?.buttons).toEqual([]);
        expect(detail(s, "Dimmer 20")?.move?.left.map((l) => l.automation)).toEqual(["Dimmer 20 hold for fan speed"]);
        expect(detail(s, "Dimmer 14")?.move?.left.map((l) => l.automation)).toEqual(["Dimmer 14 LED look"]);
        expect(detail(s, "Dimmer 2")?.move).toBeNull();
    });

    it("saves the move and turns off only the automation it replaces", async () => {
        const store = demoStore(snap);
        const s = await store.snapshot();
        const device = listDevices(s).find((d) => d.name === "Keypad 1");
        const d = device && deviceDetail(s, device.id, catalogue);
        if (!device?.automation || !d?.move) throw new Error("no Keypad 1 move");
        const stored = await store.storedConfig(device.automation.id);
        const baseHash = configHash(stored);
        const config = applyMove(d.config, d.move);
        // anything else is refused
        expect(await saveDevice(store, catalogue, device.id, {config, baseHash, turnOff: ["automation.downstairs_activity"]})).toMatchObject({
            ok: false,
            status: 400,
        });
        const r = await saveDevice(store, catalogue, device.id, {config, baseHash, turnOff: ["automation.keypad_1_hold_to_dim"]});
        expect(r).toMatchObject({ok: true, turnedOff: ["automation.keypad_1_hold_to_dim"], stillOn: []});
        const after = await store.snapshot();
        expect(after.others.find((a) => a.entityId === "automation.keypad_1_hold_to_dim")?.enabled).toBe(false);
        expect(after.others.find((a) => a.entityId === "automation.downstairs_activity")?.enabled).toBe(true);
        const inputs = (await store.storedConfig(device.automation.id))?.use_blueprint?.input ?? {};
        expect([inputs.b1_hold, inputs.b1_hold_style, inputs.b3_hold, inputs.b5_hold_style]).toEqual([true, "smooth", true, "smooth"]);
    });
});
