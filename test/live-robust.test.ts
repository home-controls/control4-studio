// The live store (src/server/live.ts) when things go wrong or come in a rush: many automations changing at once, a
// message it can't read, a connection that goes quiet, a config Home Assistant fails to give, MQTT that isn't there.
import {afterEach, describe, expect, it, vi} from "vitest";

import {type LiveDeps, type LiveEvent, liveStore, type Socket} from "../src/server/live";
import {updater} from "../src/server/z2m-updater";

const ep = {rest: "http://ha/api", ws: "ws://ha/websocket", token: "t"};
const DEVICE = "d".repeat(32);
const IEEE = "0x000fff0000000abc";

type Msg = Record<string, unknown>;

/** A Home Assistant with one keypad and its automation, whose answers a test can hold, refuse or leave out. */
function house() {
    const sent: Msg[] = [];
    const warnings: string[] = [];
    const sockets: Socket[] = [];
    const states: Msg[] = [
        {entity_id: "automation.hall", state: "on", attributes: {id: "c4_hall", friendly_name: "Hall"}},
        {entity_id: "automation.other", state: "on", attributes: {id: "other"}},
    ];
    const h = {
        sent,
        warnings,
        sockets,
        states,
        input: {c4_device: DEVICE, b1_mode: "on"} as Msg,
        /** What the config API answers. */
        rest: 200,
        /** Whether Home Assistant answers anything at all. */
        quiet: false,
        /** Whether it has its MQTT integration. */
        mqtt: true,
        /** Holds automation/config answers (the other automations, read last) until released. */
        hold: undefined as (() => void)[] | undefined,
        entities: [{entity_id: "event.hall_events", device_id: DEVICE, unique_id: `${IEEE}_control4_event`, platform: "mqtt", disabled_by: null}] as Msg[],
        count: (type: string) => sent.filter((m) => m.type === type).length,
        say(msg: unknown) {
            sockets.at(-1)?.onmessage?.({data: JSON.stringify(msg)});
        },
        fire(event: string, data: Msg) {
            const id = sent.filter((m) => m.type === "subscribe_events" && m.event_type === event).at(-1)?.id;
            h.say({type: "event", id, event: {event_type: event, data}});
        },
        onMqtt(filter: string, topic: string, payload: string) {
            const id = sent.filter((m) => m.type === "mqtt/subscribe" && m.topic === filter).at(-1)?.id;
            h.say({type: "event", id, event: {topic, payload}});
        },
    };
    const results: Record<string, (m: Msg) => unknown> = {
        "config/device_registry/list": () => [
            {id: DEVICE, name: "Hall keypad", name_by_user: null, model: "x", model_id: "C4-KP6-Z", manufacturer: "Control4", area_id: null, identifiers: []},
        ],
        "config/area_registry/list": () => [],
        "config/entity_registry/list": () => h.entities,
        get_states: () => states,
        "blueprint/list": () => ({"control4/c4_device.yaml": {}}),
        "search/related": () => ({automation: ["automation.hall"]}),
        "automation/config": (m) => ({config: {id: String(m.entity_id), alias: "Other", triggers: []}}),
    };
    const deps: LiveDeps = {
        connect() {
            const s: Socket = {
                send(data) {
                    const m = JSON.parse(data) as Msg;
                    sent.push(m);
                    const say = (x: unknown) => queueMicrotask(() => s.onmessage?.({data: JSON.stringify(x)}));
                    if (h.quiet) return;
                    if (m.type === "auth") return say({type: "auth_ok", ha_version: "2026.12.1"});
                    if (m.type === "ping") return say({type: "pong", id: m.id});
                    if (m.type === "mqtt/subscribe" && !h.mqtt) return say({type: "result", id: m.id, success: false, error: {message: "Unknown command."}});
                    const answer = () => say({type: "result", id: m.id, success: true, result: results[String(m.type)]?.(m) ?? null});
                    if (m.type === "automation/config" && h.hold) h.hold.push(answer);
                    else answer();
                },
                close: () => queueMicrotask(() => s.onclose?.()),
                onopen: null,
                onmessage: null,
                onclose: null,
                onerror: null,
            };
            sockets.push(s);
            queueMicrotask(() => s.onmessage?.({data: JSON.stringify({type: "auth_required"})}));
            return s;
        },
        fetch: (async () =>
            h.rest === 200
                ? new Response(JSON.stringify({id: "c4_hall", alias: "Hall", use_blueprint: {path: "control4/c4_device.yaml", input: h.input}}))
                : new Response("{}", {status: h.rest})) as unknown as typeof fetch,
        log: () => {},
        warn: (line) => warnings.push(line),
    };
    return {h, deps};
}

