// Where else a Control4 device is used (src/model/other-automations.ts): which automations name it, what of its
// buttons they hear, what they do to its LEDs, and how the editor says so. Then the same on the demo house
// (src/server/inventory.ts), where Keypad 1's and Dimmer 20's holds are written out apart from their c4_device automations.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import type {Inputs} from "../src/model/device-config";
import {type DeviceRefs, type OtherAutomation, type OtherUse, runsOn, useOf, useSummary, usesOf} from "../src/model/other-automations";
import {demoSnapshot} from "../src/server/demo";
import {deviceDetail} from "../src/server/inventory";

const ID = "a".repeat(32);
const IEEE = "0x000fff0000001234";
const KEYPAD: DeviceRefs = {
    id: ID,
    ieee: IEEE,
    eventsEntity: "event.hall_keypad_control4_events",
    entities: [
        "event.hall_keypad_control4_events",
        "select.hall_keypad_led_1_idle_color",
        "number.hall_keypad_led_brightness",
        "binary_sensor.hall_keypad_led_notification",
        "sensor.hall_keypad_firmware",
    ],
    buttons: 6,
};
const PADDLE: DeviceRefs = {...KEYPAD, eventsEntity: "event.hall_dimmer_control4_events", entities: ["event.hall_dimmer_control4_events"], buttons: 2};

const automation = (config: Record<string, unknown>, o: Partial<OtherAutomation> = {}): OtherAutomation => ({
    id: "x",
    entityId: "automation.x",
    alias: String(config.alias ?? "X"),
    enabled: true,
    config,
    ...o,
});

/** A written-out automation on control4-z2m's shared topic for this device's holds, as the house has them. */
const holdOnSharedTopic = (buttons: string) =>
    automation({
        alias: "Hall keypad hold to dim",
        description: "Hold a button and its lights ramp; let go and they stop. Tap does nothing here.",
        triggers: [{trigger: "mqtt", topic: "control4/event"}],
        conditions: [
            {
                condition: "template",
                value_template: `{{ trigger.payload_json.get('ieee') == '${IEEE}' and trigger.payload_json.get('command') in ['remote_button_long_press', 'remote_button_long_release'] }}`,
            },
        ],
        actions: [
            {variables: {slots: buttons, evt: "{{ trigger.payload_json }}"}},
            {condition: "template", value_template: "{{ evt.get('button') in slots }}"},
        ],
    });

