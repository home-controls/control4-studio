// The live store (src/server/live.ts) against a fake Home Assistant: it reads once, serves from memory, follows
// state changes and automation reloads, reconnects, sets a device's own settings, and reads an automation's runs.
import fs from "node:fs";
import path from "node:path";

import {afterEach, describe, expect, it, vi} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {OFFLINE} from "../src/model/device-health";
import {listDevices} from "../src/server/inventory";
import {type LiveDeps, type LiveEvent, liveStore, type Socket} from "../src/server/live";
import {recentRuns} from "../src/server/runs";
import {setDeviceSetting} from "../src/server/store";

const ep = {rest: "http://ha/api", ws: "ws://ha/websocket", token: "t"};
const DEVICE = "d".repeat(32);
const IEEE = "0x000fff0000000abc";
const REMOTE = "e".repeat(32);
const REMOTE_IEEE = "0x000fff0000000def";

/**
 * A fake Home Assistant: answers the commands the store sends, and can fire events. With `remote`, it has an SR260 too;
 * with `others`, a written-out automation that hears the hall keypad's holds, and one Home Assistant won't give; with
 * `alert`, an LED alert on the keypad.
 */
function fakeHa(o: {remote?: boolean; others?: boolean; alert?: boolean} = {}) {
    const configs: Record<string, unknown> = {
        c4_hall: {id: "c4_hall", alias: "Hall", use_blueprint: {path: "control4/c4_device.yaml", input: {c4_device: DEVICE, b1_mode: "on"}}},
        other: {id: "other", alias: "Other", triggers: []},
        ...(o.alert
            ? {
                  "1700000000001": {
                      id: "1700000000001",
                      alias: "Garage open",
                      use_blueprint: {path: "control4-z2m/c4_kp_led_notify.yaml", input: {keypads: [DEVICE], watch_entities: ["binary_sensor.garage"]}},
                  },
              }
            : {}),
        ...(o.others
            ? {
                  hall_hold: {
                      id: "hall_hold",
                      alias: "Hall hold",
                      triggers: [{trigger: "mqtt", topic: "control4/event"}],
                      conditions: [
                          {
                              condition: "template",
                              value_template: `{{ trigger.payload_json.ieee == '${IEEE}' and trigger.payload_json.command == 'remote_button_long_press' }}`,
                          },
                      ],
                      actions: [],
                  },
              }
            : {}),
        ...(o.remote
            ? {
                  c4_remote_den: {
                      id: "c4_remote_den",
                      alias: "Den remote",
                      use_blueprint: {path: "control4/c4_remote.yaml", input: {remote: REMOTE, preset: "roku"}},
                  },
                  den_screen: {id: "den_screen", alias: "Den screen", use_blueprint: {path: "control4/c4_sr260_screen.yaml", input: {remote: REMOTE}}},
              }
            : {}),
    };
    const states: Record<string, unknown>[] = [
        {entity_id: "automation.hall", state: "on", attributes: {id: "c4_hall", friendly_name: "Hall"}},
        {entity_id: "automation.other", state: "on", attributes: {id: "other"}},
        {entity_id: "light.hall", state: "off", attributes: {friendly_name: "Hall light"}},
        ...(o.alert ? [{entity_id: "automation.garage_open", state: "on", attributes: {id: "1700000000001", friendly_name: "Garage open"}}] : []),
        ...(o.others
            ? [
                  {entity_id: "automation.hall_hold", state: "on", attributes: {id: "hall_hold", friendly_name: "Hall hold"}},
                  {entity_id: "automation.unreadable", state: "on", attributes: {id: "unreadable", friendly_name: "Unreadable"}},
              ]
            : []),
        ...(o.remote
            ? [
                  {entity_id: "automation.c4_remote_den", state: "on", attributes: {id: "c4_remote_den", friendly_name: "Den remote"}},
                  {entity_id: "automation.den_screen", state: "off", attributes: {id: "den_screen", friendly_name: "Den screen"}},
              ]
            : []),
    ];
    /** The automations HA's search finds for each blueprint. */
    const related: Record<string, string[]> = {
        "control4/c4_device.yaml": ["automation.hall"],
        ...(o.alert ? {"control4-z2m/c4_kp_led_notify.yaml": ["automation.garage_open"]} : {}),
        ...(o.remote ? {"control4/c4_remote.yaml": ["automation.c4_remote_den"], "control4/c4_sr260_screen.yaml": ["automation.den_screen"]} : {}),
    };
    let socket: (Socket & {sent: Record<string, unknown>[]}) | undefined;
    const subs = new Map<string, number>();
    const mqttSubs = new Map<string, number>();
    const published: Record<string, unknown>[] = [];
    const calls: string[] = [];
    /** Every service call in full: its domain, service, data and target. */
    const services: Record<string, unknown>[] = [];
    /** A service call Home Assistant refuses, with this message, when set. */
    let refuse: string | undefined;
    const configReads: string[] = [];
    /** The traces Home Assistant has, as trace/get gives each; trace/list gives their short form. */
    const traces: Record<string, unknown>[] = [];
    /** Runs trace/list still names that trace/get no longer finds: a newer run replaced them in between. */
    const replaced = new Set<string>();
    /** Why Home Assistant refuses trace/list, when set. */
    let noTraces: string | undefined;
    let z2mAnswer: "ok" | "error" | "silent" = "ok";
    const send = (msg: unknown) => queueMicrotask(() => socket?.onmessage?.({data: JSON.stringify(msg)}));
    const mqtt = (topic: string, payload: unknown) => {
        for (const [filter, id] of mqttSubs) {
            const re = new RegExp(`^${filter.replace("+", "[^/]+")}$`);
            if (re.test(topic)) send({type: "event", id, event: {topic, payload: JSON.stringify(payload), qos: 0, retain: false}});
        }
    };
    let restCalls: string[] = [];
    const answer = (msg: Record<string, unknown>) => {
        const reply = (result: unknown) =>
            queueMicrotask(() => socket?.onmessage?.({data: JSON.stringify({type: "result", id: msg.id, success: true, result})}));
        switch (msg.type) {
            case "auth":
                return queueMicrotask(() => socket?.onmessage?.({data: JSON.stringify({type: "auth_ok", ha_version: "2026.12.1"})}));
            case "subscribe_events":
                subs.set(String(msg.event_type), Number(msg.id));
                return reply(null);
            case "config/device_registry/list":
                return reply([
                    {
                        id: DEVICE,
                        name: "Hall keypad",
                        name_by_user: null,
                        model: "x",
                        model_id: "C4-KP6-Z",
                        manufacturer: "Control4",
                        area_id: null,
                        identifiers: [],
                    },
                    ...(o.remote
                        ? [
                              {
                                  id: REMOTE,
                                  name: "Den remote",
                                  name_by_user: null,
                                  model: "x",
                                  model_id: "C4-SR260",
                                  manufacturer: "Control4",
                                  area_id: null,
                                  identifiers: [["mqtt", `zigbee2mqtt_${REMOTE_IEEE}`]],
                              },
                          ]
                        : []),
                ]);
            case "config/area_registry/list":
                return reply([]);
            case "config/entity_registry/list":
                return reply([
                    {
                        entity_id: "event.hall_keypad_control4_events",
                        device_id: DEVICE,
                        unique_id: `${IEEE}_control4_event`,
                        platform: "mqtt",
                        disabled_by: null,
                    },
                    // a load of the device's own, and a setting Zigbee2MQTT exposes as a switch
                    {entity_id: "light.hall_own", device_id: DEVICE, unique_id: `${IEEE}_light`, platform: "mqtt", disabled_by: null, entity_category: null},
                    {
                        entity_id: "switch.hall_setting",
                        device_id: DEVICE,
                        unique_id: `${IEEE}_setting`,
                        platform: "mqtt",
                        disabled_by: null,
                        entity_category: "config",
                    },
                    ...(o.remote
                        ? [
                              {
                                  entity_id: "event.den_remote_control4_events",
                                  device_id: REMOTE,
                                  unique_id: `${REMOTE_IEEE}_control4_event`,
                                  platform: "mqtt",
                                  disabled_by: null,
                              },
                          ]
                        : []),
                ]);
            case "mqtt/subscribe":
                mqttSubs.set(String(msg.topic), Number(msg.id));
                reply(null);
                if (msg.topic === "+/bridge/info")
                    mqtt("zigbee2mqtt/bridge/info", {
                        config: {devices: {[IEEE]: {friendly_name: "Hall keypad", button_layout: "1, 3, 5", button_numbering: "fitted"}}},
                    });
                return;
            case "unsubscribe_events":
                for (const [t, id] of mqttSubs) if (id === msg.subscription) mqttSubs.delete(t);
                return reply(null);
            case "blueprint/save":
                calls.push(`blueprint/save ${msg.path} ${String(msg.yaml).length}${"source_url" in msg ? ` from ${msg.source_url}` : ""}`);
                return reply(null);
            case "call_service": {
                calls.push(`${msg.domain}.${msg.service}${msg.target ? ` ${JSON.stringify(msg.target)}` : ""}`);
                services.push({domain: msg.domain, service: msg.service, service_data: msg.service_data, target: msg.target});
                if (refuse)
                    return queueMicrotask(() =>
                        socket?.onmessage?.({
                            data: JSON.stringify({type: "result", id: msg.id, success: false, error: {code: "service_validation_error", message: refuse}}),
                        }),
                    );
                reply({});
                // a device's setting: the device reports its new value a moment later, as Zigbee2MQTT's entities do
                const target = (msg.target as {entity_id?: string} | undefined)?.entity_id;
                const sd = msg.service_data as {option?: string; value?: number};
                const reported = {turn_on: "on", turn_off: "off", select_option: sd.option, set_value: sd.value === undefined ? undefined : String(sd.value)}[
                    String(msg.service)
                ];
                if (target && /^(switch|select|number)\./.test(target) && reported !== undefined)
                    setTimeout(() => fire("state_changed", {entity_id: target, new_state: {entity_id: target, state: reported, attributes: {}}}), 20);
                const data = msg.service_data as {topic?: string; payload?: string};
                if (msg.domain === "mqtt" && data.topic?.endsWith("/bridge/request/device/options")) {
                    const req = JSON.parse(String(data.payload));
                    published.push(req);
                    const base = data.topic.slice(0, -"/bridge/request/device/options".length);
                    if (z2mAnswer !== "silent")
                        mqtt(`${base}/bridge/response/device/options`, {
                            status: z2mAnswer,
                            transaction: req.transaction,
                            ...(z2mAnswer === "error" ? {error: "nope"} : {}),
                        });
                }
                return;
            }
            case "get_states":
                return reply(states);
            case "blueprint/list":
                return reply({
                    "control4/c4_device.yaml": {},
                    "other.yaml": {},
                    ...(o.alert ? {"control4-z2m/c4_kp_led_notify.yaml": {}} : {}),
                    ...(o.remote ? {"control4/c4_remote.yaml": {}, "control4/c4_sr260_screen.yaml": {}} : {}),
                });
            case "search/related":
                return reply({automation: related[String(msg.item_id)] ?? []});
            case "trace/list":
                if (noTraces)
                    return queueMicrotask(() =>
                        socket?.onmessage?.({
                            data: JSON.stringify({type: "result", id: msg.id, success: false, error: {code: "unauthorized", message: noTraces}}),
                        }),
                    );
                return reply(traces.filter((t) => t.item_id === msg.item_id).map(({trace: _steps, ...short}) => short));
            case "trace/get": {
                const found = replaced.has(String(msg.run_id)) ? undefined : traces.find((t) => t.item_id === msg.item_id && t.run_id === msg.run_id);
                if (found) return reply(found);
                return queueMicrotask(() =>
                    socket?.onmessage?.({
                        data: JSON.stringify({type: "result", id: msg.id, success: false, error: {code: "not_found", message: "The trace could not be found"}}),
                    }),
                );
            }
            case "automation/config": {
                configReads.push(String(msg.entity_id));
                const id = (states.find((x) => x.entity_id === msg.entity_id)?.attributes as {id?: string} | undefined)?.id;
                if (id && id in configs) return reply({config: configs[id]});
                return queueMicrotask(() =>
                    socket?.onmessage?.({
                        data: JSON.stringify({type: "result", id: msg.id, success: false, error: {code: "not_found", message: "Entity not found"}}),
                    }),
                );
            }
        }
    };
    const deps: LiveDeps = {
        connect() {
            const s: Socket & {sent: Record<string, unknown>[]} = {
                sent: [],
                send(data: string) {
                    const msg = JSON.parse(data);
                    s.sent.push(msg);
                    answer(msg);
                },
                close() {
                    queueMicrotask(() => s.onclose?.());
                },
                onopen: null,
                onmessage: null,
                onclose: null,
                onerror: null,
            };
            socket = s;
            queueMicrotask(() => s.onmessage?.({data: JSON.stringify({type: "auth_required"})}));
            return s;
        },
        fetch: (async (url: string, init?: RequestInit) => {
            const id = decodeURIComponent(String(url).split("/").pop() ?? "");
            restCalls.push(`${init?.method ?? "GET"} ${id}`);
            if (init?.method === "POST") {
                configs[id] = JSON.parse(String(init.body));
                return new Response("{}", {status: 200});
            }
            if (init?.method === "DELETE") {
                if (!(id in configs)) return new Response('{"message": "Resource not found"}', {status: 400});
                delete configs[id];
                return new Response("{}", {status: 200});
            }
            return id in configs ? new Response(JSON.stringify(configs[id])) : new Response("{}", {status: 404});
        }) as typeof fetch,
        log: () => {},
    };
    const fire = (eventType: string, data: Record<string, unknown>) =>
        socket?.onmessage?.({data: JSON.stringify({type: "event", id: subs.get(eventType), event: {event_type: eventType, data}})});
    return {
        deps,
        configs,
        related,
        fire,
        published,
        calls,
        services,
        set refuse(message: string | undefined) {
            refuse = message;
        },
        configReads,
        traces,
        replaced,
        set noTraces(message: string | undefined) {
            noTraces = message;
        },
        get mqttTopics() {
            return [...mqttSubs.keys()];
        },
        set z2mAnswer(v: "ok" | "error" | "silent") {
            z2mAnswer = v;
        },
        get socket() {
            return socket;
        },
        get restCalls() {
            return restCalls;
        },
        resetRest() {
            restCalls = [];
        },
    };
}

