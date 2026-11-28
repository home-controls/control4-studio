// The live store (src/server/live.ts) against a fake Home Assistant: it reads once, serves from memory, follows
// state changes and automation reloads, and reconnects.
import {afterEach, describe, expect, it, vi} from "vitest";

import {type LiveDeps, type LiveEvent, liveStore, type Socket} from "../src/server/live";

const ep = {rest: "http://ha/api", ws: "ws://ha/websocket", token: "t"};
const DEVICE = "d".repeat(32);

/** A fake Home Assistant: answers the commands the store sends, and can fire events. */
function fakeHa() {
    const configs: Record<string, unknown> = {
        c4_hall: {id: "c4_hall", alias: "Hall", use_blueprint: {path: "control4/c4_device.yaml", input: {c4_device: DEVICE, b1_mode: "on"}}},
        other: {id: "other", alias: "Other", triggers: []},
    };
    const states: Record<string, unknown>[] = [
        {entity_id: "automation.hall", state: "on", attributes: {id: "c4_hall", friendly_name: "Hall"}},
        {entity_id: "automation.other", state: "on", attributes: {id: "other"}},
        {entity_id: "light.hall", state: "off", attributes: {friendly_name: "Hall light"}},
    ];
    let socket: (Socket & {sent: Record<string, unknown>[]}) | undefined;
    const subs = new Map<string, number>();
    let restCalls: string[] = [];
    const answer = (msg: Record<string, unknown>) => {
        const reply = (result: unknown) =>
            queueMicrotask(() => socket?.onmessage?.({data: JSON.stringify({type: "result", id: msg.id, success: true, result})}));
        switch (msg.type) {
            case "auth":
                return queueMicrotask(() => socket?.onmessage?.({data: JSON.stringify({type: "auth_ok"})}));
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
                ]);
            case "config/area_registry/list":
            case "config/entity_registry/list":
                return reply([]);
            case "get_states":
                return reply(states);
            case "blueprint/list":
                return reply({"control4/c4_device.yaml": {}, "other.yaml": {}});
            case "search/related":
                return reply({automation: ["automation.hall"]});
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
            return id in configs ? new Response(JSON.stringify(configs[id])) : new Response("{}", {status: 404});
        }) as typeof fetch,
        log: () => {},
    };
    const fire = (eventType: string, data: Record<string, unknown>) =>
        socket?.onmessage?.({data: JSON.stringify({type: "event", id: subs.get(eventType), event: {event_type: eventType, data}})});
    return {
        deps,
        configs,
        fire,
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
});