const settled = () => new Promise((r) => setTimeout(r, 20));
const appears = (n: number) => ({entity_id: `automation.new_${n}`, new_state: {entity_id: `automation.new_${n}`, state: "on", attributes: {id: `new_${n}`}}});

afterEach(() => vi.useRealTimers());

describe("many automations changing at once", () => {
    it("reads them again once more, not once for each: Home Assistant starting brings every automation back", async () => {
        const {h, deps} = house();
        const store = liveStore(ep, deps);
        await store.ready();
        const before = h.count("blueprint/list");
        const told: LiveEvent[] = [];
        store.subscribe((e) => told.push(e));
        for (let n = 0; n < 50; n++) h.fire("state_changed", appears(n));
        await settled();
        // the one the first of them began, and one after it for all the rest
        expect(h.count("blueprint/list") - before).toBe(2);
        expect(told.filter((e) => e.kind === "inventory")).toHaveLength(2);
        expect((await store.snapshot()).others.map((a) => a.entityId)).toContain("automation.new_49");
        store.close();
    });

    it("answers a save with a read that began after it, not one already under way", async () => {
        const {h, deps} = house();
        const store = liveStore(ep, deps);
        await store.ready();
        // somebody else's reload: its read has begun, and waits for Home Assistant
        h.hold = [];
        h.fire("automation_reloaded", {});
        await settled();
        const saved = store.save("c4_hall", {use_blueprint: {path: "control4/c4_device.yaml", input: {}}});
        let done = false;
        void saved.then(() => {
            done = true;
        });
        await settled();
        h.input = {c4_device: DEVICE, b1_mode: "off"};
        h.fire("automation_reloaded", {});
        const held = h.hold;
        h.hold = undefined;
        for (const answer of held) answer();
        await saved;
        expect(done).toBe(true);
        expect((await store.snapshot()).automations[0].inputs.b1_mode).toBe("off");
        store.close();
    });

    it("keeps an automation turned off while they were being read as off", async () => {
        const {h, deps} = house();
        const store = liveStore(ep, deps);
        await store.ready();
        h.fire("automation_reloaded", {});
        // Home Assistant is still being asked for the others when this comes
        await Promise.resolve();
        h.sockets[0].send = ((send) => (data: string) => {
            send.call(h.sockets[0], data);
            if (JSON.parse(data).type === "automation/config")
                h.fire("state_changed", {
                    entity_id: "automation.hall",
                    new_state: {entity_id: "automation.hall", state: "off", attributes: {id: "c4_hall", friendly_name: "Hall"}},
                });
        })(h.sockets[0].send);
        await settled();
        expect((await store.snapshot()).automations[0].enabled).toBe(false);
        store.close();
    });

    it("keeps a device's automation when Home Assistant fails to give its config, so a save can't make a second one", async () => {
        const {h, deps} = house();
        const store = liveStore(ep, deps);
        await store.ready();
        h.rest = 502;
        h.fire("automation_reloaded", {});
        await settled();
        expect((await store.snapshot()).automations.map((a) => a.id)).toEqual(["c4_hall"]);
        expect(h.warnings.join("\n")).toContain("HTTP 502");
        h.rest = 404;
        h.fire("automation_reloaded", {});
        await settled();
        expect((await store.snapshot()).automations).toEqual([]);
        store.close();
    });
});