afterEach(() => vi.useRealTimers());

describe("the live store", () => {
    it("reads the c4_device automations HA's search finds, not every automation", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        const snap = await store.snapshot();
        expect(snap.automations.map((a) => a.id)).toEqual(["c4_hall"]);
        expect(snap.automationIds.sort()).toEqual(["c4_hall", "other"]);
        expect(ha.restCalls).toEqual(["GET c4_hall"]);
        store.close();
    });

    it("reads the automations of c4_remote and of the older remote blueprints HA's search finds, apart from c4_device's", async () => {
        const ha = fakeHa({remote: true});
        const store = liveStore(ep, ha.deps);
        const snap = await store.snapshot();
        expect(snap.automations.map((a) => a.id)).toEqual(["c4_hall"]);
        expect(snap.remoteAutomations.map((a) => [a.id, a.blueprint, a.enabled])).toEqual([
            ["c4_remote_den", "c4_remote", true],
            ["den_screen", "c4_sr260_screen", false],
        ]);
        expect(store.heldConfig?.("c4_remote_den")).toEqual(ha.configs.c4_remote_den);
        expect(await store.blueprintPath(snap, "c4_remote")).toBe("control4/c4_remote.yaml");
        expect(await store.blueprintPath(snap)).toBe("control4/c4_device.yaml");
        // with no c4_remote automation yet, where Home Assistant has the blueprint
        expect(await store.blueprintPath({...snap, remoteAutomations: []}, "c4_remote")).toBe("control4/c4_remote.yaml");
        store.close();
    });

    it("reads the LED alerts, c4_kp_led_notify's automations HA's search finds, apart from the devices' own", async () => {
        const ha = fakeHa({alert: true});
        const store = liveStore(ep, ha.deps);
        const snap = await store.snapshot();
        expect(snap.automations.map((a) => a.id)).toEqual(["c4_hall"]);
        expect(snap.ledAlerts.map((a) => [a.id, a.alias, a.enabled, a.inputs.keypads])).toEqual([["1700000000001", "Garage open", true, [DEVICE]]]);
        // Studio's own, as c4_device's are: not among the other automations that use a device
        expect(snap.others.map((a) => a.entityId)).toEqual(["automation.other"]);
        expect(store.heldConfig?.("1700000000001")).toEqual(ha.configs["1700000000001"]);
        expect(await store.blueprintPath(snap, "c4_kp_led_notify")).toBe("control4-z2m/c4_kp_led_notify.yaml");
        // with no alert yet, where Home Assistant has the blueprint
        expect(await store.blueprintPath({...snap, ledAlerts: []}, "c4_kp_led_notify")).toBe("control4-z2m/c4_kp_led_notify.yaml");
        store.close();
    });

    it("deletes an automation through HA's config API, and waits for the reload that drops it", async () => {
        const ha = fakeHa({alert: true});
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        const deleting = store.deleteAutomation?.("1700000000001");
        await vi.waitFor(() => expect(ha.restCalls).toContain("DELETE 1700000000001"));
        ha.fire("automation_reloaded", {});
        await deleting;
        expect("1700000000001" in ha.configs).toBe(false);
        await expect(store.deleteAutomation?.("1700000000001")).rejects.toThrow(/Home Assistant did not delete the automation: Resource not found/);
        store.close();
    });

    it("says the list changed when a remote automation turns on or off", async () => {
        const ha = fakeHa({remote: true});
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        ha.fire("state_changed", {
            entity_id: "automation.den_screen",
            old_state: {entity_id: "automation.den_screen", state: "off", attributes: {id: "den_screen"}},
            new_state: {entity_id: "automation.den_screen", state: "on", attributes: {id: "den_screen"}},
        });
        expect(events).toEqual([{kind: "inventory"}]);
        expect((await store.snapshot()).remoteAutomations.find((a) => a.id === "den_screen")?.enabled).toBe(true);
        store.close();
    });

    it("serves later reads from memory, sending Home Assistant nothing", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        const sent = ha.socket?.sent.length;
        ha.resetRest();
        await store.snapshot();
        await store.snapshot();
        expect(ha.socket?.sent.length).toBe(sent);
        expect(ha.restCalls).toEqual([]);
        store.close();
    });

    it("follows a state change, and tells pages in a batch", async () => {
        vi.useFakeTimers();
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await vi.waitFor(() => store.snapshot());
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        ha.fire("state_changed", {entity_id: "light.hall", new_state: {entity_id: "light.hall", state: "on", attributes: {brightness: 120}}});
        ha.fire("state_changed", {entity_id: "sensor.noise", new_state: {entity_id: "sensor.noise", state: "3", attributes: {}}});
        expect((await store.snapshot()).states["light.hall"].state).toBe("on");
        expect(events).toEqual([]);
        await vi.advanceTimersByTimeAsync(300);
        expect(events).toEqual([{kind: "states", states: {"light.hall": {state: "on", brightness: 120}}, list: false}]);
        store.close();
    });

    it("reads the c4_device automations again after automations reload, and says the list changed", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        (ha.configs.c4_hall as {use_blueprint: {input: Record<string, unknown>}}).use_blueprint.input.b1_mode = "off";
        ha.fire("automation_reloaded", {});
        await vi.waitFor(async () => expect((await store.snapshot()).automations[0].inputs.b1_mode).toBe("off"));
        expect(events).toContainEqual({kind: "inventory"});
        store.close();
    });

    it("waits for the reload after a save, so the next read has the saved automation", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        const config = {id: "c4_hall", alias: "Hall", use_blueprint: {path: "control4/c4_device.yaml", input: {c4_device: DEVICE, b1_mode: "toggle"}}};
        const saving = store.save("c4_hall", config);
        await vi.waitFor(() => expect(ha.restCalls).toContain("POST c4_hall"));
        ha.fire("automation_reloaded", {});
        await saving;
        expect((await store.snapshot()).automations[0].inputs.b1_mode).toBe("toggle");
        store.close();
    });

    it("reconnects after the connection drops, and reads everything again", async () => {
        vi.useFakeTimers();
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await vi.waitFor(() => store.snapshot());
        const first = ha.socket;
        first?.close();
        await vi.advanceTimersByTimeAsync(1_100);
        expect(ha.socket).not.toBe(first);
        expect((await store.snapshot()).automations).toHaveLength(1);
        store.close();
    });

    it("says Home Assistant's version once connected, and warns when the connection drops (Report a problem keeps warnings)", async () => {
        vi.useFakeTimers();
        const ha = fakeHa();
        const warned: string[] = [];
        const store = liveStore(ep, {...ha.deps, warn: (line) => warned.push(line)});
        expect(store.haVersion?.()).toBeUndefined();
        await vi.waitFor(() => store.snapshot());
        expect(store.haVersion?.()).toBe("2026.12.1");
        ha.socket?.close();
        await vi.advanceTimersByTimeAsync(1_100);
        expect(warned).toEqual(["Control4 Studio: connection to Home Assistant lost; trying again in 1 s"]);
        store.close();
    });
});

