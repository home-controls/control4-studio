/**
 * What saving a device's or a remote's set-up writes to Home Assistant: the automation's config with the edited
 * inputs, its id (a new `c4_device_<name>` or `c4_remote_<name>` one when it has none), and a hash of a stored config,
 * which the editor sends back so a save stops when someone changed the automation since the editor read it. Pure: the
 * store does the I/O.
 */

import {createHash} from "node:crypto";

import type {Catalogue} from "../model/catalogue";
import {type DeviceConfig, type Inputs, writeConfig} from "../model/device-config";
import {type RemoteConfig, type RemoteRules, writeRemoteConfig} from "../model/remote-config";

/** An automation's stored config, as Home Assistant's config API gives and takes it (the fields used here). */
export interface StoredConfig {
    id?: string;
    alias?: string;
    description?: string;
    use_blueprint?: {path?: string; input?: Inputs};
    [key: string]: unknown;
}

/** The hash the editor holds for a stored config ("none" for a device without one). */
export function configHash(config: StoredConfig | undefined): string {
    if (!config) return "none";
    return createHash("sha256").update(JSON.stringify(config)).digest("hex").slice(0, 16);
}

/** `name` as an automation id's tail: lower case, words joined by `_`. */
export function slug(name: string): string {
    return (
        name
            .normalize("NFKD")
            .replace(/[̀-ͯ]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "") || "device"
    );
}

/** What a save writes. */
export interface SavePlan {
    id: string;
    created: boolean;
    config: StoredConfig;
}

/**
 * The automation to write for `device` after the edits in `edited`. An existing automation keeps everything but its
 * inputs; a new one gets the device's name, the blueprint path, and an id no other automation has.
 */
export function planSave(o: {
    device: {id: string; name: string};
    existing: {id: string; config: StoredConfig} | undefined;
    edited: DeviceConfig;
    catalogue: Catalogue;
    /** The c4_device blueprint's path as Home Assistant knows it, for a new automation. */
    blueprintPath: string | undefined;
    /** Every automation id in Home Assistant. */
    takenIds: ReadonlySet<string>;
}): SavePlan {
    const base: Inputs = o.existing?.config.use_blueprint?.input ?? {c4_device: o.device.id};
    const input = writeConfig({...o.edited, device: o.device.id}, base, o.catalogue);
    return planWith(
        o,
        input,
        "c4_device",
        "The c4_device blueprint is not in Home Assistant: import it first (Control4 Studio's docs/blueprints.md says how).",
    );
}

/** The automation to write for a remote after the edits in `edited`: as planSave, with c4_remote's inputs and a `c4_remote_<name>` id. */
export function planRemoteSave(o: {
    device: {id: string; name: string};
    existing: {id: string; config: StoredConfig} | undefined;
    edited: RemoteConfig;
    rules: RemoteRules;
    /** The c4_remote blueprint's path as Home Assistant knows it, for a new automation. */
    blueprintPath: string | undefined;
    takenIds: ReadonlySet<string>;
}): SavePlan {
    const base: Inputs = o.existing?.config.use_blueprint?.input ?? {remote: o.device.id};
    const input = writeRemoteConfig({...o.edited, remote: o.device.id}, base, o.rules);
    return planWith(o, input, "c4_remote", "The c4_remote blueprint is not in Home Assistant: install it from Control4 Studio first.");
}

/**
 * The automation to write with these inputs: an existing automation keeps everything but its inputs; a new one gets
 * the device's name, the blueprint path, and an id no other automation has (`<blueprint>_<name>`).
 */
function planWith(
    o: {device: {name: string}; existing: {id: string; config: StoredConfig} | undefined; blueprintPath: string | undefined; takenIds: ReadonlySet<string>},
    input: Inputs,
    blueprint: "c4_device" | "c4_remote",
    missing: string,
): SavePlan {
    if (o.existing) {
        const {config} = o.existing;
        return {id: o.existing.id, created: false, config: {...config, use_blueprint: {...config.use_blueprint, input}}};
    }
    if (!o.blueprintPath) throw new Error(missing);
    const stem = `${blueprint}_${slug(o.device.name)}`;
    let id = stem;
    for (let n = 2; o.takenIds.has(id); n++) id = `${stem}_${n}`;
    return {id, created: true, config: {alias: o.device.name, description: "Set up in Control4 Studio.", use_blueprint: {path: o.blueprintPath, input}}};
}

/** JSON with every object's keys sorted, so two values compare equal whatever order their keys came back in. */
function canonical(x: unknown): string {
    if (Array.isArray(x)) return `[${x.map(canonical).join(",")}]`;
    if (x && typeof x === "object")
        return `{${Object.keys(x)
            .sort()
            .map((k) => `${JSON.stringify(k)}:${canonical((x as Record<string, unknown>)[k])}`)
            .join(",")}}`;
    return JSON.stringify(x);
}

/** Whether Home Assistant stored what was written: the same inputs (it may add or reorder other fields). */
export function sameInputs(written: StoredConfig, readBack: StoredConfig | undefined): boolean {
    return canonical(written.use_blueprint?.input ?? {}) === canonical(readBack?.use_blueprint?.input ?? {});
}