describe("a message that can't be read", () => {
    it("is a warning, not the end of the add-on: a unique id that is a number, a bridge/info that is null", async () => {
        const {h, deps} = house();
        h.entities.push({entity_id: "event.doorbell", device_id: "x", unique_id: 1234, platform: "bell", disabled_by: null});
        const store = liveStore(ep, deps);
        await store.ready();
        expect(() =>
            h.fire("state_changed", {entity_id: "event.doorbell", new_state: {entity_id: "event.doorbell", state: "2026-01-01", attributes: {}}}),
        ).not.toThrow();
        expect(() => h.onMqtt("+/bridge/info", "zigbee2mqtt/bridge/info", "null")).not.toThrow();
        expect(() => h.sockets[0].onmessage?.({data: "not json"})).not.toThrow();
        expect(h.warnings).toHaveLength(1);
        store.close();
    });
});

describe("a connection that goes quiet", () => {
    it("is given up and made again: Home Assistant stops answering without closing it", async () => {
        vi.useFakeTimers();
        const {h, deps} = house();
        const store = liveStore(ep, deps);
        await vi.advanceTimersByTimeAsync(100);
        await store.ready();
        await vi.advanceTimersByTimeAsync(300_000);
        expect(h.sockets).toHaveLength(1);
        h.quiet = true;
        await vi.advanceTimersByTimeAsync(60_500);
        h.quiet = false;
        await vi.advanceTimersByTimeAsync(5_000);
        expect(h.sockets).toHaveLength(2);
        await store.ready();
        store.close();
        await vi.advanceTimersByTimeAsync(300_000);
        expect(h.sockets).toHaveLength(2);
    });
});

describe("MQTT", () => {
    it("reads the options of a Zigbee2MQTT whose base topic has two levels", async () => {
        const {h, deps} = house();
        const store = liveStore(ep, deps);
        await store.ready();
        h.onMqtt("+/+/bridge/info", "zigbee/floor1/bridge/info", JSON.stringify({config: {devices: {[IEEE]: {button_layout: "1, 3, 5"}}}}));
        expect((await store.snapshot()).z2m[IEEE]).toEqual({base: "zigbee/floor1", options: {button_layout: "1, 3, 5"}});
        store.close();
    });

    it("forgets a subscription Home Assistant refused, so asking again and again doesn't pile them up", async () => {
        const {h, deps} = house();
        h.mqtt = false;
        const store = liveStore(ep, deps);
        await store.ready();
        const link = store.mqtt as NonNullable<typeof store.mqtt>;
        const page = updater(link, {list: async () => [], download: async () => Promise.reject(new Error("no"))});
        for (let i = 0; i < 5; i++) expect((await page.overview()).mqttError).toBe("Unknown command.");
        const before = h.count("mqtt/subscribe");
        h.mqtt = true;
        h.sockets[0].close();
        await new Promise((r) => setTimeout(r, 1_200));
        await store.ready();
        // Studio's own two, for the options: none of the five that failed
        expect(h.count("mqtt/subscribe") - before).toBe(2);
        store.close();
    });

    it("hears each instance once after the page's watch failed half way and was made again", async () => {
        const heard = new Set<object>();
        let fail = true;
        const page = updater(
            {
                async subscribe(topic) {
                    if (topic === "control4/status/#" && fail) throw new Error("not now");
                    const one = {topic};
                    heard.add(one);
                    return () => heard.delete(one);
                },
                publish: async () => {},
            },
            {list: async () => [], download: async () => Promise.reject(new Error("no"))},
        );
        await page.overview();
        expect(heard.size).toBe(0);
        fail = false;
        await page.overview();
        expect(heard.size).toBe(3);
    });
});