describe("the other automations", () => {
    it("reads every automation that isn't c4_device's or a remote blueprint's, through automation/config, leaving out one HA won't give", async () => {
        const ha = fakeHa({remote: true, others: true});
        const store = liveStore(ep, ha.deps);
        const snap = await store.snapshot();
        expect(snap.others.map((a) => [a.id, a.entityId, a.alias, a.enabled])).toEqual([
            ["hall_hold", "automation.hall_hold", "Hall hold", true],
            ["other", "automation.other", "Other", true],
        ]);
        expect(snap.others[0].config).toEqual(ha.configs.hall_hold);
        // the c4_device and remote automations are read through the config API, not again here
        expect([...ha.configReads].sort()).toEqual(["automation.hall_hold", "automation.other", "automation.unreadable"]);
        store.close();
    });

    it("marks one made from another blueprint with the blueprint HA's search finds, as automation/config leaves it out", async () => {
        const ha = fakeHa({others: true});
        ha.related["other.yaml"] = ["automation.other"];
        const store = liveStore(ep, ha.deps);
        const snap = await store.snapshot();
        expect(snap.others.map((a) => [a.entityId, a.blueprintPath])).toEqual([
            ["automation.hall_hold", undefined],
            ["automation.other", "other.yaml"],
        ]);
        store.close();
    });

    it("says the list changed when another automation turns on or off, and holds it as off", async () => {
        const ha = fakeHa({others: true});
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        const old = {entity_id: "automation.hall_hold", state: "on", attributes: {id: "hall_hold"}};
        ha.fire("state_changed", {entity_id: "automation.hall_hold", old_state: old, new_state: {...old, state: "off"}});
        expect(events).toEqual([{kind: "inventory"}]);
        expect((await store.snapshot()).others.find((a) => a.id === "hall_hold")?.enabled).toBe(false);
        store.close();
    });
});

