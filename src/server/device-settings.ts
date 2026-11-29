/**
 * A device's own settings from one snapshot of Home Assistant: its enabled config entities that are switches, selects
 * or numbers (Zigbee2MQTT's settings for it), with their state, range, step and options, grouped and ordered by
 * src/model/device-settings.ts. Pure.
 */

import {type DeviceSetting, type SettingKind, settingGroupOf, sortSettings, writtenBy} from "../model/device-settings";
import type {EntityEntry, HaSnapshot} from "./inventory";

/** The domains Studio sets a device's settings in. */
const SETTABLE = /^(switch|select|number)\./;

/** A setting's Zigbee2MQTT property, from its unique id (`<ieee>_<property>_zigbee2mqtt`); else its entity's object id. */
function settingKey(e: EntityEntry, kind: SettingKind): string {
    const m = /^0x[0-9a-f]{16}_(.+?)(?:_zigbee2mqtt)?$/i.exec(e.unique_id);
    const key = m ? m[1] : e.entity_id.slice(e.entity_id.indexOf(".") + 1);
    // Zigbee2MQTT's switches carry their domain in the unique id (`switch_paddle_local_control`)
    return kind === "switch" ? key.replace(/^switch_/, "") : key;
}

/** What a setting is called: the name it was given, else Zigbee2MQTT's, else its friendly name without the device's. */
function settingName(e: EntityEntry, friendly: unknown, device: string, key: string): string {
    if (e.name) return e.name;
    if (e.original_name) return e.original_name;
    if (typeof friendly === "string" && friendly) {
        const rest = friendly.startsWith(`${device} `) ? friendly.slice(device.length + 1) : friendly;
        return rest[0].toUpperCase() + rest.slice(1);
    }
    const words = key.replace(/_/g, " ");
    return words[0].toUpperCase() + words.slice(1);
}

const finiteNumber = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : undefined);

/**
 * A device's own settings, in the page's order. `automation` is its c4_device automation's settings while it is on:
 * a setting one of them has it write is marked (setBy); with none, nothing is.
 */
export function deviceSettings(snap: HaSnapshot, deviceId: string, deviceName: string, automation: Readonly<Record<string, unknown>> | null): DeviceSetting[] {
    const out: DeviceSetting[] = [];
    for (const e of snap.entities) {
        if (e.device_id !== deviceId || e.disabled_by || e.entity_category !== "config" || !SETTABLE.test(e.entity_id)) continue;
        const kind = e.entity_id.split(".")[0] as SettingKind;
        const s = snap.states[e.entity_id];
        // an entity Home Assistant has no state for isn't set up (yet): nothing to draw or set
        if (!s) continue;
        const a = s.attributes ?? {};
        const key = settingKey(e, kind);
        const setBy = automation ? writtenBy(key, automation) : undefined;
        out.push({
            entity: e.entity_id,
            key,
            kind,
            name: settingName(e, a.friendly_name, deviceName, key),
            group: settingGroupOf(key),
            state: s.state === "unavailable" || s.state === "unknown" ? null : s.state,
            ...(kind === "number"
                ? {
                      min: finiteNumber(a.min),
                      max: finiteNumber(a.max),
                      step: finiteNumber(a.step),
                      ...(typeof a.unit_of_measurement === "string" ? {unit: a.unit_of_measurement} : {}),
                  }
                : {}),
            ...(kind === "select" ? {options: Array.isArray(a.options) ? a.options.map(String) : []} : {}),
            ...(setBy ? {setBy} : {}),
        });
    }
    return sortSettings(out);
}
