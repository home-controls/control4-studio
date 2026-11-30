// Moving a device's set-up from other automations into its c4_device automation (src/model/device-move.ts): what
// comes over, what saving turns off, what doesn't move; then the same on the demo house, and the save that turns the
// replaced automations off (src/server/store.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {type Inputs, readConfig} from "../src/model/device-config";
import {applyMove, type DeviceMove, type MoveInput, planDeviceMove, stillMoving} from "../src/model/device-move";
import {type DeviceRefs, type OtherAutomation, usesOf} from "../src/model/other-automations";
import {demoSnapshot} from "../src/server/demo";
import {deviceDetail, devicePreviews, listDevices, ownLoads} from "../src/server/inventory";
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
        entities: [],
        alsoHeard: () => [],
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

    it("stays on, and says so, when it dims a light that isn't one of its buttons' Targets", () => {
        const lamp = hold(
            "Hall hold",
            ["button_1"],
            [{action: "light.turn_on", target: {entity_id: ["light.cans", "light.lamp"]}, data: {brightness_step_pct: 10}}],
        );
        const m = plan([lamp]);
        expect([m?.buttons, m?.replaces]).toEqual([[], []]);
        expect(m?.left.map((l) => l.what)).toEqual(["dims light.lamp on a hold, which is none of its buttons' Targets here: make it one first"]);
    });

    it("stays on, and says so, when a button it holds has no lights here to dim", () => {
        const m = plan([hold("Hall hold", ["button_1", "button_3"], [{action: "mqtt.publish", data: {payload: '{"brightness_move": 70}'}}])]);
        expect(m?.buttons).toEqual([{n: 1, holdStyle: "smooth"}]);
        expect(m?.replaces).toEqual([]);
        expect(m?.left[0].what).toMatch(/^holds Button 3, which have no lights here to dim/);
    });

    it("stays on, and says so, when it does anything besides dim: what the rest does would be lost", () => {
        const dims = {action: "mqtt.publish", data: {topic: "zigbee2mqtt/1/set", payload: '{"brightness_move": 70}'}};
        const byButton = (second: unknown) => [
            {
                choose: [
                    {conditions: "{{ trigger.payload_json.button == 'button_1' }}", sequence: [dims]},
                    {conditions: "{{ trigger.payload_json.button == 'button_2' }}", sequence: [second]},
                ],
            },
        ];
        const others = [
            {action: "script.turn_on", target: {entity_id: "script.goodnight"}},
            {service: "script.goodnight"},
            {event: "goodnight"},
            {scene: "scene.goodnight"},
            {device_id: "b".repeat(32), domain: "light", type: "turn_off", entity_id: "light.cans"},
            {action: "light.turn_off", target: {entity_id: "light.cans"}},
            {action: "fan.increase_speed", target: {entity_id: "fan.ceiling"}},
        ];
        for (const second of others) {
            const m = plan([hold("Hall mixed hold", ["button_1", "button_2"], byButton(second))]);
            expect([m?.buttons, m?.replaces], JSON.stringify(second)).toEqual([[], []]);
            expect(m?.left.map((l) => l.what)).toEqual(["runs on hold, and does more than dim: set that up on its buttons here, then turn it off"]);
        }
        // two ways to dim, and a step that does nothing itself, are still a hold that only dims
        const step = {action: "light.turn_on", target: {entity_id: "light.cans"}, data: {brightness_step_pct: 10}};
        expect(plan([hold("Hall hold", ["button_1", "button_2"], [...byButton(step), {delay: 1}])])?.replaces.map((a) => a.alias)).toEqual(["Hall hold"]);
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

        it("stays on, and says so, when it does anything besides step the fan's speed", () => {
            const mixed = hold(
                "Fan hold",
                ["button_1"],
                [
                    {action: "fan.increase_speed", target: {entity_id: "fan.ceiling"}},
                    {action: "script.turn_on", target: {entity_id: "script.goodnight"}},
                ],
            );
            const m = plan([mixed], {config: fanButtons([["fan.ceiling"]])});
            expect([m?.buttons, m?.replaces]).toEqual([[], []]);
            expect(m?.left.map((l) => l.what)).toEqual([
                "runs on hold, and does more than step a fan's speed: set that up on its buttons here, then turn it off",
            ]);
        });

        it("isn't moved by a blueprint with no fan hold", () => {
            const m = plan([fanHold], {config: fanButtons([["fan.ceiling"], ["fan.ceiling"]]), has: (k) => k !== "fan_hold_tick" && catalogue.inputs.has(k)});
            expect(m?.left).toEqual([{automation: "Fan hold", what: "steps a fan's speed while held, which c4_device's hold can't do yet"}]);
        });
    });
});