describe("the live store's configs", () => {
    it("holds each c4_device automation's stored config, as HA's config API gave it, for pages to hash", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        ha.resetRest();
        expect(store.heldConfig?.("c4_hall")).toEqual(ha.configs.c4_hall);
        expect(store.heldConfig?.("other")).toBeUndefined();
        expect(ha.restCalls).toEqual([]);
        store.close();
    });
});

describe("what the live store tells pages", () => {
    it("says the list changed only when a c4_device automation turns on or off, not each time any automation runs", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        const run = (entity: string, state: string, id: string) =>
            ha.fire("state_changed", {entity_id: entity, new_state: {entity_id: entity, state, attributes: {id, last_triggered: String(Math.random())}}});
        run("automation.other", "on", "other");
        run("automation.hall", "on", "c4_hall");
        expect(events).toEqual([]);
        run("automation.hall", "off", "c4_hall");
        expect(events).toEqual([{kind: "inventory"}]);
        expect((await store.snapshot()).automations[0].enabled).toBe(false);
        store.close();
    });

    it("marks a batch of states that touches an entity a c4_device automation names", async () => {
        vi.useFakeTimers();
        const ha = fakeHa();
        (ha.configs.c4_hall as {use_blueprint: {input: Record<string, unknown>}}).use_blueprint.input.b1_targets = ["light.hall"];
        const store = liveStore(ep, ha.deps);
        await vi.waitFor(() => store.snapshot());
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        ha.fire("state_changed", {entity_id: "light.hall", new_state: {entity_id: "light.hall", state: "on", attributes: {}}});
        await vi.advanceTimersByTimeAsync(300);
        ha.fire("state_changed", {entity_id: "light.porch", new_state: {entity_id: "light.porch", state: "on", attributes: {}}});
        await vi.advanceTimersByTimeAsync(300);
        expect(events.map((e) => e.kind === "states" && e.list)).toEqual([true, false]);
        store.close();
    });

    it("passes on a change to what an LED alert watches, whatever its domain, and marks it: the drawings show the alert", async () => {
        vi.useFakeTimers();
        const ha = fakeHa({alert: true});
        (ha.configs["1700000000001"] as {use_blueprint: {input: Record<string, unknown>}}).use_blueprint.input.watch_entities = ["sensor.washer"];
        const store = liveStore(ep, ha.deps);
        await vi.waitFor(() => store.snapshot());
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        ha.fire("state_changed", {entity_id: "sensor.washer", new_state: {entity_id: "sensor.washer", state: "done", attributes: {}}});
        // a sensor no alert watches is not passed on: a house has many, and they change all the time
        ha.fire("state_changed", {entity_id: "sensor.power", new_state: {entity_id: "sensor.power", state: "12", attributes: {}}});
        await vi.advanceTimersByTimeAsync(300);
        expect(events).toEqual([{kind: "states", states: {"sensor.washer": {state: "done"}}, list: true}]);
        store.close();
    });

    it("marks a batch that touches a Control4 device's own load, but not one of its settings", async () => {
        vi.useFakeTimers();
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await vi.waitFor(() => store.snapshot());
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        for (const entity_id of ["light.hall_own", "switch.hall_setting"]) {
            ha.fire("state_changed", {entity_id, new_state: {entity_id, state: "on", attributes: {}}});
            await vi.advanceTimersByTimeAsync(300);
        }
        expect(events.map((e) => e.kind === "states" && e.list)).toEqual([true, false]);
        store.close();
    });
});