describe("which automations use a device", () => {
    it("finds one that names the device by its IEEE inside a template, as HA's own search can't", () => {
        const slots = {button_1: ["light.a"], button_2: ["light.b"], button_4: ["light.c"], button_5: ["light.a", "light.b"]};
        const u = useOf(holdOnSharedTopic(JSON.stringify(slots)), KEYPAD);
        expect(u).toMatchObject({blueprint: null, hears: {gestures: ["hold"], buttons: [1, 2, 4, 5]}, leds: null});
    });

    it("finds one by the device id or one of its entities, and leaves out one that names neither", () => {
        expect(
            useOf(automation({triggers: [{trigger: "device", device_id: ID, domain: "mqtt", type: "action", subtype: "button_3_double"}]}), KEYPAD)?.hears,
        ).toEqual({gestures: ["double"], buttons: [3]});
        expect(useOf(automation({actions: [{action: "select.select_option", target: {entity_id: "select.hall_keypad_led_1_idle_color"}}]}), KEYPAD)?.leds).toBe(
            "sets",
        );
        expect(useOf(automation({actions: [{action: "light.turn_on", target: {entity_id: "light.hall"}}]}), KEYPAD)).toBeUndefined();
        expect(useOf(holdOnSharedTopic("{}"), {...KEYPAD, ieee: "0x000fff0000009999", id: "b".repeat(32)})).toBeUndefined();
    });

    it("hears the device through its events entity, the event dispatcher's control4_event, or a Zigbee2MQTT action", () => {
        const states = automation({
            triggers: [{trigger: "state", entity_id: "event.hall_dimmer_control4_events"}],
            conditions: [
                {
                    condition: "template",
                    value_template:
                        "{{ trigger.to_state.attributes.button == 'bottom' and 'remote_button_triple_press' in trigger.to_state.attributes.event_type }}",
                },
            ],
        });
        expect(useOf(states, PADDLE)?.hears).toEqual({gestures: ["triple"], buttons: [2]});
        const dispatched = automation({triggers: [{trigger: "event", event_type: "control4_event", event_data: {device_id: ID}}]});
        expect(useOf(dispatched, PADDLE)?.hears).toEqual({gestures: [], buttons: []});
        const action = automation({
            triggers: [{trigger: "mqtt", topic: "zigbee2mqtt/Hall dimmer/action", payload: "top_hold"}],
            conditions: [{condition: "template", value_template: IEEE}],
        });
        expect(useOf(action, PADDLE)?.hears).toEqual({gestures: ["hold"], buttons: [1]});
    });

    it("hears a device on a shared topic only where it is told apart, not where something is sent to it", () => {
        const other: DeviceRefs = {...KEYPAD, id: "b".repeat(32), ieee: "0x000fff0000009999", eventsEntity: null, entities: ["select.other_led_1_idle_color"]};
        const sends = (...actions: unknown[]) => {
            const a = holdOnSharedTopic('["button_1"]');
            a.config.actions = [...(a.config.actions as unknown[]), ...actions];
            return a;
        };
        for (const action of [
            {action: "mqtt.publish", data: {topic: `zigbee2mqtt/${other.ieee}/set`, payload: '{"brightness_move": 70}'}},
            {action: "light.turn_on", target: {device_id: other.id}},
            {service: "select.select_option", entity_id: "select.other_led_1_idle_color", data: {option: "Blue"}},
            {if: "{{ true }}", then: [{device_id: other.id, domain: "light", type: "turn_on", entity_id: "light.x"}]},
        ]) {
            expect(useOf(sends(action), KEYPAD)?.hears?.gestures, JSON.stringify(action)).toEqual(["hold"]);
            const u = useOf(sends(action), other);
            expect(u, JSON.stringify(action)).toBeDefined();
            expect(u?.hears, JSON.stringify(action)).toBeNull();
        }
        // the event dispatcher's control4_event is as shared, until its event data names one
        const dispatched = (event_data?: Record<string, unknown>) =>
            automation({
                triggers: [{trigger: "event", event_type: "control4_event", ...(event_data ? {event_data} : {})}],
                actions: [{action: "light.turn_on", target: {device_id: other.id}}],
            });
        expect(useOf(dispatched(), other)?.hears).toBeNull();
        expect(useOf(dispatched({device_id: other.id}), other)?.hears).not.toBeNull();
        // told apart by a condition of a step, a variable or a trigger, it is heard
        for (const step of [
            {if: `{{ evt.ieee == '${other.ieee}' }}`, then: [{action: "light.toggle", target: {entity_id: "light.x"}}]},
            {choose: [{conditions: `{{ evt.device_id == '${other.id}' }}`, sequence: []}]},
            {variables: {slots: {[other.ieee ?? ""]: {button_1: "light.x"}}}},
        ])
            expect(useOf(sends(step), other)?.hears, JSON.stringify(step)).not.toBeNull();
    });

    it("reads gestures from what the automation does, not from its name or description", () => {
        const u = useOf(
            automation({
                alias: "Hall hold, double tap and quadruple",
                description: "remote_button_double_press is not used here",
                triggers: [{trigger: "mqtt", topic: "control4/event"}],
                conditions: [{condition: "template", value_template: `{{ trigger.payload_json.ieee == '${IEEE}' }}`}],
            }),
            KEYPAD,
        );
        expect(u?.hears).toEqual({gestures: [], buttons: []});
    });

    it("leaves out a button number the device doesn't have, and a fan's 'off' that is only a state", () => {
        const u = useOf(
            automation({
                triggers: [{trigger: "mqtt", topic: "control4/event"}],
                conditions: [
                    {
                        condition: "template",
                        value_template: `{{ evt.ieee == '${IEEE}' and evt.button in ['button_2', 'button_7'] and is_state('fan.x', 'off') }}`,
                    },
                ],
            }),
            PADDLE,
        );
        expect(u?.hears?.buttons).toEqual([2]);
    });

    it("says which LEDs it sets or flashes: control4-z2m's led_status sets them, led_effect and led_stop flash them", () => {
        const named = {conditions: [{condition: "template", value_template: IEEE}]};
        expect(useOf(automation({...named, actions: [{action: "mqtt.publish", data: {topic: "control4/request/led_status"}}]}), KEYPAD)?.leds).toBe("sets");
        expect(useOf(automation({...named, actions: [{action: "mqtt.publish", data: {topic: "control4/request/led_effect"}}]}), KEYPAD)?.leds).toBe("flashes");
        // reading whether an alert shows sets nothing; stopping it is part of flashing
        const clears = automation({
            conditions: [{condition: "state", entity_id: "binary_sensor.hall_keypad_led_notification", state: "on"}],
            actions: [{action: "mqtt.publish", data: {topic: "control4/request/led_stop", payload: `{"devices": ["${IEEE}"]}`}}],
        });
        expect(useOf(clears, KEYPAD)?.leds).toBe("flashes");
        expect(useOf(automation({conditions: [{condition: "state", entity_id: "sensor.hall_keypad_firmware", state: "1"}]}), KEYPAD)?.leds).toBeNull();
    });

    it("takes a blueprint's automation by the blueprint's name, hearing nothing it can see; the LED notification blueprint flashes", () => {
        const activity = automation({use_blueprint: {path: "custom/activity_timer.yaml", input: {c4_devices: [ID], minutes: 30}}});
        expect(useOf(activity, KEYPAD)).toMatchObject({blueprint: "activity_timer", hears: null, leds: null});
        const notify = automation({use_blueprint: {path: "control4/c4_kp_led_notify.yaml", input: {keypads: [ID], buttons: "2"}}});
        expect(useOf(notify, KEYPAD)).toMatchObject({blueprint: "c4_kp_led_notify", hears: null, leds: "flashes"});
    });

    it("takes a blueprint's automation as automation/config gives it, filled in, by the blueprint Home Assistant's search found", () => {
        const filledIn = {
            triggers: [{trigger: "event", event_type: "control4_event", id: "press"}],
            conditions: [{condition: "template", value_template: `{{ trigger.event.data.device in ['${ID}'] }}`}],
            actions: [{action: "timer.start", target: {entity_id: "timer.hall_activity"}}],
        };
        expect(useOf(automation(filledIn), KEYPAD)?.hears).not.toBeNull();
        expect(useOf(automation(filledIn, {blueprintPath: "custom/room_activity.yaml"}), KEYPAD)).toMatchObject({
            blueprint: "room_activity",
            hears: null,
            leds: null,
        });
    });

    it("lists a device's uses by name", () => {
        const b = automation({alias: "B", conditions: [{condition: "template", value_template: IEEE}]});
        const a = automation({alias: "A", conditions: [{condition: "template", value_template: ID}]});
        expect(usesOf(KEYPAD, [b, a, automation({alias: "C"})]).map((u) => u.alias)).toEqual(["A", "B"]);
    });
});

