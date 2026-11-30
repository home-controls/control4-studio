// What an automation that isn't Studio's does, read from its config (src/model/automation-steps.ts): its calls, the part
// that decides when they run, the entities it names, and what a call's target comes to.
import {describe, expect, it} from "vitest";

import {callsOf, entitiesNamed, entitiesOf, heardText} from "../src/model/automation-steps";

const on = (entity_id: unknown) => ({action: "light.turn_on", target: {entity_id}});

describe("an automation's calls", () => {
    it("are found in every kind of step, in the new words and the old", () => {
        const nested = {
            action: [
                {choose: {conditions: "{{ x }}", sequence: {service: "a.one"}}, default: [{action: "a.two"}]},
                {if: "{{ x }}", then: [{action: "a.three"}], else: {action: "a.four"}},
                {repeat: {count: 2, sequence: [{action: "a.five"}]}},
                {parallel: [{action: "a.six"}, {sequence: [{action: "a.seven"}]}]},
                {event: "x"},
                {scene: "scene.x"},
                {device_id: "d", domain: "light", type: "turn_on"},
            ],
        };
        expect(callsOf(nested).map((c) => c.service)).toEqual([
            "a.one",
            "a.two",
            "a.three",
            "a.four",
            "a.five",
            "a.six",
            "a.seven",
            "event",
            "scene",
            "device",
        ]);
    });

    it("leave out what does nothing itself, and what is turned off", () => {
        const none = [
            {delay: 5},
            {variables: {action: "light.turn_on"}},
            {condition: "device", device_id: "d", domain: "light", type: "is_on"},
            {wait_for_trigger: [{trigger: "device", device_id: "d", domain: "mqtt", type: "action"}]},
            {...on("light.x"), enabled: false},
            {if: "{{ x }}", then: [on("light.x")], enabled: false},
        ];
        expect(callsOf({actions: none})).toEqual([]);
        expect(callsOf({})).toEqual([]);
    });

    it("say whether a target reaches wider than the entities it names", () => {
        const wider = (step: Record<string, unknown>) => callsOf({actions: [{action: "light.turn_on", ...step}]})[0].wider;
        expect(wider({target: {entity_id: "light.x"}})).toBe(false);
        expect(wider({entity_id: "light.x"})).toBe(false);
        for (const target of [{area_id: "hall"}, {entity_id: "light.x", label_id: "y"}, {device_id: "d"}, {floor_id: "f"}, "{{ target }}"])
            expect(wider({target}), JSON.stringify(target)).toBe(true);
        expect(wider({data: {area_id: "hall"}})).toBe(true);
    });
});

describe("a step that decides what else runs", () => {
    it("counts as a call of its own: one that ends it, or is on or off by a template", () => {
        const of = (...actions: unknown[]) => callsOf({actions}).map((c) => c.service);
        expect(of({if: "{{ x }}", then: [{stop: "not now"}]}, on("light.x"))).toEqual(["stop", "light.turn_on"]);
        expect(of({...on("light.x"), enabled: "{{ x }}"})).toEqual(["template"]);
        expect(of({service_template: "light.turn_{{ x }}", entity_id: "light.x"})).toEqual(["light.turn_{{ x }}"]);
        expect(callsOf({actions: [{action: "light.turn_on", data: "{{ x }}", data_template: {brightness_pct: 10}}]})[0].data).toEqual({
            template: "{{ x }}",
            brightness_pct: 10,
        });
    });

    it("gives a call in an else or a default no condition it can be told by, and one in a repeat its while but not its until", () => {
        const when = (step: unknown) => callsOf({actions: [step]})[0].when;
        expect(when({if: "{{ x }}", else: [on("light.x")]})).toEqual(["otherwise"]);
        expect(when({choose: [{conditions: "{{ x }}", sequence: []}], default: [on("light.x")]})).toEqual(["otherwise"]);
        expect(when({repeat: {while: ["{{ x }}"], sequence: [on("light.x")]}})).toEqual(["{{ x }}"]);
        expect(when({repeat: {until: ["{{ x }}"], sequence: [on("light.x")]}})).toEqual([]);
    });
});