describe("a device that goes offline, live", () => {
    /** The hall keypad's own entities, as Zigbee2MQTT made them: all of them go unavailable with it. */
    const OWN = ["light.hall_own", "switch.hall_setting"];
    const setUp = async () => {
        vi.useFakeTimers();
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await vi.waitFor(() => store.snapshot());
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        const change = (entity_id: string, state: string, attributes: Record<string, unknown> = {}) =>
            ha.fire("state_changed", {entity_id, new_state: {entity_id, state, attributes}});
        const lists = () => events.filter((e) => e.kind === "inventory").length;
        return {store, change, lists};
    };

    it("says the list changed once when every entity of a Control4 device goes unavailable, and once when they come back", async () => {
        const {store, change, lists} = await setUp();
        for (const e of OWN) change(e, "on");
        await vi.advanceTimersByTimeAsync(600);
        expect(lists()).toBe(0);
        expect(listDevices(await store.snapshot())[0].problems).not.toContain(OFFLINE);
        // Zigbee2MQTT gives the device up: Home Assistant makes each of its entities unavailable, one after the other
        for (const e of OWN) change(e, "unavailable");
        expect(lists()).toBe(0);
        await vi.advanceTimersByTimeAsync(600);
        expect(lists()).toBe(1);
        const offline = listDevices(await store.snapshot())[0];
        expect(offline.health.offline).toBe(true);
        expect(offline.problems).toContain(OFFLINE);
        // it is plugged in again
        for (const e of OWN) change(e, "off");
        await vi.advanceTimersByTimeAsync(600);
        expect(lists()).toBe(2);
        expect(listDevices(await store.snapshot())[0].problems).not.toContain(OFFLINE);
        store.close();
    });

    it("says nothing for presses, for when a device was last seen, or for one entity of several going unavailable", async () => {
        const {store, change, lists} = await setUp();
        for (const e of OWN) change(e, "on");
        for (let press = 0; press < 20; press++) {
            change("event.hall_keypad_control4_events", `2026-11-29T12:00:${String(press).padStart(2, "0")}.000+00:00`, {
                event_type: "remote_button_short_press",
            });
            change("sensor.hall_keypad_last_seen", `2026-11-29T12:00:${String(press).padStart(2, "0")}+00:00`, {device_class: "timestamp"});
        }
        change("light.hall_own", "unavailable");
        // a battery somewhere else in the house: looked at, and no Control4 device's
        change("sensor.phone_battery", "55", {device_class: "battery"});
        change("sensor.phone_battery", "54", {device_class: "battery"});
        await vi.advanceTimersByTimeAsync(2_000);
        expect(lists()).toBe(0);
        store.close();
    });
});

