/**
 * Reads a snapshot (inventory.ts) from Home Assistant: the device, area and entity registries and the states over its
 * WebSocket API, and each c4_device automation's stored config over its REST API. Inside the add-on it reaches Core
 * through the Supervisor with SUPERVISOR_TOKEN; elsewhere through HA_URL with HA_TOKEN. Read-only: it sends no
 * command that changes anything.
 */

import type {EntityState} from "../model/led-preview";
import {type AreaEntry, type C4Automation, type DeviceEntry, type EntityEntry, type HaSnapshot, isC4DevicePath} from "./inventory";
import type {StoredConfig} from "./save";

/** Where Home Assistant is, and the token for it. */
export interface HaEndpoint {
    /** The REST base, without a trailing slash (`http://supervisor/core/api`). */
    rest: string;
    /** The WebSocket URL (`ws://supervisor/core/websocket`). */
    ws: string;
    token: string;
}

/** The endpoint from the environment: the Supervisor's inside the add-on, else HA_URL + HA_TOKEN; undefined if neither. */
export function endpointFromEnv(env: NodeJS.ProcessEnv): HaEndpoint | undefined {
    if (env.SUPERVISOR_TOKEN) return {rest: "http://supervisor/core/api", ws: "ws://supervisor/core/websocket", token: env.SUPERVISOR_TOKEN};
    if (env.HA_URL && env.HA_TOKEN) {
        const base = env.HA_URL.replace(/\/+$/, "");
        return {rest: `${base}/api`, ws: `${base.replace(/^http/, "ws")}/api/websocket`, token: env.HA_TOKEN};
    }
    return undefined;
}

interface WsReply {
    id?: number;
    type: string;
    success?: boolean;
    result?: unknown;
    error?: {message?: string};
}

/** Runs WebSocket commands, one connection per call, and returns their results in order. */
async function wsCommands(ep: HaEndpoint, commands: Record<string, unknown>[], timeoutMs = 20_000): Promise<unknown[]> {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(ep.ws);
        const results: unknown[] = new Array(commands.length);
        let pending = commands.length;
        const timer = setTimeout(() => fail(new Error("Home Assistant did not answer in time")), timeoutMs);
        const fail = (e: Error) => {
            clearTimeout(timer);
            ws.close();
            reject(e);
        };
        ws.onerror = () => fail(new Error(`cannot reach Home Assistant at ${ep.ws}`));
        ws.onmessage = (ev) => {
            const msg = JSON.parse(String(ev.data)) as WsReply;
            if (msg.type === "auth_required") ws.send(JSON.stringify({type: "auth", access_token: ep.token}));
            else if (msg.type === "auth_invalid") fail(new Error("Home Assistant refused the token"));
            else if (msg.type === "auth_ok") {
                for (const [i, c] of commands.entries()) ws.send(JSON.stringify({...c, id: i + 1}));
            } else if (msg.type === "result" && msg.id) {
                if (!msg.success) return fail(new Error(`${String(commands[msg.id - 1].type)}: ${msg.error?.message ?? "failed"}`));
                results[msg.id - 1] = msg.result;
                if (--pending === 0) {
                    clearTimeout(timer);
                    ws.close();
                    resolve(results);
                }
            }
        };
    });
}

/** GET a REST path; undefined for a 404 (an automation kept in YAML outside automations.yaml). */
async function restGet(ep: HaEndpoint, path: string): Promise<unknown> {
    const res = await fetch(`${ep.rest}${path}`, {headers: {Authorization: `Bearer ${ep.token}`}});
    if (res.status === 404) return undefined;
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return res.json();
}

/** Runs `fn` over `items`, at most `limit` at a time. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
    const out: R[] = new Array(items.length);
    let next = 0;
    await Promise.all(
        Array.from({length: Math.min(limit, items.length)}, async () => {
            while (next < items.length) {
                const i = next++;
                out[i] = await fn(items[i]);
            }
        }),
    );
    return out;
}

/**
 * Each automation's stored config, by its id, kept for CONFIG_TTL: a house has a hundred or more automations, and
 * reading every config on each snapshot made a device page take seconds. Registries and states are read every time.
 */
const configCache = new Map<string, {at: number; config: StoredConfig | undefined}>();
const CONFIG_TTL = 60_000;

/** A snapshot of Home Assistant, read now (automation configs up to CONFIG_TTL old). */
export async function readSnapshot(ep: HaEndpoint): Promise<HaSnapshot> {
    const [devices, areas, entities, states] = (await wsCommands(ep, [
        {type: "config/device_registry/list"},
        {type: "config/area_registry/list"},
        {type: "config/entity_registry/list"},
        {type: "get_states"},
    ])) as [DeviceEntry[], AreaEntry[], EntityEntry[], ({entity_id: string} & EntityState)[]];
    const byId: Record<string, EntityState> = {};
    for (const s of states) byId[s.entity_id] = {state: s.state, attributes: s.attributes};
    const autos = states.filter((s) => s.entity_id.startsWith("automation.") && typeof s.attributes?.id === "string");
    const now = Date.now();
    const configs = await mapLimit(autos, 8, async (s) => {
        const id = String(s.attributes?.id);
        let held = configCache.get(id);
        if (!held || now - held.at > CONFIG_TTL) {
            held = {at: now, config: (await restGet(ep, `/config/automation/config/${encodeURIComponent(id)}`)) as StoredConfig | undefined};
            configCache.set(id, held);
        }
        const config = held.config;
        const path = config?.use_blueprint?.path;
        if (!path || !isC4DevicePath(path)) return undefined;
        const a: C4Automation = {
            id: String(s.attributes?.id),
            entity_id: s.entity_id,
            alias: config.alias ?? String(s.attributes?.friendly_name ?? s.entity_id),
            enabled: s.state === "on",
            path,
            inputs: config.use_blueprint?.input ?? {},
        };
        return a;
    });
    return {
        devices,
        areas,
        entities,
        states: byId,
        automations: configs.filter((a): a is C4Automation => !!a),
        automationIds: autos.map((s) => String(s.attributes?.id)),
    };
}

/** An automation's stored config, read now (not from the cache); undefined when Home Assistant has none by that id. */
export async function storedConfig(ep: HaEndpoint, id: string): Promise<StoredConfig | undefined> {
    const config = (await restGet(ep, `/config/automation/config/${encodeURIComponent(id)}`)) as StoredConfig | undefined;
    configCache.set(id, {at: Date.now(), config});
    return config;
}

/** Writes an automation's config through Home Assistant's config API, which checks it, stores it and reloads automations. */
export async function saveConfig(ep: HaEndpoint, id: string, config: StoredConfig): Promise<void> {
    const res = await fetch(`${ep.rest}/config/automation/config/${encodeURIComponent(id)}`, {
        method: "POST",
        headers: {Authorization: `Bearer ${ep.token}`, "Content-Type": "application/json"},
        body: JSON.stringify(config),
    });
    configCache.delete(id);
    if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {message?: string};
        throw new Error(`Home Assistant refused the automation: ${body.message ?? `HTTP ${res.status}`}`);
    }
}

/** The paths of the automation blueprints Home Assistant has that are c4_device's. */
export async function c4DeviceBlueprintPaths(ep: HaEndpoint): Promise<string[]> {
    const [list] = (await wsCommands(ep, [{type: "blueprint/list", domain: "automation"}])) as [Record<string, unknown>];
    return Object.keys(list ?? {}).filter(isC4DevicePath);
}
