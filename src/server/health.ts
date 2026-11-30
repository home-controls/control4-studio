/**
 * Each Control4 device's health (src/model/device-health.ts) from one snapshot of Home Assistant: its entities from
 * the entity registry, with the states the store already holds. Nothing more is asked of Home Assistant. Pure.
 */

import {type DeviceHealth, deviceHealth, type HealthEntity, healthMark} from "../model/device-health";
import type {EntityState} from "../model/led-preview";
import {profileOf, remoteProfileOf} from "../model/profiles";
import type {EntityEntry, HaSnapshot} from "./inventory";

const healthEntity = (e: EntityEntry, s: EntityState | undefined): HealthEntity => ({
    entityId: e.entity_id,
    uniqueId: e.unique_id,
    platform: e.platform,
    disabled: !!e.disabled_by,
    ...(s ? {state: s.state} : {}),
    ...(typeof s?.attributes?.device_class === "string" ? {deviceClass: s.attributes.device_class} : {}),
});

/** One device's health. */
export function healthOf(snap: HaSnapshot, deviceId: string): DeviceHealth {
    return deviceHealth(snap.entities.filter((e) => e.device_id === deviceId).map((e) => healthEntity(e, snap.states[e.entity_id])));
}

/**
 * What the device list shows of every Control4 device's and remote's health, as one text: the live store tells open
 * pages when it changes. One pass over the entity registry, however many devices there are.
 */
export function healthMarks(snap: HaSnapshot): string {
    const mine = new Map<string, HealthEntity[]>(snap.devices.filter((d) => profileOf(d.model_id) || remoteProfileOf(d.model_id)).map((d) => [d.id, []]));
    for (const e of snap.entities) if (e.device_id) mine.get(e.device_id)?.push(healthEntity(e, snap.states[e.entity_id]));
    return [...mine].map(([id, entities]) => `${id} ${healthMark(deviceHealth(entities))}`).join("\n");
}

/**
 * Whether a state change can change a device's health as the list shows it: an entity became unavailable or came back,
 * or a battery reported another level. Cheap, since it is asked of every state change in the house; healthMarks then
 * says whether a Control4 device's health did change.
 */
export function mayChangeHealth(before: EntityState | undefined, next: EntityState | null): boolean {
    if (before?.state === next?.state) return false;
    return before?.state === "unavailable" || next?.state === "unavailable" || (next ?? before)?.attributes?.device_class === "battery";
}