describe("what decides when an automation's calls run", () => {
    it("is its triggers, conditions and variables, at any depth, and nothing it sends", () => {
        const text = heardText({
            alias: "named in the alias",
            triggers: [{trigger: "mqtt", topic: "in/a/trigger"}],
            conditions: "in a condition",
            variables: {v: "in a variable", topic: "zigbee2mqtt/0x000fff0000001234/set"},
            actions: [
                {choose: [{conditions: ["in an option's condition"], sequence: [{action: "mqtt.publish", data: {topic: "sent to"}}]}]},
                {if: "in a test", then: [on("light.sent")]},
                {repeat: {for_each: ["in a list"], sequence: [{event: "sent.event", event_data: {a: "sent too"}}]}},
                {wait_for_trigger: [{trigger: "state", entity_id: "in.a_wait"}]},
            ],
        });
        for (const x of ["in/a/trigger", "in a condition", "in a variable", "in an option's condition", "in a test", "in a list", "in.a_wait"])
            expect(text).toContain(x);
        for (const x of ["named in", "sent", "0x000fff0000001234"]) expect(text).not.toContain(x);
    });
});

describe("the entities an automation names", () => {
    it("are in its triggers, conditions, templates and targets, not its services, its name or a template's own words", () => {
        expect(
            entitiesNamed({
                alias: "light.alias",
                triggers: [{trigger: "state", entity_id: "light.hall"}],
                conditions: "{{ states.input_boolean.guests.state == 'on' and is_state('sun.sun', 'below_horizon') and trigger.to_state.state == 'off' }}",
                actions: [
                    {action: "light.turn_on", target: {entity_id: "{{ repeat.item }}"}, data: {x: "{{ this.entity_id }}{{ x[0].attr.y }}{{ f().g.h }}"}},
                    {service: "script.goodnight"},
                ],
            }).sort(),
        ).toEqual(["input_boolean.guests", "light.hall", "sun.sun"]);
        // a variable's own fields are no entity, unless it is called what a domain is
        const variables = {evt: "{{ trigger.payload_json }}", light: "{{ x }}"};
        expect(entitiesNamed({variables, conditions: "{{ evt.get('button') == 'a' and evt.ieee and light.hall }}"})).toEqual(["light.hall"]);
    });
});

describe("what a target comes to", () => {
    const config = {
        variables: {lamp: "light.lamp", both: ["light.a", "light.b"], load: "{{ trigger.entity_id }}", map: {"light.hall": "light.lamp"}, loop: "{{ loop }}"},
        actions: [{variables: {lamp: "light.other"}}, {repeat: {for_each: "{{ both }}", sequence: []}}],
    };
    const of = (x: unknown) => entitiesOf(x, config, ["light.hall"]);

    it("is what it names, or may come to", () => {
        expect(of("light.x")).toEqual(["light.x"]);
        expect(of("light.x, light.y")).toEqual(["light.x", "light.y"]);
        expect(of(["light.x", "{{ both }}"])).toEqual(["light.x", "light.a", "light.b"]);
        expect(of("{{ trigger.entity_id }}")).toEqual(["light.hall"]);
        expect(of("{{- load -}}")).toEqual(["light.hall"]);
        expect(of("{{ repeat.item }}")).toEqual(["light.a", "light.b"]);
        // a variable set twice may be either
        expect(of("{{ lamp }}")).toEqual(["light.lamp", "light.other"]);
        expect(of("{{ ['light.a', \"light.b\"] | select('is_state', 'off') | list }}")).toEqual(["light.a", "light.b"]);
        expect(of("{{ both | reject('is_state', 'on') | list }}")).toEqual(["light.a", "light.b"]);
    });

    it("can't be read when it is worked out, or comes from nowhere", () => {
        for (const x of [
            undefined,
            [],
            5,
            "all",
            "{{ nothing }}",
            "{{ map }}",
            "{{ map[trigger.entity_id] }}",
            "{{ trigger.entity_id ~ '_2' }}",
            "{{ trigger.entity_id | replace('hall', 'lamp') }}",
            "{{ both | map('replace', 'a', 'b') | list }}",
            "{{ 'light.lamp' if is_state('light.hall', 'off') else 'light.hall' }}",
            "{{ ['light.' ~ room] }}",
            "{% if x %}light.a{% endif %}",
            "light.{{ room }}",
            "{{ lamp }}{{ lamp }}",
            "{{ loop }}",
            ["light.x", "{{ nothing }}"],
        ])
            expect(of(x), JSON.stringify(x)).toBeUndefined();
    });
});
