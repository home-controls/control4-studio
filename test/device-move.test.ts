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

/** How what doesn't move ends: the automation may do other things. */
const THEN = "then take that out of it, or turn it off if that is all it does";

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
        refs: REFS,
        runs: true,
        keepsLoad: true,
        topicLights: () => [],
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
        expect(m?.moved[0].what).toBe("Hold to dim on Buttons 1, 2, 4 and 5, set up here already");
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
        expect(m?.left.map((l) => l.what)).toEqual(["dims light.lamp on a hold of a button whose Targets here don't include it: make that the same first"]);
        // nor when it dims another button's: each button's hold works its own
        const step = (entity_id: unknown) => ({action: "light.turn_on", target: {entity_id}, data: {brightness_step_pct: 10}});
        const swapped = (one: string, two: string) =>
            hold(
                "Hall hold",
                ["button_1", "button_2"],
                [
                    {
                        choose: [
                            {conditions: "{{ trigger.payload_json.button == 'button_1' }}", sequence: [step(one)]},
                            {conditions: "{{ trigger.payload_json.button == 'button_2' }}", sequence: [step(two)]},
                        ],
                    },
                ],
            );
        expect(plan([swapped("light.accent_1", "light.cans")])?.replaces).toEqual([]);
        expect(plan([swapped("light.cans", "light.accent_1")])?.replaces.map((a) => a.alias)).toEqual(["Hall hold"]);
        // nor when the lights it dims can't be read
        for (const target of [
            {area_id: "hall"},
            {entity_id: "light.cans", area_id: "hall"},
            {label_id: "x"},
            {device_id: ID},
            {entity_id: "all"},
            {entity_id: "{{ lights_for(trigger.payload_json.button) }}"},
        ]) {
            const u = plan([hold("Hall hold", ["button_1"], [{...step("light.cans"), target}])]);
            expect([u?.buttons, u?.replaces], JSON.stringify(target)).toEqual([[], []]);
            expect(
                u?.left.map((l) => l.what),
                JSON.stringify(target),
            ).toEqual([`dims lights on a hold, which can't be read here: set the button's Targets and hold here, ${THEN}`]);
        }
        // nor when it sends a level move to a light that is none of the button's
        const topic = hold("Hall hold", ["button_1"], [{action: "mqtt.publish", data: {topic: "zigbee2mqtt/Lamp/set", payload: '{"brightness_move": 70}'}}]);
        expect(plan([topic], {topicLights: () => ["light.lamp"]})?.replaces).toEqual([]);
        expect(plan([topic], {topicLights: () => ["light.cans"]})?.replaces.map((a) => a.alias)).toEqual(["Hall hold"]);
    });

    it("stays on, and says so, when a button it holds has no lights here to dim", () => {
        const m = plan([hold("Hall hold", ["button_1", "button_3"], [{action: "mqtt.publish", data: {payload: '{"brightness_move": 70}'}}])]);
        // Button 1 would have both holds, so it doesn't move yet either
        expect([m?.buttons, m?.moved, m?.replaces]).toEqual([[], [], []]);
        expect(m?.left[0].what).toBe("holds Button 3, which has no lights here to dim: give it Targets first");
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
            {action: "light.turn_on", target: {entity_id: "light.accent_1"}, data: {brightness_step_pct: 10, color_name: "red"}},
            {action: "mqtt.publish", data: {topic: "zigbee2mqtt/1/set", payload: '{"brightness_move": 70, "color_temp": 300}'}},
            {action: "mqtt.publish", data: {topic: "zigbee2mqtt/1/set", payload: {brightness_move: 70, state: "ON"}}},
            {action: "mqtt.publish", data: {topic: "zigbee2mqtt/1/set", payload: "{{ {'brightness_move': 70, 'effect': 'blink'} | to_json }}"}},
            {action: "mqtt.publish", data: {topic: "zigbee2mqtt/1/set", payload: '{"state": "OFF"}'}},
        ];
        for (const second of others) {
            const m = plan([hold("Hall mixed hold", ["button_1", "button_2"], byButton(second))]);
            expect([m?.buttons, m?.replaces], JSON.stringify(second)).toEqual([[], []]);
            expect(m?.left.map((l) => l.what)).toEqual([`runs on hold: set that up on its button here, ${THEN}`]);
        }
        // two ways to dim, and a step that does nothing itself, are still a hold that only dims
        const step = {action: "light.turn_on", target: {entity_id: "light.accent_2"}, data: {brightness_step_pct: 10}};
        for (const payload of [
            {brightness_move: 0},
            '{"brightness_move_onoff": -40}',
            '{"brightness_step": 20, "transition": 1}',
            "{{ {'brightness_move': rate} | to_json }}",
        ])
            expect(
                plan([hold("Hall hold", ["button_1"], [dims, {action: "mqtt.publish", data: {topic: "zigbee2mqtt/1/set", payload}}])])?.replaces.length,
                String(payload),
            ).toBe(1);
        expect(plan([hold("Hall hold", ["button_1", "button_2"], [...byButton(step), {delay: 1}])])?.replaces.map((a) => a.alias)).toEqual(["Hall hold"]);
    });

    it("stays on when anything else sets it off, or only something lets it run", () => {
        const dims = {action: "mqtt.publish", data: {topic: "zigbee2mqtt/1/set", payload: '{"brightness_move": 70}'}};
        const base = () => hold("Hall hold", ["button_1"], [dims]).config as Record<string, unknown[]>;
        const also = (trigger: unknown) => ({...base(), triggers: [...base().triggers, trigger]});
        const under = (condition: unknown) => ({...base(), conditions: [...base().conditions, condition]});
        const told = (value_template: string) => ({...base(), conditions: [{condition: "template", value_template}]});
        const held = "trigger.payload_json.command == 'remote_button_long_press' and trigger.payload_json.button == 'button_1'";
        const other = "0x00178801aaaaaaaa";
        const ways: Record<string, Record<string, unknown>> = {
            "another remote's device trigger": also({trigger: "device", device_id: "d".repeat(32), domain: "mqtt", type: "action", subtype: "up_hold"}),
            "another device's topic": also({trigger: "mqtt", topic: "zigbee2mqtt/Hue remote/action", payload: "up_hold"}),
            "a ZHA event": also({trigger: "event", event_type: "zha_event", event_data: {device_ieee: other, command: "x_hold"}}),
            motion: also({trigger: "state", entity_id: "binary_sensor.motion", to: "on"}),
            "a time of day": under({condition: "time", after: "18:00:00"}),
            "the sun": under({condition: "sun", after: "sunset"}),
            "a device's state": under({condition: "device", device_id: ID, domain: "light", type: "is_on"}),
            "a movie": under({condition: "state", entity_id: "input_boolean.movie", state: "off"}),
            "a movie, in a template": under("{{ is_state('input_boolean.movie', 'off') }}"),
            "the hour": under("{{ now().hour >= 18 }}"),
            "not something": under({condition: "not", conditions: ["{{ trigger.payload_json.known }}"]}),
            "every device but this one": told(`{{ trigger.payload_json.ieee != '${IEEE}' and ${held} }}`),
            "this device or any other": told(`{{ trigger.payload_json.ieee == '${IEEE}' or ${held} }}`),
            "this device and another": told(`{{ trigger.payload_json.ieee in ['${IEEE}', '${other}'] and ${held} }}`),
            "another device, named": {
                triggers: [{trigger: "device", device_id: ID, domain: "mqtt", type: "action", subtype: "button_1_hold"}],
                variables: {other},
                actions: [dims],
            },
            "any device, after this one's": {
                ...base(),
                conditions: [],
                actions: [{choose: [{conditions: `{{ trigger.payload_json.ieee == '${IEEE}' and ${held} }}`, sequence: [dims]}]}, dims],
            },
            "every other device, in a default": {
                ...base(),
                conditions: [],
                actions: [{choose: [{conditions: `{{ trigger.payload_json.ieee == '${IEEE}' and ${held} }}`, sequence: [dims]}], default: [dims]}],
            },
        };
        for (const [way, config] of Object.entries(ways)) {
            const m = plan([automation("Hall hold", config)]);
            expect([m?.buttons, m?.replaces], way).toEqual([[], []]);
            expect(m?.left.length, way).toBeGreaterThan(0);
        }
        // the ways a hold of this device alone is told apart
        const alone: Record<string, Record<string, unknown>> = {
            "two buttons in brackets": told(
                `{{ trigger.payload_json.ieee == '${IEEE}' and trigger.payload_json.command == 'remote_button_long_press' and (trigger.payload_json.button == 'button_1' or trigger.payload_json.button == 'button_2') }}`,
            ),
            "grouped conditions": {...base(), conditions: [{and: [`{{ trigger.payload_json.ieee == '${IEEE}' }}`, `{{ ${held} }}`]}]},
            "each choice": {
                ...base(),
                conditions: [],
                actions: [{choose: [{conditions: `{{ trigger.payload_json.ieee == '${IEEE}' and ${held} }}`, sequence: [dims]}]}],
            },
            "a condition step": {...base(), conditions: [], actions: [`{{ trigger.payload_json.ieee == '${IEEE}' and ${held} }}`, dims]},
            "its own trigger": {triggers: [{trigger: "device", device_id: ID, domain: "mqtt", type: "action", subtype: "button_1_hold"}], actions: [dims]},
            "its own payload on the shared topic": {
                triggers: [{trigger: "mqtt", topic: "control4/event", payload: IEEE, value_template: "{{ value_json.ieee }}"}],
                conditions: `{{ ${held} }}`,
                actions: [dims],
            },
            "its events entity": {
                triggers: [{trigger: "event.received", target: {entity_id: "event.hall_control4_events"}, options: {event_type: ["remote_button_long_press"]}}],
                conditions: "{{ trigger.to_state.attributes.button == 'button_1' }}",
                actions: [dims],
            },
            "a trigger for another device, turned off": also({trigger: "mqtt", topic: "zigbee2mqtt/Hue remote/action", enabled: false}),
        };
        for (const [way, config] of Object.entries(alone))
            expect(
                plan([automation("Hall hold", config)])?.replaces.map((a) => a.alias),
                way,
            ).toEqual(["Hall hold"]);
    });

    it("stays on when a template may do more than it names", () => {
        const pj = "trigger.payload_json";
        const held = `${pj}.command == 'remote_button_long_press'`;
        const gate = `{{ ${pj}.ieee == '${IEEE}' and ${held} and ${pj}.button == 'button_1' }}`;
        const send = (payload: unknown, topic = "zigbee2mqtt/1/set") => ({action: "mqtt.publish", data: {topic, payload}});
        const dim = send('{"brightness_move": 70}');
        const ways: Record<string, unknown> = {
            "another button, in an else": [
                gate.replace(` and ${pj}.button == 'button_1'`, ""),
                send(`{"brightness_move": {{ 70 if ${pj}.button == 'button_1' else -70 }}}`),
            ],
            "another button, in an if's else": [
                `{{ ${pj}.ieee == '${IEEE}' and ${held} }}`,
                {if: `{{ ${pj}.button == 'button_1' }}`, then: [dim], else: [send('{"brightness_move": -70}')]},
            ],
            "another button, in a default": [
                `{{ ${pj}.ieee == '${IEEE}' and ${held} }}`,
                {choose: [{conditions: `{{ ${pj}.button == 'button_1' }}`, sequence: [dim]}], default: [dim]},
            ],
            "every button but one": [`{{ ${pj}.ieee == '${IEEE}' and ${held} and ${pj}.button != 'button_4' }}`, dim],
            "another payload, in a block": [gate, send('{% if x %}{"brightness_move": 70}{% else %}{"color_temp_move": 70}{% endif %}')],
            "another key": [gate, send('{"brightness_move": {{ x }}, "color_temp_move": {{ y }}}')],
            "a level": [gate, send('{"brightness": 254}')],
            "a bare word": [gate, send("OFF")],
            "a topic worked out": [gate, {variables: {group: "group_1"}}, send('{"brightness_move": 70}', "zigbee2mqtt/{{ 'Dimmer 2' if x }}/set")],
            "a topic from nowhere": [gate, send('{"brightness_move": 70}', "zigbee2mqtt/{{ x }}/set")],
            "an end before it": [gate, {if: [{condition: "time", after: "18:00:00"}], then: [{stop: "late"}]}, dim],
            "a step that may be off": [gate, {...dim, enabled: "{{ is_state('input_boolean.x', 'on') }}"}],
            "entities looked up": [gate, {variables: {n: "{{ label_entities('party') | count }}"}}, dim],
            "a name put together": [gate, {variables: {n: "{{ states('input_boolean.' ~ x) }}"}}, dim],
            "this device among others by name": [`{{ ${pj}.ieee in ['${IEEE}', 'Keypad 2'] and ${held} and ${pj}.button == 'button_1' }}`, dim],
            "a test that is turned off": [
                {
                    and: [
                        {condition: "template", value_template: `{{ ${pj}.ieee == '${IEEE}' }}`, enabled: false},
                        `{{ ${held} and ${pj}.button == 'button_1' }}`,
                    ],
                },
                dim,
            ],
        };
        for (const [way, actions] of Object.entries(ways)) {
            const m = plan([automation("Hall hold", {triggers: [{trigger: "mqtt", topic: "control4/event"}], actions})]);
            expect([m?.buttons ?? [], m?.replaces ?? []], way).toEqual([[], []]);
        }
        // without any of that it moves
        const alone = automation("Hall hold", {triggers: [{trigger: "mqtt", topic: "control4/event"}], actions: [gate, dim]});
        expect(plan([alone])?.replaces.map((a) => a.alias)).toEqual(["Hall hold"]);
        // an events entity named beside a label is not this device's alone
        const labelled = automation("Hall hold", {
            triggers: [
                {
                    trigger: "event.received",
                    target: {entity_id: "event.hall_control4_events", label_id: "keypads"},
                    options: {event_type: ["remote_button_long_press"]},
                },
            ],
            conditions: "{{ trigger.to_state.attributes.button == 'button_1' }}",
            actions: [dim],
        });
        expect(plan([labelled])?.replaces).toEqual([]);
    });

    it("stays on while the paddle drives the device's own load: a hold does nothing else there", () => {
        const m = plan([hold("Hall hold", ["button_1"], [{action: "mqtt.publish", data: {payload: '{"brightness_move": 70}'}}])], {paddle: [true, false]});
        expect([m?.buttons, m?.replaces]).toEqual([[], []]);
        expect(m?.left.map((l) => l.what)).toEqual(["holds Button 1, which the paddle drives its own load with: a hold does nothing else here"]);
    });

    it("doesn't move into a turned-off automation, which would do none of it", () => {
        const m = plan([smooth], {runs: false});
        expect([m?.buttons, m?.moved, m?.replaces]).toEqual([[], [], []]);
        expect(m?.left.map((l) => l.what)).toEqual(["Hold to dim on Buttons 1, 2, 4 and 5, Smooth: moves once this device's automation is on"]);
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
            expect([m?.buttons, m?.replaces]).toEqual([[], []]);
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
            expect(m?.left.map((l) => l.what)).toEqual([`runs on hold: set that up on its button here, ${THEN}`]);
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
            "a wait first": {triggers: [{...off.triggers[0], for: "00:00:30"}], actions: [{delay: {seconds: 5}}, on("light.hall")]},
            "off or unavailable": {triggers: [{...off.triggers[0], to: ["unavailable", "off"]}], actions: [on("light.hall")]},
            "a list of one state": {triggers: [{...off.triggers[0], to: ["off"]}], actions: [on("light.hall")]},
            "while it is off": {...off, conditions: [{condition: "state", entity_id: "light.hall", state: "off"}], actions: [on("light.hall")]},
            "fully on": {...off, actions: [{...on("light.hall"), data: {brightness_pct: 100, transition: 1}}]},
            nested: {...off, actions: [{if: "{{ is_state('light.hall', 'off') }}", then: [{parallel: [{sequence: [on("light.hall")]}]}]}]},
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
            "another step with no data": {...off, actions: [on("light.hall"), {action: "script.goodnight"}]},
            "another step": {...off, actions: [on("light.hall"), {action: "notify.notify", data: {message: "The hall went off"}}]},
            "another light, made up": {...off, actions: [on("light.hall"), on("{{ trigger.entity_id | replace('hall', 'nightlight') }}")]},
            "another trigger": {triggers: [...off.triggers, {trigger: "state", entity_id: "binary_sensor.motion", to: "on"}], actions: [on("light.hall")]},
            "only sometimes": {...off, conditions: [{condition: "state", entity_id: "input_boolean.guests", state: "off"}], actions: [on("light.hall")]},
            "at night": {...off, conditions: {condition: "time", after: "18:00:00"}, actions: [on("light.hall")]},
            "after sunset": {...off, conditions: [{condition: "sun", after: "sunset"}], actions: [on("light.hall")]},
            "by the hour": {...off, conditions: "{{ now().hour >= 18 }}", actions: [on("light.hall")]},
            "unless someone did it": {...off, conditions: "{{ trigger.to_state.context.user_id is none }}", actions: [on("light.hall")]},
            "unless something else": {...off, actions: [{if: "{{ is_state('light.hall', 'off') }}", then: [{delay: 1}], else: [on("light.hall")]}]},
            "dimmed, in old words": {...off, actions: [{...on("light.hall"), data_template: {brightness_pct: 10}}]},
            "with data worked out": {...off, actions: [{...on("light.hall"), data: "{{ x }}"}]},
            "only from unavailable": {triggers: [{...off.triggers[0], from: "unavailable"}], actions: [on("light.hall")]},
            "once something happens": {
                ...off,
                actions: [{wait_for_trigger: [{trigger: "state", entity_id: "light.hall"}], timeout: "02:00:00"}, on("light.hall")],
            },
            "after many waits": {...off, actions: [{repeat: {count: 30, sequence: [{delay: 60}]}}, on("light.hall")]},
            "unless it ends first": {...off, actions: [{if: "{{ trigger.to_state.context.user_id }}", then: [{stop: "by hand"}]}, on("light.hall")]},
            "much later": {triggers: [{...off.triggers[0], for: {hours: 2}}], actions: [on("light.hall")]},
            later: {...off, actions: [{delay: "01:00:00"}, on("light.hall")]},
            whenever: {...off, actions: [{delay: "{{ states('input_number.wait') }}"}, on("light.hall")]},
            "after a wait it works out": {...off, variables: {wait: 5}, actions: [{delay: "{{ wait }}"}, on("light.hall")]},
            dimmed: {...off, actions: [{...on("light.hall"), data: {brightness_pct: 10}}]},
            "sometimes, in a template": {...off, conditions: "{{ states.input_boolean.guests.state == 'off' }}", actions: [on("{{ trigger.entity_id }}")]},
        };
        for (const [what, config] of Object.entries(more)) {
            const m = plan([automation("Hall stays on", config)], dimmer);
            expect([m?.settings, m?.replaces], what).toEqual([{}, []]);
            expect(
                m?.left.map((l) => l.what),
                what,
            ).toEqual([`turns this device's load back on, and does more or only sometimes: turn Keep its own load on on here, ${THEN}`]);
        }
        const unclear: Record<string, Record<string, unknown>> = {
            "a light for each load": {
                ...off,
                variables: {nightlights: {"light.hall": "light.hall_nightlight"}},
                actions: [on("{{ nightlights[trigger.entity_id] }}")],
            },
            "a service made up": {...off, actions: [{action: "{{ trigger.to_state.domain }}.turn_on", target: {entity_id: "{{ lamp }}"}}]},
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
                `turns something on when this device's load goes off, which can't be read here: if it is that load, turn Keep its own load on on here, ${THEN}`,
            ]);
            // once the load is kept on here, there is nothing to say about it
            const config2 = keypad();
            config2.settings.keep_load_on = true;
            expect(plan([automation("Hall something on", config)], {...dimmer, config: config2}), what).toBeNull();
        }
    });

    it("doesn't move while the paddle drives the load, or before the blueprint has the setting", () => {
        // c4_device keeps it on only while the paddle is known not to drive it
        for (const paddle of [[true, true], [true, false], [null, null], []]) {
            const m = plan([keepOn], {...dimmer, paddle});
            expect([m?.settings, m?.replaces], JSON.stringify(paddle)).toEqual([{}, []]);
            expect(m?.left[0].what).toMatch(/only while the paddle doesn't drive it/);
        }
        // and only on the models that have it: an outlet's is left alone
        expect(plan([keepOn], {...dimmer, keepsLoad: false})).toBeNull();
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
        expect(m?.left).toEqual([{automation: "Hall goodnight hold", what: `runs on hold: set that up on its button here, ${THEN}`}]);
    });

    it("never turns off an automation that also works another Control4 device's buttons", () => {
        const both = hold("Hall and stairs hold", ["button_1"], [{action: "mqtt.publish", data: {payload: '{"brightness_move": 70}'}}]);
        const m = plan([both], {alsoHeard: (e) => (e === both.entityId ? ["Stairs keypad"] : [])});
        expect(m?.buttons).toEqual([]);
        expect(m?.replaces).toEqual([]);
        expect(m?.left).toEqual([{automation: "Hall and stairs hold", what: "also works Stairs keypad: set this up on each of them here, then turn it off"}]);
    });

    it("leaves alone a blueprint's automation that hears several devices' presses, filled in as automation/config gives it", () => {
        // a room-activity blueprint: any press on these devices restarts a timer. automation/config gives it with the
        // blueprint's trigger and condition filled in and no use_blueprint, so the config reads as one written out.
        const activity = automation("Upstairs activity", {
            triggers: [{trigger: "event", event_type: "control4_event", id: "press"}],
            conditions: [{condition: "template", value_template: `{{ trigger.event.data.device in ['${REFS.id}', '${"b".repeat(32)}'] }}`}],
            actions: [{action: "timer.start", target: {entity_id: "timer.upstairs_activity"}}],
        });
        const shared = {alsoHeard: (e: string) => (e === activity.entityId ? ["Stairs keypad"] : [])};
        // without its blueprint it is asked to be set up on each device here and turned off, which nothing here can do
        expect(plan([activity], shared)?.left.map((l) => l.what)).toEqual(["also works Stairs keypad: set this up on each of them here, then turn it off"]);
        expect(plan([{...activity, blueprintPath: "custom/room_activity.yaml"}], shared)).toBeNull();
    });

    it("lists an automation that sets the dimmer's night on-level, for Night dim", () => {
        const level = automation("Night levels", {
            triggers: [{trigger: "state", entity_id: "input_boolean.night_mode"}],
            actions: [{action: "number.set_value", target: {entity_id: "number.hall_default_on_brightness"}, data: {value: 10}}],
        });
        const entities = [...REFS.entities, "number.hall_default_on_brightness"];
        const m = plan([level], {refs: {...REFS, entities}, uses: usesOf({...REFS, entities}, [level])});
        expect(m?.left.map((l) => l.what)).toEqual([
            `sets this dimmer's Default On Brightness: set Night dim here (Dim while this is on, its levels), ${THEN}`,
        ]);
    });

    it("says what to do about each thing an automation does here", () => {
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
        const m = plan([night], {refs: {...REFS, entities}, uses: usesOf({...REFS, entities}, [night])});
        expect(m?.replaces).toEqual([]);
        expect(m?.left.map((l) => l.what)).toEqual([
            `sets this dimmer's Default On Brightness: set Night dim here (Dim while this is on, its levels), ${THEN}`,
            `sets its LEDs: set its LED look here (what each button's LED watches, its colours and night look), ${THEN}`,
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
        for (const a of [reads, copies, whileLow, passesOn])
            expect(plan([a], {refs: {...REFS, entities}, uses: usesOf({...REFS, entities}, [a])}), a.alias).toBeNull();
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

    it("stays as it is while the plan is the same, whatever else is said of other automations", () => {
        const kept = move("a", "b");
        expect(stillMoving(kept, {...move("a", "b"), left: [{automation: "c", what: "runs on tap"}]})).toBe(kept);
    });

    it("ends when the plan has changed: the edits stay, as edits, and turn nothing off", () => {
        // an automation turned off or gone, another joined
        expect(stillMoving(move("a", "b"), move("b"))).toBeNull();
        expect(stillMoving(move("a"), move("a", "b"))).toBeNull();
        expect(stillMoving(move("a"), null)).toBeNull();
        // the same automation, now holding another button too: turning it off would lose that
        expect(stillMoving(move("a"), {...move("a"), buttons: [{n: 1}, {n: 2}]})).toBeNull();
        expect(stillMoving(move("a"), {...move("a"), settings: {keep_load_on: true}})).toBeNull();
        expect(stillMoving(move("a"), {...move("a"), buttons: [{n: 1, holdStyle: "smooth"}]})).toBeNull();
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
            `Door alert: flashes its LEDs for an alert: make it an LED alert here, ${THEN}`,
            `Double tap: runs on double: set that up on its button here, ${THEN}`,
            `LED look: sets its LEDs: set its LED look here (what each button's LED watches, its colours and night look), ${THEN}`,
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

    it("takes a hold that dims another Control4 device for its own device's only, not that one's", () => {
        for (const other of [
            (d2: string) => dims(`zigbee2mqtt/${d2}/set`),
            () => ({action: "light.turn_on", target: {device_id: demoId(2)}, data: {brightness_step: 10}}),
        ]) {
            const s = houseWith((k1, d2) => holdOf("Keypad 1 hold", k1, [other(d2)]));
            // listed, since the button's own hold wouldn't dim that load; not as working the other device's buttons
            expect(detail(s, "Keypad 1")?.move?.replaces).toEqual([]);
            expect(detail(s, "Keypad 1")?.move?.left.map((l) => l.what.slice(0, 5))).toEqual(["dims "]);
            expect(detail(s, "Dimmer 2")?.others.map((u) => u.hears)).toEqual([null]);
            expect(detail(s, "Dimmer 2")?.move).toBeNull();
            expect(devicePreviews(s, catalogue)[demoId(2)].elsewhere).toBe(false);
        }
        // a topic to send to, kept in a variable, is no different
        for (const slot of [(d2: string) => `zigbee2mqtt/${d2}/set`, () => "Dimmer 2"]) {
            const s = houseWith((k1, d2) => {
                const a = holdOf("Keypad 1 hold", k1, [dims("{{ slots[trigger.payload_json.button] }}")]);
                a.config.variables = {slots: {button_1: slot(d2)}};
                return a;
            });
            expect(detail(s, "Keypad 1")?.move?.replaces).toEqual([]);
            expect(detail(s, "Dimmer 2")?.move).toBeNull();
        }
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

    it("leaves one that keeps on a load c4_device can't: an outlet's", () => {
        const s = snap();
        const outlet = listDevices(s).find((d) => d.model === "C4-LOZ-5S1-W" || /outlet/i.test(d.modelName));
        if (!outlet) throw new Error("no outlet");
        const load = ownLoads(s, outlet.id)[0];
        s.others = [
            automation("Outlet stays on", {
                triggers: [{trigger: "state", entity_id: load, to: "off"}],
                actions: [{action: "homeassistant.turn_on", target: {entity_id: load}}],
            }),
        ];
        expect(load).toBeDefined();
        expect(deviceDetail(s, outlet.id, catalogue)?.move).toBeNull();
    });

    it("counts only the loads an automation that is on keeps on, and moves nothing into one that is off", () => {
        const s = snap();
        const ids = ["Dimmer 5", "Dimmer 29"].map((name) => listDevices(s).find((d) => d.name === name)?.id ?? "");
        const loads = ids.map((id) => ownLoads(s, id)[0]);
        s.others = [
            automation("Loads stay on", {
                triggers: [{trigger: "state", entity_id: loads, to: "off"}],
                actions: [{action: "light.turn_on", target: {entity_id: "{{ trigger.entity_id }}"}}],
            }),
        ];
        const [mine, other] = ids.map((id) => s.automations.find((a) => a.inputs.c4_device === id));
        if (!mine || !other) throw new Error("no automations");
        Object.assign(other, {inputs: {...other.inputs, keep_load_on: true}, enabled: false});
        expect(detail(s, "Dimmer 5")?.move?.replaces).toEqual([]);
        other.enabled = true;
        // nor those of one whose paddle drives its load: c4_device doesn't keep that on
        const local = s.entities.find((e) => e.device_id === ids[1] && /paddle_local_control|top_button_behaviou?r/.test(e.unique_id + e.entity_id));
        if (!local) throw new Error("no paddle setting");
        const was = s.states[local.entity_id];
        s.states[local.entity_id] = {...was, state: local.entity_id.startsWith("switch.") ? "on" : "load_on"};
        expect(detail(s, "Dimmer 5")?.move?.replaces).toEqual([]);
        s.states[local.entity_id] = was;
        expect(detail(s, "Dimmer 5")?.move?.replaces.map((a) => a.alias)).toEqual(["Loads stay on"]);
        mine.enabled = false;
        expect(detail(s, "Dimmer 5")?.move).toMatchObject({
            settings: {},
            replaces: [],
            left: [{what: "Keep its own load on: moves once this device's automation is on"}],
        });
    });

    it("knows a Zigbee topic's lights by IEEE or name, for a device or a group on any base topic", () => {
        for (const [topic, moves] of [
            [(d2: string) => `zigbee2mqtt/${d2}/set`, false],
            [() => "zigbee2mqtt-2/Dimmer 2/set", false],
            [() => "zigbee2mqtt/upstairs/Landing cans/set", false],
            [() => "zigbee2mqtt/Dimmer 2/l1/set", false],
            [() => "zigbee2mqtt/nothing here knows/set", true],
        ] as const) {
            const s = houseWith((k1, d2) => holdOf("Keypad 1 hold", k1, [dims(topic(d2))]));
            s.devices.push({
                ...s.devices[0],
                id: "g".repeat(32),
                name: "upstairs/Landing cans",
                name_by_user: null,
                model_id: "Group",
                identifiers: [["mqtt", "zigbee2mqtt_123_4"]],
            });
            s.entities.push({entity_id: "light.landing_cans", device_id: "g".repeat(32), unique_id: "g", platform: "mqtt", disabled_by: null});
            expect(detail(s, "Keypad 1")?.move?.replaces.length, topic("")).toBe(moves ? 1 : 0);
        }
    });

    it("saves a move whose old automation was turned off or deleted meanwhile, with nothing left to turn off", async () => {
        const store = demoStore(snap);
        const s = await store.snapshot();
        const device = listDevices(s).find((d) => d.name === "Keypad 1");
        const d = device && deviceDetail(s, device.id, catalogue);
        if (!device?.automation || !d?.move) throw new Error("no Keypad 1 move");
        const baseHash = configHash(await store.storedConfig(device.automation.id));
        await store.turnOffAutomation?.("automation.keypad_1_hold_to_dim");
        const config = applyMove(d.config, d.move);
        const r = await saveDevice(store, catalogue, device.id, {config, baseHash, turnOff: ["automation.keypad_1_hold_to_dim", "automation.gone"]});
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