describe("what the editor says", () => {
    const use = (hears: OtherUse["hears"], o: Partial<OtherUse> = {}): OtherUse => ({
        id: "x",
        entityId: "automation.x",
        alias: "X",
        enabled: true,
        blueprint: null,
        hears,
        leds: null,
        ...o,
    });

    it("puts a use on each button and gesture it names, or on every button when it names none", () => {
        const holds = use({gestures: ["hold"], buttons: [1, 2, 4, 5]});
        const anyDouble = use({gestures: ["double"], buttons: []});
        const anyPress = use({gestures: [], buttons: [3]});
        const uses = [holds, anyDouble, anyPress];
        expect(runsOn(uses, 1, "hold")).toEqual([holds]);
        expect(runsOn(uses, 3, "hold")).toEqual([]);
        expect(runsOn(uses, 3, "double")).toEqual([anyDouble]);
        // any press is said under the drawing, not on each row
        expect(runsOn(uses, 3, "tap")).toEqual([]);
    });

    it("says what each one does in a few words", () => {
        const keypad = ["Button 1", "Button 2", "Button 3", "Button 4", "Button 5"];
        expect(useSummary(use({gestures: ["hold"], buttons: [1, 2, 4, 5]}), keypad)).toBe("Hold on Buttons 1, 2, 4 and 5");
        expect(useSummary(use({gestures: ["hold"], buttons: [1, 2]}), ["Top", "Bottom"])).toBe("Hold on Top and Bottom");
        expect(useSummary(use({gestures: ["tap", "double"], buttons: [3]}), keypad)).toBe("Tap and double tap on Button 3");
        expect(useSummary(use({gestures: [], buttons: []}), keypad)).toBe("Any press");
        expect(useSummary(use({gestures: ["hold"], buttons: []}, {leds: "sets"}), keypad)).toBe("Hold; sets its LEDs");
        expect(useSummary(use(null, {leds: "flashes", blueprint: "c4_kp_led_notify"}), keypad)).toBe("Flashes its LEDs");
        expect(useSummary(use(null, {blueprint: "activity_timer"}), keypad)).toBe("Uses it (activity_timer blueprint)");
        expect(useSummary(use(null), keypad)).toBe("Names it");
    });
});