describe("presses, keycaps and the blueprint", () => {
    it("tells pages a button was pressed on a Control4 device, by its events entity, not its LED notifications", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        const fireEvent = (at: string, attributes: Record<string, unknown>) =>
            ha.fire("state_changed", {
                entity_id: "event.hall_keypad_control4_events",
                new_state: {entity_id: "event.hall_keypad_control4_events", state: at, attributes},
            });
        fireEvent("2026-11-28T10:00:00", {event_type: "initial_switch_press", button: "button_3", button_id: 2});
        fireEvent("2026-11-28T10:00:01", {event_type: "led_notification_end", button: "button_3"});
        fireEvent("2026-11-28T10:00:02", {event_type: "initial_switch_press", button: "bottom"});
        expect(events).toEqual([
            {kind: "press", device: DEVICE, button: 3, event: "initial_switch_press"},
            {kind: "press", device: DEVICE, button: 2, event: "initial_switch_press"},
        ]);
        store.close();
    });

    it("holds each Zigbee2MQTT device's options and its base topic, from bridge/info through HA's MQTT", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await vi.waitFor(async () => expect((await store.snapshot()).z2m[IEEE]).toBeDefined());
        expect((await store.snapshot()).z2m[IEEE]).toEqual({
            base: "zigbee2mqtt",
            options: {friendly_name: "Hall keypad", button_layout: "1, 3, 5", button_numbering: "fitted"},
        });
        store.close();
    });

    it("sets a device's options through Zigbee2MQTT's bridge request, and waits for its answer", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        await store.setDeviceOptions?.(IEEE, {button_layout: "1, 4", button_numbering: "fitted"});
        expect(ha.published).toEqual([{id: IEEE, options: {button_layout: "1, 4", button_numbering: "fitted"}, transaction: expect.stringMatching(/^c4s-/)}]);
        expect((await store.snapshot()).z2m[IEEE].options.button_layout).toBe("1, 4");
        expect(ha.mqttTopics).toEqual(["+/bridge/info", "+/+/bridge/info"]);
        ha.z2mAnswer = "error";
        await expect(store.setDeviceOptions?.(IEEE, {button_layout: "1, 2"})).rejects.toThrow(/refused the options: nope/);
        store.close();
    });

    it("tells pages a key was pressed on a remote, by its own name, only for the press", async () => {
        const ha = fakeHa({remote: true});
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        const fireEvent = (at: string, attributes: Record<string, unknown>) =>
            ha.fire("state_changed", {
                entity_id: "event.den_remote_control4_events",
                new_state: {entity_id: "event.den_remote_control4_events", state: at, attributes},
            });
        fireEvent("2026-11-29T10:00:00", {event_type: "remote_button_short_press", button: "reverse", button_id: 25});
        fireEvent("2026-11-29T10:00:01", {event_type: "remote_button_long_press", button: "reverse", button_id: 25});
        fireEvent("2026-11-29T10:00:02", {event_type: "remote_button_short_release", button: "reverse", button_id: 25});
        fireEvent("2026-11-29T10:00:03", {event_type: "remote_menu_select", list_id: 2, selected_index: 1, item: "Dinner"});
        // a remote's key 3 is no keypad's Button 3
        fireEvent("2026-11-29T10:00:04", {event_type: "remote_button_short_press", button: "digit_3", button_id: 40});
        expect(events).toEqual([
            {kind: "key", device: REMOTE, button: "reverse", event: "remote_button_short_press"},
            {kind: "key", device: REMOTE, button: "digit_3", event: "remote_button_short_press"},
        ]);
        store.close();
    });

    it("installs a blueprint through HA's blueprint API, then reloads automations", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        await store.installBlueprint?.("control4/c4_device.yaml", "blueprint: {}", "https://example/c4_device.yaml");
        expect(ha.calls).toEqual(["blueprint/save control4/c4_device.yaml 13 from https://example/c4_device.yaml", "automation.reload"]);
        // a copy put back names no source: Home Assistant keeps what the blueprint itself says
        ha.calls.length = 0;
        await store.installBlueprint?.("control4/c4_device.yaml", "blueprint: {}");
        expect(ha.calls).toEqual(["blueprint/save control4/c4_device.yaml 13", "automation.reload"]);
        store.close();
    });

    it("turns an automation off through automation.turn_off: it stays", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        await store.turnOffAutomation?.("automation.bedroom_remote_tv");
        expect(ha.calls).toEqual(['automation.turn_off {"entity_id":"automation.bedroom_remote_tv"}']);
        store.close();
    });
});

