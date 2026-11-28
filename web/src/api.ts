// The server's read-only API (src/server/main.ts), relative to the page so it works under Home Assistant's Ingress path.
import {signal} from "@preact/signals";
import type {Catalogue, CatalogueInput, CatalogueSection} from "../../src/model/catalogue";
import type {DeviceConfig} from "../../src/model/device-config";
import type {DeviceDetail, DeviceSummary} from "../../src/server/inventory";

export type {DeviceDetail, DeviceSummary};

/** What the server says about itself. */
export interface Meta {
    version: string;
    mode: "live" | "demo";
    blueprint: {repo: string; ref: string; commit: string};
    readOnly: boolean;
    configured: boolean;
}

/** The catalogue as JSON (its inputs map as an object). */
export interface CatalogueJson {
    sections: CatalogueSection[];
    inputs: Record<string, CatalogueInput>;
}

async function get<T>(path: string): Promise<T> {
    const res = await fetch(`api/${path}`, {cache: "no-store"});
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
    return body as T;
}

export const meta = signal<Meta | null>(null);
export const catalogue = signal<CatalogueJson | null>(null);
export const devices = signal<DeviceSummary[] | null>(null);
export const loadError = signal<string | null>(null);

/** Loads the meta, the catalogue and the device list; again for the list on refresh. */
export async function loadAll(): Promise<void> {
    try {
        loadError.value = null;
        if (!meta.value) meta.value = await get<Meta>("meta");
        if (!catalogue.value) catalogue.value = await get<CatalogueJson>("catalogue");
        devices.value = (await get<{devices: DeviceSummary[]}>("devices")).devices;
    } catch (e) {
        loadError.value = (e as Error).message;
    }
}

/** One device in full, and the hash of its stored automation (sent back with a save). */
export async function loadDevice(id: string): Promise<{device: DeviceDetail; baseHash: string}> {
    return get<{device: DeviceDetail; baseHash: string}>(`devices/${id}`);
}

/** An entity for the pickers. */
export interface EntityInfo {
    entity_id: string;
    name: string;
    state: string;
    brightness?: number;
}

/** Every entity the pickers offer, loaded once (and again with loadEntities(true)). */
export const entities = signal<EntityInfo[] | null>(null);
export async function loadEntities(again = false): Promise<void> {
    if (entities.value && !again) return;
    entities.value = (await get<{entities: EntityInfo[]}>("entities")).entities;
}

/** What a save answered. */
export type SaveAnswer = {ok: true; id: string; created: boolean; baseHash: string} | {ok: false; status: number; error: string};

/** Saves a device's set-up. */
export async function saveDevice(id: string, config: DeviceConfig, baseHash: string): Promise<SaveAnswer> {
    const res = await fetch(`api/devices/${id}/save`, {
        method: "POST",
        headers: {"Content-Type": "application/json", "X-C4S": "1"},
        body: JSON.stringify({config, baseHash}),
    });
    const body = await res.json().catch(() => ({}));
    return res.ok ? {...body, ok: true} : {ok: false, status: res.status, error: body.error ?? `HTTP ${res.status}`};
}

/** The automation's earlier set-ups that saves replaced, newest first. */
export async function loadBackups(id: string): Promise<{at: string; inputs: Record<string, unknown>}[]> {
    return (await get<{backups: {at: string; inputs: Record<string, unknown>}[]}>(`devices/${id}/backups`)).backups;
}

/** A select input's label for a value (`toggle` -> "Toggle the targets as one group"). */
export function optionLabel(input: CatalogueInput | undefined, value: unknown): string {
    const options = (input?.selector.options ?? []) as (string | {label: string; value: string})[];
    for (const o of options) if (typeof o === "string" ? o === value : o.value === value) return typeof o === "string" ? o : o.label;
    return value === undefined || value === null ? "—" : String(value);
}

export type {Catalogue};