describe("the demo house's other automations", () => {
    const ROOT = path.resolve(__dirname, "..");
    const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
    const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));
    const snap = demoSnapshot(fixtures);
    const detail = (name: string) => {
        const d = snap.devices.find((x) => x.name === name);
        return d && deviceDetail(snap, d.id, catalogue);
    };
    const summaries = (name: string) => {
        const d = detail(name);
        const labels = d?.buttons.map((b) => b.label) ?? [];
        return d?.others.map((u) => `${u.alias}: ${useSummary(u, labels)}`);
    };

    it("shows Keypad 1's written-out holds beside its c4_device automation, whose holds on those buttons are off", () => {
        const d = detail("Keypad 1");
        expect(summaries("Keypad 1")).toEqual([
            "Downstairs activity: Uses it (activity_timer blueprint)",
            "Keypad 1 hold to dim: Hold on Buttons 1, 2, 4 and 5",
        ]);
        // its LED alert is Studio's own (LED alerts on its page), not another automation
        expect(snap.others.some((a) => a.config.use_blueprint !== undefined && JSON.stringify(a.config).includes("c4_kp_led_notify"))).toBe(false);
        expect(d && [1, 2, 3, 4, 5].map((n) => d.config.buttons[n - 1].hold)).toEqual([false, false, true, false, false]);
        expect(d && runsOn(d.others, 3, "hold")).toEqual([]);
    });

    it("shows Dimmer 20's hold for fan speed on both paddle halves", () => {
        expect(summaries("Dimmer 20")).toEqual([
            "Dimmer 20 hold for fan speed: Hold on Top and Bottom",
            "Downstairs activity: Uses it (activity_timer blueprint)",
        ]);
    });

    it("shows nothing on a device no other automation names, such as the keypad the README's screenshots show", () => {
        expect(detail("Keypad 9")?.others).toEqual([]);
        expect(detail("Dimmer 2")?.others).toEqual([]);
    });

    it("warns on the APD120 whose LED colours another automation sets", () => {
        expect(summaries("Dimmer 14")).toEqual(["Dimmer 14 LED look: Sets its LEDs"]);
        expect(detail("Dimmer 14")?.model).toBe("C4-APD120");
    });

    it("leaves out an automation that only works the light a dimmer drives itself", () => {
        const s = structuredClone(snap);
        s.others.push(automation({alias: "Lamp at dusk", actions: [{action: "light.turn_on", target: {entity_id: "light.dimmer_2"}}]}));
        const d = s.devices.find((x) => x.name === "Dimmer 2");
        expect(d && deviceDetail(s, d.id, catalogue)?.others).toEqual([]);
    });
});
