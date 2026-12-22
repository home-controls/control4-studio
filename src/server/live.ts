/**
 * Home Assistant, live: one WebSocket connection kept open, with the registries and every entity's state held in
 * memory and kept current from HA's events, and the configs of the automations that use the c4_device blueprint, a
 * remote blueprint (c4_remote, or the older ones) or c4_kp_led_notify (the LED alerts), found with HA's search. Every
 * other automation's config is read too, over the same WebSocket, for where else a device's buttons or LEDs are
 * handled. Every read is then served from memory.
 *
 * - `state_changed` updates a state; the add-on passes light and switch changes on to open pages (subscribe), and
 *   says the list changed when a Control4 device goes offline or comes back, or a remote's battery reports another level.
 * - `automation_reloaded` (after any automation is saved or reloaded) reads those automations again. One read runs at a
 *   time, and whatever asks meanwhile shares the next: a reload, or Home Assistant starting, changes many at once.
 * - A registry's `*_registry_updated` reads that registry again.
 * - A dropped connection reconnects, with a growing pause, and reads everything again. One that goes quiet without
 *   closing is found by a ping every 30 s, and counts as dropped.
 * - A message that can't be read is a warning: one odd state or MQTT payload never ends the add-on.
 */

import {settingService} from "../model/device-settings";
import {buttonOfEvent} from "../model/keycaps";
import {isLedAlertPath} from "../model/led-alert";
import type {EntityState} from "../model/led-preview";
import type {OtherAutomation} from "../model/other-automations";
import {remoteProfileOf} from "../model/profiles";
import type {StoredRun, TraceSummary} from "../model/run-view";
import type {HaEndpoint} from "./ha";
import {healthMarks, mayChangeHealth} from "./health";
import {
    type AreaEntry,
    type C4Automation,
    control4OwnLoads,
    type DeviceEntry,
    type EntityEntry,
    type HaSnapshot,
    isC4DevicePath,
    type RemoteAutomation,
    remoteBlueprintOf,
} from "./inventory";
import type {StoredConfig} from "./save";
import {logWarning} from "./server-log";
import type {Store} from "./store";

/** What the live store tells open pages. */
export type LiveEvent =
    /**
     * Entities whose state changed: their new state, and a light's brightness. `list` says whether any of them is one a
     * c4_device automation or an LED alert names, or a Control4 device's own load, so the device list's drawings and live
     * state change.
     */
    | {kind: "states"; states: Record<string, {state: string; brightness?: number} | null>; list: boolean}
    /** The set of devices, their automations, their Zigbee2MQTT options or a device's health changed: read the list again. */
    | {kind: "inventory"}
    /** A button was pressed on a Control4 device: its device id and Button number, as its events entity said. */
    | {kind: "press"; device: string; button: number; event: string}
    /** A key was pressed on a remote: its device id and the key, by the remote's own name for it (control4-z2m's button). */
    | {kind: "key"; device: string; button: string; event: string}
    /** A Zigbee2MQTT instance or a control4-z2m update changed: read api/z2m again. */
    | {kind: "z2m"};

/** The WebSocket the store talks through (the global WebSocket, or a fake in the tests). */
export interface Socket {
    send(data: string): void;
    close(): void;
    onopen: (() => void) | null;
    onmessage: ((ev: {data: unknown}) => void) | null;
    onclose: (() => void) | null;
    onerror: (() => void) | null;
}

/** What the store needs from the outside world. */
export interface LiveDeps {
    connect(url: string): Socket;
    fetch: typeof fetch;
    log(line: string): void;
    /** A warning: what went wrong (Report a problem keeps them, server-log.ts). Without one, warnings go to `log`. */
    warn?(line: string): void;
}

/** A live store, and its events. */
export interface LiveStore extends Store {
    subscribe(fn: (e: LiveEvent) => void): () => void;
    /** Resolves once everything has been read (again, after a reconnect). */
    ready(): Promise<void>;
    close(): void;
}