describe("a device's own settings, live", () => {
    it("sets one through the service its domain takes, aimed at that entity alone", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        await store.setSetting?.("select.hall_top_button_behaviour", "event_only");
        await store.setSetting?.("number.hall_on_transition", 1.5);
        await store.setSetting?.("switch.hall_setting", true);
        await store.setSetting?.("switch.hall_setting", false);
        expect(ha.services).toEqual([
            {domain: "select", service: "select_option", service_data: {option: "event_only"}, target: {entity_id: "select.hall_top_button_behaviour"}},
            {domain: "number", service: "set_value", service_data: {value: 1.5}, target: {entity_id: "number.hall_on_transition"}},
            {domain: "switch", service: "turn_on", service_data: {}, target: {entity_id: "switch.hall_setting"}},
            {domain: "switch", service: "turn_off", service_data: {}, target: {entity_id: "switch.hall_setting"}},
        ]);
        store.close();
    });

    it("sends nothing for a value its domain doesn't take, and passes Home Assistant's refusal on", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        await expect(store.setSetting?.("number.hall_on_transition", "fast")).rejects.toThrow(/doesn't set number.hall_on_transition/);
        await expect(store.setSetting?.("light.hall", true)).rejects.toThrow();
        expect(ha.services).toEqual([]);
        ha.refuse = "Option chartreuse is not valid for select.hall_led_top_on_color";
        await expect(store.setSetting?.("select.hall_led_top_on_color", "chartreuse")).rejects.toThrow(/Option chartreuse is not valid/);
        store.close();
    });

    it("tells pages when a number setting changes, as it does a switch or a select", async () => {
        vi.useFakeTimers();
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await vi.waitFor(() => store.snapshot());
        const events: LiveEvent[] = [];
        store.subscribe((e) => events.push(e));
        ha.fire("state_changed", {entity_id: "number.hall_on_transition", new_state: {entity_id: "number.hall_on_transition", state: "2", attributes: {}}});
        await vi.advanceTimersByTimeAsync(300);
        expect(events).toEqual([{kind: "states", states: {"number.hall_on_transition": {state: "2"}}, list: false}]);
        store.close();
    });

    it("answers a page's change once the device reports the new value", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        await store.snapshot();
        ha.fire("state_changed", {entity_id: "switch.hall_setting", new_state: {entity_id: "switch.hall_setting", state: "off", attributes: {}}});
        const catalogue = readCatalogue(fs.readFileSync(path.resolve(__dirname, "..", "blueprints", "c4_device.yaml"), "utf8"));
        const r = await setDeviceSetting(store, catalogue, DEVICE, {entity: "switch.hall_setting", value: true});
        expect(r).toEqual({ok: true, entity: "switch.hall_setting", state: "on", confirmed: true});
        expect(ha.calls).toEqual(['switch.turn_on {"entity_id":"switch.hall_setting"}']);
        store.close();
    });
});