describe("an automation that keeps a load on for its smart bulbs", () => {
    // as a house writes it: the loads listed in a variables step, the ones that are off turned back on
    const keepOn = automation("Loads stay on", {
        triggers: [{trigger: "state", entity_id: ["light.hall", "light.porch", "light.stairs_load"], to: "off", for: {seconds: 5}}],
        actions: [
            {variables: {loads: "{{ ['light.hall', 'light.porch', 'light.stairs_load'] | select('is_state', 'off') | list }}"}},
            {action: "light.turn_on", target: {entity_id: "{{ loads }}"}, data: {brightness_pct: 100}},
        ],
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

    it("is found however it names the load: by itself, its trigger, a variable, a list it goes through, or nested", () => {
        const off = {triggers: [{trigger: "state", entity_id: "light.hall", to: "off"}]};
        const on = (entity_id: unknown) => ({action: "light.turn_on", target: {entity_id}});
        const ways: Record<string, Record<string, unknown>> = {
            "the load": {...off, actions: [on("light.hall")]},
            "a list": {...off, actions: [on(["light.hall"])]},
            "the old words": {
                trigger: [{platform: "state", entity_id: ["light.hall"], to: "off"}],
                action: [{service: "light.turn_on", entity_id: "light.hall"}],
            },
            "its trigger": {...off, actions: [{delay: 5}, on("{{ trigger.entity_id }}")]},
            "its trigger's state": {...off, actions: [{action: "homeassistant.turn_on", data: {entity_id: "{{ trigger.to_state.entity_id }}"}}]},
            "a variable of its own": {...off, variables: {loads: ["light.hall"]}, actions: [on("{{ loads }}")]},
            "a variable of its trigger": {...off, actions: [{variables: {load: "{{ trigger.entity_id }}"}}, on("{{ load }}")]},
            "each of a list": {...off, actions: [{repeat: {for_each: ["light.hall"], sequence: [on("{{ repeat.item }}")]}}]},
            nested: {...off, actions: [{if: "{{ trigger.to_state.context.parent_id is none }}", then: [{parallel: [{sequence: [on("light.hall")]}]}]}]},
        };
        for (const [way, config] of Object.entries(ways)) {
            const m = plan([automation("Loads stay on", config)], dimmer);
            expect([m?.settings, m?.replaces.map((a) => a.alias), m?.left], way).toEqual([{keep_load_on: true}, ["Loads stay on"], []]);
        }
    });

    it("stays on, and says so, when it does more than that, or it can't be read", () => {
        const off = {triggers: [{trigger: "state", entity_id: "light.hall", to: "off"}]};
        const on = (entity_id: unknown) => ({action: "light.turn_on", target: {entity_id}});
        const more: Record<string, Record<string, unknown>> = {
            "another light": {...off, actions: [on(["light.hall", "light.hall_nightlight"])]},
            "another step": {...off, actions: [on("light.hall"), {action: "notify.notify", data: {message: "The hall went off"}}]},
            "another light, made up": {...off, actions: [on("light.hall"), on("{{ trigger.entity_id ~ '_nightlight' }}")]},
            "another trigger": {triggers: [...off.triggers, {trigger: "state", entity_id: "binary_sensor.motion", to: "on"}], actions: [on("light.hall")]},
            "only sometimes": {...off, conditions: [{condition: "state", entity_id: "input_boolean.guests", state: "off"}], actions: [on("light.hall")]},
            "sometimes, in a template": {...off, conditions: "{{ states.input_boolean.guests.state == 'off' }}", actions: [on("{{ trigger.entity_id }}")]},
        };
        for (const [what, config] of Object.entries(more)) {
            const m = plan([automation("Hall stays on", config)], dimmer);
            expect([m?.settings, m?.replaces], what).toEqual([{}, []]);
            expect(
                m?.left.map((l) => l.what),
                what,
            ).toEqual(["turns this device's load back on, and does more: turn Keep its own load on on here, then take that step out of it"]);
        }
        const unclear: Record<string, Record<string, unknown>> = {
            "a light for each load": {
                ...off,
                variables: {nightlights: {"light.hall": "light.hall_nightlight"}},
                actions: [on("{{ nightlights[trigger.entity_id] }}")],
            },
            "a name made up": {...off, actions: [on("{{ trigger.entity_id ~ '_nightlight' }}")]},
            "a test of the load": {
                ...off,
                variables: {lamp: "{{ 'light.hall_nightlight' if is_state('light.hall', 'off') else '' }}"},
                actions: [on("{{ lamp }}")],
            },
            "the load and its room": {...off, actions: [{action: "light.turn_on", target: {entity_id: "light.hall", area_id: "hall"}}]},
            "a room": {...off, actions: [{action: "light.turn_on", target: {area_id: "hall"}}]},
            "a variable set nowhere": {...off, actions: [on("{{ lamp }}")]},
            "a device": {...off, actions: [{device_id: ID, domain: "light", type: "turn_on", entity_id: "f".repeat(32)}]},
        };
        for (const [what, config] of Object.entries(unclear)) {
            const m = plan([automation("Hall something on", config)], dimmer);
            expect([m?.settings, m?.replaces], what).toEqual([{}, []]);
            expect(
                m?.left.map((l) => l.what),
                what,
            ).toEqual([
                "turns something on when this device's load goes off, which can't be read here: if it is that load, turn Keep its own load on on here, then turn it off",
            ]);
            // once the load is kept on here, there is nothing to say about it
            const config2 = keypad();
            config2.settings.keep_load_on = true;
            expect(plan([automation("Hall something on", config)], {...dimmer, config: config2}), what).toBeNull();
        }
    });

    it("doesn't move while the paddle drives the load, or before the blueprint has the setting", () => {
        expect(plan([keepOn], {...dimmer, paddle: [true, true]})?.left[0].what).toMatch(/the paddle drives it/);
        expect(plan([keepOn], {...dimmer, has: (k) => k !== "keep_load_on"})?.left[0].what).toMatch(/needs a newer c4_device blueprint/);
    });
});

describe("what isn't taken for something c4_device does", () => {
    const dimmer = {ownLoads: ["light.hall"], paddle: [false, false]};
    const watchesHallOff = {triggers: [{trigger: "state", entity_id: "light.hall", to: "off"}]};

    it("leaves an automation that turns something else on when the load goes off", () => {
        const nightlight = automation("Nightlight when the hall goes off", {
            ...watchesHallOff,
            actions: [{action: "light.turn_on", target: {entity_id: "light.hall_nightlight"}}],
        });
        expect(plan([nightlight], dimmer)).toBeNull();
        // nor one that picks the other light with a variable, beside one naming the load
        const byName = automation("Nightlight by name", {
            ...watchesHallOff,
            actions: [{variables: {load: "light.hall", lamp: "light.hall_nightlight"}}, {action: "light.turn_on", target: {entity_id: "{{ lamp }}"}}],
        });
        expect(plan([byName], dimmer)).toBeNull();
        // nor one that watches this load and another, and turns only the other back on
        const other = automation("Porch stays on", {
            triggers: [{trigger: "state", entity_id: ["light.hall", "light.porch"], to: "off"}],
            actions: [{action: "light.turn_on", target: {entity_id: "light.porch"}}],
        });
        expect(plan([other], dimmer)).toBeNull();
        // nor one whose trigger is turned off
        const unused = automation("Hall stays on", {
            triggers: [{...watchesHallOff.triggers[0], enabled: false}],
            actions: [{action: "light.turn_on", target: {entity_id: "light.hall"}}],
        });
        expect(plan([unused], dimmer)).toBeNull();
    });

    it("doesn't read turn_on in an automation's id as turning the load on", () => {
        const reminder = {
            ...automation("Hall reminder", {...watchesHallOff, actions: [{action: "notify.notify", data: {message: "The hall went off"}}]}),
        };
        reminder.config.id = "hall_turn_on_reminder";
        expect(plan([reminder], dimmer)).toBeNull();
    });

    it("leaves a written-out hold that doesn't dim (a script on a hold) on, as one that runs on a hold", () => {
        const goodnight = hold("Hall goodnight hold", ["button_1"], [{action: "script.turn_on", target: {entity_id: "script.goodnight"}}]);
        const m = plan([goodnight]);
        expect(m?.buttons).toEqual([]);
        expect(m?.replaces).toEqual([]);
        expect(m?.left).toEqual([{automation: "Hall goodnight hold", what: "runs on hold: set that up on the button here, then turn it off"}]);
    });

    it("never turns off an automation that also works another Control4 device's buttons", () => {
        const both = hold("Hall and stairs hold", ["button_1"], [{action: "mqtt.publish", data: {payload: '{"brightness_move": 70}'}}]);
        const m = plan([both], {alsoHeard: (e) => (e === both.entityId ? ["Stairs keypad"] : [])});
        expect(m?.buttons).toEqual([]);
        expect(m?.replaces).toEqual([]);
        expect(m?.left).toEqual([{automation: "Hall and stairs hold", what: "also works Stairs keypad: set this up on each of them here, then turn it off"}]);
    });

    it("lists an automation that sets the dimmer's night on-level, for Night dim", () => {
        const level = automation("Night levels", {
            triggers: [{trigger: "state", entity_id: "input_boolean.night_mode"}],
            actions: [{action: "number.set_value", target: {entity_id: "number.hall_default_on_brightness"}, data: {value: 10}}],
        });
        const entities = [...REFS.entities, "number.hall_default_on_brightness"];
        const m = plan([level], {entities, uses: usesOf({...REFS, entities}, [level])});
        expect(m?.left.map((l) => l.what)).toEqual([
            "sets this dimmer's Default On Brightness: set Night dim here (Dim while this is on, its levels), then take that step out of it",
        ]);
    });

    it("says what to do about each thing an automation does here, and to take each out rather than turn it off", () => {
        const night = automation("Night Mode", {
            triggers: [{trigger: "state", entity_id: "input_boolean.night_mode"}],
            actions: [
                {variables: {dimmers: {"number.hall_default_on_brightness": 10}}},
                {
                    repeat: {
                        for_each: "{{ dimmers.keys() | list }}",
                        sequence: [{action: "number.set_value", target: {entity_id: "{{ repeat.item }}"}, data: {value: 10}}],
                    },
                },
                {action: "number.set_value", target: {entity_id: "number.hall_led_brightness"}, data: {value: 5}},
            ],
        });
        const entities = [...REFS.entities, "number.hall_default_on_brightness", "number.hall_led_brightness"];
        const m = plan([night], {entities, uses: usesOf({...REFS, entities}, [night])});
        expect(m?.replaces).toEqual([]);
        expect(m?.left.map((l) => l.what)).toEqual([
            "sets this dimmer's Default On Brightness: set Night dim here (Dim while this is on, its levels), then take that step out of it",
            "sets its LED colours: set each button's LED watches and colours here, then take that out of it",
        ]);
    });

    it("doesn't say an automation sets the night on-level when it only reads it, or sets another dimmer's", () => {
        const entities = [...REFS.entities, "number.hall_default_on_brightness"];
        const reads = automation("Level changed", {
            triggers: [{trigger: "state", entity_id: "number.hall_default_on_brightness"}],
            actions: [{action: "notify.notify", data: {message: "The hall's level changed"}}],
        });
        const copies = automation("Level copied", {
            triggers: [{trigger: "state", entity_id: "number.hall_default_on_brightness"}],
            actions: [{action: "number.set_value", target: {entity_id: "number.hall_default_on_brightness_2"}, data: {value: 10}}],
        });
        // one that sets another dimmer's while this one's is low, and one that passes a change of this one's on
        const set = (entity_id: string) => ({action: "number.set_value", target: {entity_id}, data: {value: 10}});
        const whileLow = automation("Porch level", {
            conditions: [{condition: "numeric_state", entity_id: "number.hall_default_on_brightness", below: 20}],
            actions: [set("number.porch_default_on_brightness")],
        });
        const passesOn = automation("Level passed on", {
            triggers: [{trigger: "state", entity_id: "number.hall_default_on_brightness"}],
            variables: {porch: "number.porch_default_on_brightness"},
            actions: [set("{{ porch }}")],
        });
        for (const a of [reads, copies, whileLow, passesOn]) expect(plan([a], {entities, uses: usesOf({...REFS, entities}, [a])}), a.alias).toBeNull();
    });
});

describe("a move under way, when its device is read again", () => {
    const move = (...aliases: string[]): DeviceMove => ({
        buttons: [{n: 1}],
        settings: {},
        moved: aliases.map((a) => ({automation: a, what: "Hold to dim on Button 1"})),
        replaces: aliases.map((a) => ({id: a, entityId: `automation.${a}`, alias: a})),
        left: [],
    });

    it("stays as it is while the automations it replaces still can be", () => {
        const kept = move("a", "b");
        expect(stillMoving(kept, move("a", "b", "c"))).toEqual(kept);
        // one that turns nothing off has nothing to lose
        expect(stillMoving(move(), null)).toEqual(move());
    });

    it("turns off only those that still can be, and ends when none can: the edits stay, as edits", () => {
        expect(stillMoving(move("a", "b"), move("b"))).toEqual({...move("b")});
        expect(stillMoving(move("a"), move("b"))).toBeNull();
        expect(stillMoving(move("a"), null)).toBeNull();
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
    const demoId = (n: number) => n.toString(16).padStart(32, "0");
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

    it("flags the devices other automations still set up in part, for the device list's filter", () => {
        const s = snap();
        const previews = devicePreviews(s, catalogue);
        const flagged = listDevices(s)
            .filter((d) => previews[d.id].elsewhere)
            .map((d) => d.name)
            .sort();
        // Keypad 1's hold moves; Dimmer 20's fan hold and Dimmer 14's LED look are advice only
        expect(flagged).toEqual(["Dimmer 14", "Dimmer 20", "Keypad 1"]);
    });

    /** A written-out hold on the shared topic for a device of the demo house. */
    const holdOf = (alias: string, ieee: string | null, actions: unknown[], more: unknown[] = []) =>
        automation(alias, {
            triggers: [{trigger: "mqtt", topic: "control4/event"}],
            conditions: [
                {
                    condition: "template",
                    value_template: `{{ trigger.payload_json.ieee == '${ieee}' and trigger.payload_json.command == 'remote_button_long_press' and trigger.payload_json.button == 'button_1' }}`,
                },
                ...more,
            ],
            actions,
        });
    const dims = (topic: string) => ({action: "mqtt.publish", data: {topic, payload: '{"brightness_move": 70}'}});
    const houseWith = (make: (k1: string, d2: string) => OtherAutomation) => {
        const s = snap();
        const ieee = (name: string) => listDevices(s).find((d) => d.name === name)?.ieee ?? "";
        s.others = [make(ieee("Keypad 1"), ieee("Dimmer 2"))];
        return s;
    };

    it("never turns off an automation that also hears another Control4 device's buttons, on either's page", () => {
        const s = houseWith((k1, d2) => {
            const both = holdOf("Two holds", k1, [dims("zigbee2mqtt/group_1/set")]);
            both.config.conditions = [{condition: "template", value_template: JSON.stringify([k1, d2, "button_1_hold"])}];
            return both;
        });
        for (const [name, other] of [
            ["Keypad 1", "Dimmer 2"],
            ["Dimmer 2", "Keypad 1"],
        ]) {
            const m = detail(s, name)?.move;
            expect([m?.buttons, m?.replaces], name).toEqual([[], []]);
            expect(m?.left.map((l) => l.what)).toEqual([`also works ${other}: set this up on each of them here, then turn it off`]);
        }
    });

    it("moves a hold that dims another Control4 device, or lights its LEDs: it hears only its own buttons", () => {
        for (const other of [
            (d2: string) => dims(`zigbee2mqtt/${d2}/set`),
            () => ({action: "light.turn_on", target: {device_id: demoId(2)}, data: {brightness_step: 10}}),
        ]) {
            const s = houseWith((k1, d2) => holdOf("Keypad 1 hold", k1, [other(d2)]));
            expect(detail(s, "Keypad 1")?.move?.replaces.map((a) => a.alias)).toEqual(["Keypad 1 hold"]);
            // and it isn't one of that device's holds
            expect(detail(s, "Dimmer 2")?.others.map((u) => u.hears)).toEqual([null]);
            expect(detail(s, "Dimmer 2")?.move).toBeNull();
            expect(devicePreviews(s, catalogue)[demoId(2)].elsewhere).toBe(false);
        }
        // a topic to send to, kept in a variable, is no different
        const s = houseWith((k1, d2) => {
            const a = holdOf("Keypad 1 hold", k1, [dims("{{ slots[trigger.payload_json.button] }}")]);
            a.config.variables = {slots: {button_1: `zigbee2mqtt/${d2}/set`}};
            return a;
        });
        expect(detail(s, "Keypad 1")?.move?.replaces.map((a) => a.alias)).toEqual(["Keypad 1 hold"]);
    });

    it("lists an automation that sets a dimmer's Default On Brightness", () => {
        const s = houseWith(() =>
            automation("Night levels", {
                triggers: [{trigger: "state", entity_id: "input_boolean.night_mode"}],
                actions: [{action: "number.set_value", target: {entity_id: "number.dimmer_2_default_on_brightness"}, data: {value: 10}}],
            }),
        );
        s.entities.push({entity_id: "number.dimmer_2_default_on_brightness", device_id: demoId(2), unique_id: "x", platform: "mqtt", disabled_by: null});
        expect(detail(s, "Dimmer 2")?.move?.left.map((l) => l.automation)).toEqual(["Night levels"]);
        expect(devicePreviews(s, catalogue)[demoId(2)].elsewhere).toBe(true);
    });

    it("turns an automation that keeps loads on off with the last of them: the others are kept on by their own set-up", () => {
        const s = snap();
        const loads = ["Dimmer 5", "Dimmer 29"].map((name) => {
            const id = listDevices(s).find((d) => d.name === name)?.id ?? "";
            return {id, load: ownLoads(s, id)[0]};
        });
        s.others = [
            automation("Loads stay on", {
                triggers: [{trigger: "state", entity_id: loads.map((l) => l.load), to: "off"}],
                actions: [{action: "light.turn_on", target: {entity_id: "{{ trigger.entity_id }}"}}],
            }),
        ];
        const replaced = () => detail(s, "Dimmer 5")?.move?.replaces.map((a) => a.alias);
        expect(replaced()).toEqual([]);
        const other = s.automations.find((a) => a.inputs.c4_device === loads[1].id);
        if (!other) throw new Error("Dimmer 29 has no automation");
        other.inputs = {...other.inputs, keep_load_on: true};
        expect(replaced()).toEqual(["Loads stay on"]);
    });

    it("saves a move whose old automation was turned off meanwhile, with nothing left to turn off", async () => {
        const store = demoStore(snap);
        const s = await store.snapshot();
        const device = listDevices(s).find((d) => d.name === "Keypad 1");
        const d = device && deviceDetail(s, device.id, catalogue);
        if (!device?.automation || !d?.move) throw new Error("no Keypad 1 move");
        const baseHash = configHash(await store.storedConfig(device.automation.id));
        await store.turnOffAutomation?.("automation.keypad_1_hold_to_dim");
        const config = applyMove(d.config, d.move);
        const r = await saveDevice(store, catalogue, device.id, {config, baseHash, turnOff: ["automation.keypad_1_hold_to_dim"]});
        expect(r).toMatchObject({ok: true});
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