/** The entity domains whose changes open pages are told about: what targets, scenes and LED watches name, and a device's own settings. */
const PUSHED = /^(light|switch|fan|input_boolean|media_player|humidifier|siren|remote|cover|lock|climate|binary_sensor|select|number|scene|script)\./;
/** How long a read waits for Home Assistant before it gives up. */
const READY_TIMEOUT = 20_000;
/** How long one request to Home Assistant's REST API may take; a save waits for Home Assistant to reload the automation. */
const REST_TIMEOUT = 30_000;
/** How often Home Assistant is pinged. Nothing heard from it between two pings, and the connection is given up. */
const PING_EVERY = 30_000;
/** How many of an automation's runs are read at most: Home Assistant keeps 5 unless the automation asks for more. */
const MAX_RUNS = 25;
/** State changes are passed on to pages in batches, at most this often. */
const PUSH_EVERY = 250;
/** How long after an entity goes unavailable or comes back the devices' health is looked at: a device's entities all go together. */
const HEALTH_AFTER = 500;

const defaultDeps: LiveDeps = {
    connect: (url) => new WebSocket(url) as unknown as Socket,
    fetch: (...a) => fetch(...a),
    log: (line) => console.log(line),
    warn: logWarning,
};

/** A live store over `ep`. It connects at once. */
export function liveStore(ep: HaEndpoint, deps: LiveDeps = defaultDeps): LiveStore {
    let snap: HaSnapshot = {
        devices: [],
        areas: [],
        entities: [],
        states: {},
        automations: [],
        remoteAutomations: [],
        ledAlerts: [],
        automationIds: [],
        others: [],
        z2m: {},
    };
    const warn = deps.warn ?? deps.log;
    /** Home Assistant's version, as it says when Studio connects. */
    let haVersion: string | undefined;
    /** Where Home Assistant has the c4_device blueprint, where it has c4_remote, and where c4_kp_led_notify. */
    let blueprintPaths: string[] = [];
    let remotePaths: string[] = [];
    let alertPaths: string[] = [];
    /** The c4_device, remote and LED alert automations' stored configs, by id, as HA's config API last gave them. */
    let held = new Map<string, StoredConfig>();
    /** Every entity id a c4_device automation names (targets, watches, Scenes, actions), a remote's, or an LED alert's. */
    let referenced = new Set<string>();
    /** Every entity id an LED alert names: a change to one is passed on whatever its domain, so the drawings show the alert. */
    let alertReads = new Set<string>();
    let ws: Socket | undefined;
    let nextId = 1;
    let closed = false;
    let backoff = 1_000;
    const pending = new Map<number, {resolve: (v: unknown) => void; reject: (e: Error) => void}>();
    const subscriptions = new Map<number, (event: {event_type: string; data: Record<string, unknown>}) => void>();
    const listeners = new Set<(e: LiveEvent) => void>();
    let readyGate = gate();
    let reloadWaiters: (() => void)[] = [];

    let queued: Record<string, {state: string; brightness?: number} | null> = {};
    let pushTimer: ReturnType<typeof setTimeout> | undefined;
    const emit = (e: LiveEvent) => {
        for (const fn of listeners) fn(e);
    };
    const queueState = (entity: string, s: EntityState | null) => {
        queued[entity] = s ? {state: s.state, ...(typeof s.attributes?.brightness === "number" ? {brightness: s.attributes.brightness} : {})} : null;
        pushTimer ??= setTimeout(() => {
            pushTimer = undefined;
            const states = queued;
            queued = {};
            // the list's live state follows what automations name and what Control4 devices drive themselves
            const own = control4OwnLoads(snap);
            emit({kind: "states", states, list: Object.keys(states).some((e) => referenced.has(e) || own.has(e))});
        }, PUSH_EVERY);
    };

    /** What the list shows of each Control4 device's health (healthMarks), as open pages last read it. */
    let healthTold = "";
    let healthTimer: ReturnType<typeof setTimeout> | undefined;
    /**
     * Looks at the Control4 devices' health a moment from now, once for a burst of changes, and says the list changed
     * if any is offline that wasn't, back, or has another battery level. A device seen again or heard better says
     * nothing: that changes with every press.
     */
    const checkHealthSoon = () => {
        healthTimer ??= setTimeout(() => {
            healthTimer = undefined;
            const now = healthMarks(snap);
            if (now === healthTold) return;
            healthTold = now;
            emit({kind: "inventory"});
        }, HEALTH_AFTER);
    };

    const command = (msg: Record<string, unknown>): Promise<unknown> =>
        new Promise((resolve, reject) => {
            if (!ws) return reject(new Error("not connected to Home Assistant"));
            const id = nextId++;
            pending.set(id, {resolve, reject});
            ws.send(JSON.stringify({...msg, id}));
        });
    const subscribe = async (eventType: string, fn: (event: {event_type: string; data: Record<string, unknown>}) => void) => {
        const id = nextId;
        subscriptions.set(id, fn);
        await command({type: "subscribe_events", event_type: eventType}).catch((e: unknown) => {
            subscriptions.delete(id);
            throw e;
        });
    };
    const rest = async (path: string, init?: RequestInit): Promise<Response> =>
        deps.fetch(`${ep.rest}${path}`, {
            signal: AbortSignal.timeout(REST_TIMEOUT),
            ...init,
            headers: {Authorization: `Bearer ${ep.token}`, "Content-Type": "application/json", ...init?.headers},
        });

    /**
     * Every other automation's config, through Home Assistant's automation/config: one WebSocket message each, which also
     * reaches automations written in YAML packages. The editor says from these where else a device's buttons or LEDs are
     * handled. One that can't be read is left out. `madeFrom` is the blueprint each blueprint's automation is made from,
     * since automation/config gives one filled in, without its `use_blueprint`.
     */
    async function readOthers(skip: ReadonlySet<string | null>, madeFrom: ReadonlyMap<string, string>): Promise<OtherAutomation[]> {
        const entities = Object.keys(snap.states).filter((e) => e.startsWith("automation.") && !skip.has(e));
        const read = await Promise.all(
            entities.map(async (entity): Promise<OtherAutomation | undefined> => {
                const res = (await command({type: "automation/config", entity_id: entity}).catch(() => undefined)) as {config?: unknown} | undefined;
                if (!res?.config || typeof res.config !== "object") return undefined;
                const config = res.config as Record<string, unknown>;
                const s = snap.states[entity];
                const blueprintPath = madeFrom.get(entity);
                return {
                    id: config.id === undefined || config.id === null ? null : String(config.id),
                    entityId: entity,
                    alias: typeof config.alias === "string" ? config.alias : String(s?.attributes?.friendly_name ?? entity),
                    enabled: s?.state === "on",
                    config,
                    ...(blueprintPath ? {blueprintPath} : {}),
                };
            }),
        );
        return read.filter((a) => a !== undefined).sort((a, b) => a.entityId.localeCompare(b.entityId));
    }

    /** Whether Studio reads the automations of a blueprint at `path`: c4_device's, a remote blueprint's, c4_kp_led_notify's. */
    const studios = (path: string) => isC4DevicePath(path) || !!remoteBlueprintOf(path) || isLedAlertPath(path);

    /**
     * The automations of the c4_device, remote and LED alert blueprints, and their configs, read again; then every other
     * one; and pages told the list changed. Only through `rereadAutomations`, so two never run at once.
     */
    async function readAutomations(): Promise<void> {
        const list = (await command({type: "blueprint/list", domain: "automation"})) as Record<string, unknown>;
        const paths = Object.keys(list ?? {});
        blueprintPaths = paths.filter(isC4DevicePath);
        remotePaths = paths.filter((p) => remoteBlueprintOf(p) === "c4_remote");
        alertPaths = paths.filter(isLedAlertPath);
        // the automations each blueprint makes: Studio's own blueprints' are read below; every other one's is told apart
        // from an automation written out
        const entities = new Set<string>();
        const madeFrom = new Map<string, string>();
        for (const path of paths) {
            const related = (await command({type: "search/related", item_type: "automation_blueprint", item_id: path})) as {automation?: string[]};
            for (const e of related?.automation ?? []) {
                madeFrom.set(e, path);
                if (studios(path)) entities.add(e);
            }
        }
        const automations: C4Automation[] = [];
        const remotes: RemoteAutomation[] = [];
        const alerts: C4Automation[] = [];
        const configs = new Map<string, StoredConfig>();
        await Promise.all(
            [...entities].map(async (entity) => {
                const id = snap.states[entity]?.attributes?.id;
                if (typeof id !== "string") return;
                const res = await rest(`/config/automation/config/${encodeURIComponent(id)}`);
                // 404 is an automation the config API doesn't have (one written in YAML). Any other failure says nothing
                // about it: the config held before stands, or its device would look as if it had no automation, and a save
                // would make it a second one
                if (!res.ok && res.status !== 404) warn(`Control4 Studio: reading automation ${id} failed: HTTP ${res.status}`);
                const config = res.ok ? ((await res.json()) as StoredConfig) : res.status === 404 ? undefined : held.get(id);
                if (!config) return;
                const path = config.use_blueprint?.path;
                const blueprint = path ? remoteBlueprintOf(path) : undefined;
                if (!path || !studios(path)) return;
                configs.set(id, config);
                const a: C4Automation = {
                    id,
                    entity_id: entity,
                    alias: config.alias ?? String(snap.states[entity]?.attributes?.friendly_name ?? entity),
                    enabled: snap.states[entity]?.state === "on",
                    path,
                    inputs: config.use_blueprint?.input ?? {},
                };
                if (blueprint) remotes.push({...a, blueprint});
                else if (isLedAlertPath(path)) alerts.push(a);
                else automations.push(a);
            }),
        );
        held = configs;
        const named = (list: C4Automation[]) => list.flatMap((a) => JSON.stringify(a.inputs).match(/\b[a-z_]+\.[a-z0-9_]+\b/g) ?? []);
        alertReads = new Set(named(alerts));
        referenced = new Set([...named([...automations, ...remotes]), ...alertReads]);
        const byId = (a: C4Automation, b: C4Automation) => a.id.localeCompare(b.id);
        // the LED alerts are Studio's own, as c4_device's are: not another automation that uses a device
        const others = await readOthers(new Set([...automations, ...remotes, ...alerts].map((a) => a.entity_id)), madeFrom);
        // one turned on or off while they were being read is as its state says now
        const isOn = (entity: string | null) => !!entity && snap.states[entity]?.state === "on";
        for (const a of [...automations, ...remotes, ...alerts]) a.enabled = isOn(a.entity_id);
        for (const a of others) a.enabled = isOn(a.entityId);
        snap = {...snap, automations: automations.sort(byId), remoteAutomations: remotes.sort(byId), ledAlerts: alerts.sort(byId), others};
        emit({kind: "inventory"});
    }
    const rereadAutomations = oneAtATime(readAutomations);

    const automationIdsOf = (states: Record<string, EntityState>) =>
        Object.entries(states).flatMap(([e, s]) => (e.startsWith("automation.") && typeof s.attributes?.id === "string" ? [s.attributes.id] : []));

    async function readEverything(): Promise<void> {
        const [devices, areas, entities, states] = (await Promise.all([
            command({type: "config/device_registry/list"}),
            command({type: "config/area_registry/list"}),
            command({type: "config/entity_registry/list"}),
            command({type: "get_states"}),
        ])) as [DeviceEntry[], AreaEntry[], EntityEntry[], ({entity_id: string} & EntityState)[]];
        const byId: Record<string, EntityState> = {};
        for (const s of states) byId[s.entity_id] = {state: s.state, attributes: s.attributes};
        snap = {...snap, devices, areas, entities, states: byId, automationIds: automationIdsOf(byId)};
        // pages read everything again after a reconnect (readAutomations says the list changed): health is as they will read it
        healthTold = healthMarks(snap);
        await rereadAutomations();
    }

    const registryReads: Record<string, {type: string; key: "devices" | "areas" | "entities"; timer?: ReturnType<typeof setTimeout>}> = {
        device_registry_updated: {type: "config/device_registry/list", key: "devices"},
        area_registry_updated: {type: "config/area_registry/list", key: "areas"},
        entity_registry_updated: {type: "config/entity_registry/list", key: "entities"},
    };

    /** A Control4 events entity fired (its state is the event's time): a button press, for pages to show. */
    function onEvent(entity: string, s: EntityState): void {
        const reg = snap.entities.find((e) => e.entity_id === entity);
        if (!reg?.device_id || !String(reg.unique_id).endsWith("_control4_event")) return;
        const event = String(s.attributes?.event_type ?? "");
        // a remote's key, by its own name; only the press, not each tick of a held key or the let-go
        if (remoteProfileOf(snap.devices.find((d) => d.id === reg.device_id)?.model_id)) {
            const key = s.attributes?.button;
            if (event === "remote_button_short_press" && typeof key === "string" && key) emit({kind: "key", device: reg.device_id, button: key, event});
            return;
        }
        const button = buttonOfEvent(s.attributes?.button);
        if (button > 0 && !event.startsWith("led_")) emit({kind: "press", device: reg.device_id, button, event});
    }

    /** Zigbee2MQTT's retained `<base>/bridge/info`: every device's options, under that instance's base topic. */
    function onBridgeInfo(topic: string, payload: string): void {
        let info: {config?: {devices?: Record<string, Record<string, unknown> | null>}} | null;
        try {
            info = JSON.parse(payload);
        } catch {
            return;
        }
        const base = topic.slice(0, -"/bridge/info".length);
        const z2m = {...snap.z2m};
        for (const [ieee, options] of Object.entries(info?.config?.devices ?? {})) z2m[ieee.toLowerCase()] = {base, options: options ?? {}};
        snap = {...snap, z2m};
        emit({kind: "inventory"});
    }

    /** Subscribes to MQTT through Home Assistant (its mqtt/subscribe command); returns the subscription's id. */
    const mqttSubscribe = async (topic: string, fn: (topic: string, payload: string) => void): Promise<number> => {
        const id = nextId;
        subscriptions.set(id, (ev) => {
            const m = ev as unknown as {topic?: string; payload?: string};
            if (typeof m.topic === "string") fn(m.topic, String(m.payload ?? ""));
        });
        await command({type: "mqtt/subscribe", topic}).catch((e: unknown) => {
            subscriptions.delete(id);
            throw e;
        });
        return id;
    };

    /** MQTT subscriptions made through `mqtt`: each is made again after a reconnect. */
    const mqttWatches = new Set<{topic: string; fn: (topic: string, payload: string) => void; id?: number}>();
    const mqtt = {
        async subscribe(topic: string, fn: (topic: string, payload: string) => void): Promise<() => void> {
            const w: {topic: string; fn: (topic: string, payload: string) => void; id?: number} = {topic, fn};
            mqttWatches.add(w);
            try {
                await ready();
                if (w.id === undefined) w.id = await mqttSubscribe(topic, fn);
            } catch (e) {
                // whoever asked is told it failed, and has nothing to let go: it isn't made again after a reconnect
                mqttWatches.delete(w);
                throw e;
            }
            return () => {
                mqttWatches.delete(w);
                if (w.id === undefined) return;
                subscriptions.delete(w.id);
                command({type: "unsubscribe_events", subscription: w.id}).catch(() => {});
            };
        },
        async publish(topic: string, payload: string): Promise<void> {
            await ready();
            await command({type: "call_service", domain: "mqtt", service: "publish", service_data: {topic, payload, qos: 1, retain: false}});
        },
    };

    async function onConnected(): Promise<void> {
        // a reconnect drops every subscription: make the MQTT ones again (onclose cleared their ids)
        for (const w of mqttWatches) w.id = await mqttSubscribe(w.topic, w.fn).catch(() => undefined);
        // the Zigbee2MQTT options (KC120277 keycaps), from base topics of one or two levels, as the Zigbee2MQTT page reads
        // them; without HA's MQTT integration there are none
        await Promise.all(["+/bridge/info", "+/+/bridge/info"].map((topic) => mqttSubscribe(topic, onBridgeInfo))).catch((e: Error) =>
            warn(`Control4 Studio: no Zigbee2MQTT options: ${e.message}`),
        );
        await subscribe("state_changed", ({data}) => {
            const entity = String(data.entity_id);
            const next = (data.new_state as ({entity_id: string} & EntityState) | null) ?? null;
            // states are kept in place: a busy house sends many changes a second, and reads are synchronous
            const before = snap.states[entity];
            if (next) snap.states[entity] = {state: next.state, attributes: next.attributes};
            else delete snap.states[entity];
            if (PUSHED.test(entity) || alertReads.has(entity)) queueState(entity, next);
            if (mayChangeHealth(before, next)) checkHealthSoon();
            if (entity.startsWith("event.") && next && next.state !== before?.state) onEvent(entity, next);
            if (!entity.startsWith("automation.")) return;
            if (!before !== !next) {
                // an automation appeared or went: its id is taken or freed; a new one may be a c4_device one
                snap.automationIds = automationIdsOf(snap.states);
                rereadAutomations().catch(() => {});
                return;
            }
            // every automation's state changes each time it runs (last_triggered); only one Studio shows turned on or off matters
            const c4 = [...snap.automations, ...snap.remoteAutomations, ...snap.ledAlerts].find((a) => a.entity_id === entity);
            if (c4 && before?.state !== next?.state) {
                c4.enabled = next?.state === "on";
                emit({kind: "inventory"});
            }
            const other = snap.others.find((a) => a.entityId === entity);
            if (other && before?.state !== next?.state) {
                other.enabled = next?.state === "on";
                emit({kind: "inventory"});
            }
        });
        await subscribe("automation_reloaded", () => {
            // the writes waiting now are answered by the read this asks for: one under way may have read what was there before
            const waiters = reloadWaiters;
            reloadWaiters = [];
            rereadAutomations().then(
                () => {
                    for (const w of waiters) w();
                },
                (e: Error) => warn(`Control4 Studio: reading the c4_device automations failed: ${e.message}`),
            );
        });
        for (const [eventType, r] of Object.entries(registryReads))
            await subscribe(eventType, () => {
                // a burst of registry changes is read once
                clearTimeout(r.timer);
                r.timer = setTimeout(() => {
                    command({type: r.type}).then(
                        (list) => {
                            snap = {...snap, [r.key]: list};
                            emit({kind: "inventory"});
                        },
                        () => {},
                    );
                }, 1_000);
            });
        await readEverything();
    }

    function connect(): void {
        if (closed) return;
        const socket = deps.connect(ep.ws);
        ws = socket;
        /** Whether anything came since the last ping, and whether Home Assistant takes commands yet (after auth_ok). */
        let heard = true;
        let authed = false;
        const pings = setInterval(() => {
            if (!heard) {
                warn("Control4 Studio: Home Assistant stopped answering");
                // a dead connection may never say it closed: it is over now
                dropped();
                socket.close();
                return;
            }
            heard = false;
            if (authed) command({type: "ping"}).catch(() => {});
        }, PING_EVERY);
        const onMessage = (data: unknown) => {
            const msg = JSON.parse(String(data)) as {
                type: string;
                ha_version?: string;
                id?: number;
                success?: boolean;
                result?: unknown;
                error?: {message?: string};
                event?: {event_type: string; data: Record<string, unknown>};
            };
            if (typeof msg.ha_version === "string") haVersion = msg.ha_version;
            if (msg.type === "auth_required") socket.send(JSON.stringify({type: "auth", access_token: ep.token}));
            else if (msg.type === "auth_invalid") {
                warn("Control4 Studio: Home Assistant refused the token");
                socket.close();
            } else if (msg.type === "auth_ok") {
                authed = true;
                onConnected().then(
                    () => {
                        backoff = 1_000;
                        deps.log(
                            `Control4 Studio: live: ${snap.automations.length} c4_device automations, ${snap.remoteAutomations.length} remote automations, ${snap.ledAlerts.length} LED alerts, ${snap.others.length} other automations, ${Object.keys(snap.states).length} entities`,
                        );
                        readyGate.open();
                    },
                    (e: Error) => {
                        warn(`Control4 Studio: reading Home Assistant failed: ${e.message}`);
                        socket.close();
                    },
                );
            } else if (msg.type === "result" && msg.id !== undefined) {
                const p = pending.get(msg.id);
                pending.delete(msg.id);
                if (msg.success) p?.resolve(msg.result);
                else p?.reject(new Error(msg.error?.message ?? "Home Assistant refused a command"));
            } else if (msg.type === "pong" && msg.id !== undefined) {
                pending.get(msg.id)?.resolve(undefined);
                pending.delete(msg.id);
            } else if (msg.type === "event" && msg.id !== undefined && msg.event) subscriptions.get(msg.id)?.(msg.event);
        };
        socket.onmessage = (ev) => {
            heard = true;
            // thrown on, it would end the add-on's process
            try {
                onMessage(ev.data);
            } catch (e) {
                warn(`Control4 Studio: a message from Home Assistant couldn't be read: ${e instanceof Error ? e.message : String(e)}`);
            }
        };
        socket.onerror = () => {};
        const dropped = () => {
            clearInterval(pings);
            if (ws !== socket) return;
            ws = undefined;
            for (const p of pending.values()) p.reject(new Error("the connection to Home Assistant dropped"));
            pending.clear();
            subscriptions.clear();
            for (const w of mqttWatches) w.id = undefined;
            if (readyGate.isOpen) readyGate = gate();
            if (closed) return;
            warn(`Control4 Studio: connection to Home Assistant lost; trying again in ${backoff / 1000} s`);
            setTimeout(connect, backoff);
            backoff = Math.min(backoff * 2, 30_000);
        };
        socket.onclose = dropped;
    }
    connect();

    const ready = () => readyGate.wait(READY_TIMEOUT);
    /**
     * A write to HA's automation config (`failed` says what it did instead, if it fails), then the automation_reloaded
     * that follows it, which brings the change into memory.
     */
    async function afterReload(write: Promise<Response>, failed: string): Promise<void> {
        const reloaded = new Promise<void>((resolve) => {
            reloadWaiters.push(resolve);
            setTimeout(resolve, 5_000);
        });
        const res = await write;
        if (!res.ok) {
            const body = (await res.json().catch(() => ({}))) as {message?: string};
            throw new Error(`Home Assistant ${failed}: ${body.message ?? `HTTP ${res.status}`}`);
        }
        await reloaded;
    }
    return {
        mode: "live",
        haVersion: () => haVersion,
        async snapshot() {
            await ready();
            return snap;
        },
        heldConfig: (id) => held.get(id),
        async storedConfig(id) {
            const res = await rest(`/config/automation/config/${encodeURIComponent(id)}`);
            if (res.status === 404) return undefined;
            if (!res.ok) throw new Error(`reading automation ${id}: HTTP ${res.status}`);
            return (await res.json()) as StoredConfig;
        },
        async save(id, config) {
            await ready();
            await afterReload(
                rest(`/config/automation/config/${encodeURIComponent(id)}`, {method: "POST", body: JSON.stringify(config)}),
                "refused the automation",
            );
        },
        async deleteAutomation(id) {
            await ready();
            await afterReload(rest(`/config/automation/config/${encodeURIComponent(id)}`, {method: "DELETE"}), "did not delete the automation");
        },
        async blueprintPath(s, blueprint = "c4_device") {
            // the path the house's automations use most, else where Home Assistant has the blueprint
            const used =
                blueprint === "c4_remote"
                    ? s.remoteAutomations.filter((a) => a.blueprint === "c4_remote").map((a) => a.path)
                    : blueprint === "c4_kp_led_notify"
                      ? s.ledAlerts.map((a) => a.path)
                      : s.automations.map((a) => a.path);
            if (used.length) return used.sort((a, b) => used.filter((x) => x === b).length - used.filter((x) => x === a).length)[0];
            return blueprint === "c4_remote" ? remotePaths[0] : blueprint === "c4_kp_led_notify" ? alertPaths[0] : blueprintPaths[0];
        },
        async setDeviceOptions(ieee, options) {
            await ready();
            const base = snap.z2m[ieee]?.base ?? "zigbee2mqtt";
            const transaction = `c4s-${Date.now()}`;
            // Zigbee2MQTT answers on <base>/bridge/response/device/options, with the transaction it was sent
            let settle: (r: {status?: string; error?: string}) => void = () => {};
            const answered = new Promise<{status?: string; error?: string}>((resolve) => {
                settle = resolve;
                setTimeout(() => resolve({error: "Zigbee2MQTT did not answer"}), 8_000);
            });
            const sub = await mqttSubscribe(`${base}/bridge/response/device/options`, (_t, payload) => {
                try {
                    const r = JSON.parse(payload) as {status?: string; error?: string; transaction?: string};
                    if (r.transaction === transaction) settle(r);
                } catch {
                    /* not ours */
                }
            });
            try {
                await command({
                    type: "call_service",
                    domain: "mqtt",
                    service: "publish",
                    service_data: {topic: `${base}/bridge/request/device/options`, payload: JSON.stringify({id: ieee, options, transaction})},
                });
                const r = await answered;
                if (r.status !== "ok") throw new Error(`Zigbee2MQTT refused the options: ${r.error ?? r.status ?? "no answer"}`);
                // bridge/info follows with the new options; until then, hold them here
                snap = {...snap, z2m: {...snap.z2m, [ieee]: {base, options: {...snap.z2m[ieee]?.options, ...options}}}};
                emit({kind: "inventory"});
            } finally {
                subscriptions.delete(sub);
                command({type: "unsubscribe_events", subscription: sub}).catch(() => {});
            }
        },
        async installBlueprint(path, yaml, sourceUrl) {
            await ready();
            await command({type: "blueprint/save", domain: "automation", path, yaml, ...(sourceUrl ? {source_url: sourceUrl} : {}), allow_override: true});
            // automations that use it read it again
            await command({type: "call_service", domain: "automation", service: "reload", service_data: {}});
        },
        async turnOffAutomation(entityId) {
            await ready();
            // its state_changed to "off" marks it turned off in the snapshot
            await command({type: "call_service", domain: "automation", service: "turn_off", service_data: {}, target: {entity_id: entityId}});
        },
        async setSetting(entity, value) {
            const call = settingService(entity, value);
            if (!call) throw new Error(`Studio doesn't set ${entity} to ${JSON.stringify(value)}.`);
            await ready();
            // the device's report comes back as a state_changed (Zigbee2MQTT's entities aren't optimistic)
            await command({type: "call_service", domain: call.domain, service: call.service, service_data: call.data, target: {entity_id: entity}});
        },
        async runs(automationId) {
            await ready();
            // Home Assistant's trace/list and trace/get (its trace component's websocket API), as its own trace page asks
            const of = {domain: "automation", item_id: automationId};
            const listed = ((await command({type: "trace/list", ...of})) ?? []) as TraceSummary[];
            // not the changes a trigger looked at without starting the automation: those are not runs
            const newest = listed
                .filter((t) => !t.not_triggered)
                .sort((a, b) => String(b.timestamp?.start).localeCompare(String(a.timestamp?.start)))
                .slice(0, MAX_RUNS);
            const read = await Promise.all(
                newest.map(async (summary): Promise<StoredRun | undefined> => {
                    // a run that a newer one replaced since the list was read is left out
                    const trace = await command({type: "trace/get", ...of, run_id: summary.run_id}).catch(() => undefined);
                    return trace === undefined ? undefined : {summary, trace};
                }),
            );
            return read.filter((r) => r !== undefined);
        },
        mqtt,
        subscribe(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
        ready,
        close() {
            closed = true;
            ws?.close();
        },
    };
}

/**
 * `read`, run one at a time. Asked while one runs, it runs once more when that ends, however many asked: each is answered
 * by a read that began after they asked.
 */
function oneAtATime(read: () => Promise<void>): () => Promise<void> {
    let running: Promise<void> | undefined;
    let next: Promise<void> | undefined;
    const start = () => {
        const run = read().finally(() => {
            running = undefined;
        });
        running = run;
        return run;
    };
    return () => {
        if (next) return next;
        if (!running) return start();
        next = running
            .catch(() => {})
            .then(() => {
                next = undefined;
                return start();
            });
        return next;
    };
}

/** A gate readers wait at until it opens. */
function gate() {
    let open = false;
    let release: () => void = () => {};
    const opened = new Promise<void>((r) => {
        release = r;
    });
    return {
        get isOpen() {
            return open;
        },
        open() {
            open = true;
            release();
        },
        wait(ms: number): Promise<void> {
            if (open) return Promise.resolve();
            return new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error("Home Assistant is not answering yet; try again in a moment.")), ms);
                opened.then(() => {
                    clearTimeout(timer);
                    resolve();
                });
            });
        },
    };
}