describe("a device's runs, live", () => {
    /** A real trace (test/fixtures), as the hall keypad's automation's: its id, and when it started. */
    const trace = (name: string, runId: string, start: string, more: Record<string, unknown> = {}) => {
        const t = JSON.parse(fs.readFileSync(path.resolve(__dirname, "fixtures", `c4-device-trace-${name}.json`), "utf8"));
        return {...t, item_id: "c4_hall", run_id: runId, timestamp: {start, finish: start}, ...more};
    };
    const asked = (ha: ReturnType<typeof fakeHa>) => ha.socket?.sent.filter((m) => String(m.type).startsWith("trace/")).map(({id: _id, ...m}) => m);

    it("asks Home Assistant for the automation's traces, then for each one, as its own trace page does", async () => {
        const ha = fakeHa();
        ha.traces.push(trace("tap", "run-tap", "2026-11-25T04:00:03.844398+00:00"), trace("led", "run-led", "2026-11-25T04:00:04.711417+00:00"));
        const store = liveStore(ep, ha.deps);
        const runs = await store.runs?.("c4_hall");
        expect(asked(ha)).toEqual([
            {type: "trace/list", domain: "automation", item_id: "c4_hall"},
            {type: "trace/get", domain: "automation", item_id: "c4_hall", run_id: "run-led"},
            {type: "trace/get", domain: "automation", item_id: "c4_hall", run_id: "run-tap"},
        ]);
        expect(runs?.map((r) => [r.summary.run_id, Object.keys((r.trace as {trace: object}).trace).length > 0])).toEqual([
            ["run-led", true],
            ["run-tap", true],
        ]);
        store.close();
    });

    it("answers a device's runs newest first, each in words, with its automation for the links", async () => {
        const ha = fakeHa();
        ha.traces.push(
            trace("tap", "run-tap", "2026-11-25T04:00:03.844398+00:00"),
            trace("failed", "run-failed", "2026-11-25T04:00:04.187889+00:00"),
            trace("led", "run-led", "2026-11-25T04:00:04.711417+00:00"),
        );
        const store = liveStore(ep, ha.deps);
        const result = await recentRuns(store, await store.snapshot(), DEVICE);
        expect(result).toMatchObject({ok: true, automation: "c4_hall", kept: 5});
        expect(result.ok && result.runs.map((r) => [r.id, r.button, r.did, r.outcome])).toEqual([
            ["run-led", null, "LEDs", "did"],
            ["run-failed", 3, "Nothing", "nothing"],
            ["run-tap", 3, "Tap", "did"],
        ]);
        // what it acted on, by the names Home Assistant has (it has none for these two)
        expect(result.ok && result.runs[2].acts).toEqual([{what: "Turned off", on: ["light.one", "light.two"]}]);
        store.close();
    });

    it("leaves out what is not a run, and a run a newer one replaced since the list was read", async () => {
        const ha = fakeHa();
        ha.traces.push(
            trace("tap", "run-tap", "2026-11-25T04:00:03.844398+00:00"),
            // a trigger that looked at a change and did not start the automation: Home Assistant lists it, marked
            trace("failed", "run-not", "2026-11-25T04:00:04.187889+00:00", {not_triggered: true, script_execution: "not_triggered"}),
            trace("led", "run-gone", "2026-11-25T03:00:00.000000+00:00"),
        );
        ha.replaced.add("run-gone");
        const store = liveStore(ep, ha.deps);
        expect((await store.runs?.("c4_hall"))?.map((r) => r.summary.run_id)).toEqual(["run-tap"]);
        expect(asked(ha)?.map((m) => m.run_id)).toEqual([undefined, "run-tap", "run-gone"]);
        store.close();
    });

    it("reads no more than the newest 25 of an automation that keeps more", async () => {
        const ha = fakeHa();
        for (let i = 0; i < 30; i++) ha.traces.push(trace("failed", `run-${i}`, `2026-11-25T04:00:${String(i).padStart(2, "0")}.000000+00:00`));
        const store = liveStore(ep, ha.deps);
        const runs = await store.runs?.("c4_hall");
        expect(runs).toHaveLength(25);
        expect(runs?.[0].summary.run_id).toBe("run-29");
        expect(runs?.at(-1)?.summary.run_id).toBe("run-5");
        store.close();
    });

    it("says so when Home Assistant won't give the runs", async () => {
        const ha = fakeHa();
        ha.noTraces = "Unauthorized";
        const store = liveStore(ep, ha.deps);
        await expect(recentRuns(store, await store.snapshot(), DEVICE)).rejects.toThrow("Home Assistant didn't give this automation's runs: Unauthorized");
        store.close();
    });

    it("answers 404 for a device that isn't one, and asks Home Assistant nothing", async () => {
        const ha = fakeHa();
        const store = liveStore(ep, ha.deps);
        expect(await recentRuns(store, await store.snapshot(), "f".repeat(32))).toEqual({ok: false, status: 404, error: "No such Control4 device."});
        expect(asked(ha)).toEqual([]);
        store.close();
    });
});
