// The server's read-only API (src/server/main.ts), relative to the page so it works under Home Assistant's Ingress path.
import {signal} from "@preact/signals";
import type {Catalogue, CatalogueInput, CatalogueSection} from "../../src/model/catalogue";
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

/** One device in full. */
export async function loadDevice(id: string): Promise<DeviceDetail> {
    return (await get<{device: DeviceDetail}>(`devices/${id}`)).device;
}

/** A select input's label for a value (`toggle` -> "Toggle the targets as one group"). */
export function optionLabel(input: CatalogueInput | undefined, value: unknown): string {
    const options = (input?.selector.options ?? []) as (string | {label: string; value: string})[];
    for (const o of options) if (typeof o === "string" ? o === value : o.value === value) return typeof o === "string" ? o : o.label;
    return value === undefined || value === null ? "—" : String(value);
}

export type {Catalogue};
