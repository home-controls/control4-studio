/**
 * Whether a device itself is in trouble, from the entities Zigbee2MQTT made for it in Home Assistant and their states:
 * off the network, when it was last heard from, how well, and how full its battery is. Pure: the entities and states
 * come from Home Assistant.
 *
 * What Zigbee2MQTT gives depends on its settings (lib/extension/homeassistant.ts, 2.14.3), and where it gives nothing,
 * health says nothing rather than guess:
 *
 * - **Offline.** With `availability` on, every entity Zigbee2MQTT publishes for a device also follows the device's
 *   `<base>/<name>/availability` topic, so Home Assistant has all of them `unavailable` once Zigbee2MQTT gives the
 *   device up (after 10 minutes without an answer on mains, 25 hours on batteries, unless set otherwise). With it off,
 *   nothing ever says a device is offline. Every entity follows `<base>/bridge/state` too, so all of them go when
 *   Zigbee2MQTT itself stops.
 * - **Last seen.** A sensor with the unique id `<ieee>_last_seen_<base>`, only while `advanced.last_seen` is not
 *   `disable` (its default), and disabled in Home Assistant until someone enables it. Its state is a time (ISO_8601,
 *   ISO_8601_local) or milliseconds since 1970 (epoch).
 * - **Link quality.** A sensor with the unique id `<ieee>_linkquality_<base>`, 0 to 255, disabled until enabled too.
 * - **Battery.** A sensor with the device class `battery`, in percent, on a device that reports one (the remotes).
 *
 * The Control4 events entity is control4-z2m's own, published with no availability (its ADR 0005): it stays as it was
 * when the device goes, `unknown` if no button was ever pressed, so it says nothing about the device being there.
 */

/** One of a device's entities, as Home Assistant's entity registry and states have it. */
export interface HealthEntity {
    entityId: string;
    /** Its unique id: Zigbee2MQTT's are `<ieee>_<property>_<base topic>`. */
    uniqueId: string;
    /** The integration it is from; Zigbee2MQTT's are `mqtt`. */
    platform: string;
    /** Whether it is disabled in Home Assistant: a disabled entity has no state. */
    disabled: boolean;
    /** Its state now; undefined when Home Assistant has none for it. */
    state?: string;
    /** Its device class, as its state's attributes have it. */
    deviceClass?: string;
}

/** What is known of a device's health. A field that is missing is not known: Zigbee2MQTT doesn't give it. */
export interface DeviceHealth {
    /** Whether every entity Zigbee2MQTT made for it is unavailable. False also when Zigbee2MQTT's availability is off. */
    offline: boolean;
    /** When Zigbee2MQTT last heard from it, as an ISO time in UTC. */
    lastSeen?: string;
    /** How well the last message from it was heard, 0 to 255. */
    linkQuality?: number;
    /** Its battery, in percent. */
    battery?: number;
}

/** A battery under this many percent is low. */
export const LOW_BATTERY = 20;

const UNAVAILABLE = "unavailable";
/** The states that are no value: Home Assistant can't reach the entity, or it has reported nothing yet. */
const NO_VALUE = new Set([UNAVAILABLE, "unknown", "none", ""]);

/** Whether an entity is control4-z2m's events entity, which has no availability of its own. */
const isEventsEntity = (e: HealthEntity) => e.uniqueId.endsWith("_control4_event");

/** Whether a unique id is Zigbee2MQTT's for `property` (`<ieee>_<property>_<base topic>`). */
const isProperty = (uniqueId: string, property: string) => new RegExp(`^0x[0-9a-f]{16}_${property}(_|$)`, "i").test(uniqueId);

/** A number state, or undefined when it is none or out of `min` to `max`. */
function numberOf(state: string | undefined, min: number, max: number): number | undefined {
    if (state === undefined || NO_VALUE.has(state.trim().toLowerCase())) return undefined;
    const n = Number(state);
    return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

/**
 * A last_seen state as an ISO time in UTC: Zigbee2MQTT's ISO_8601 and ISO_8601_local as they are (Home Assistant shows
 * a timestamp sensor in UTC), its epoch from milliseconds. Undefined for anything else, and for a time before 2001:
 * Zigbee2MQTT says 0 for a device it has never heard from.
 */
export function lastSeenOf(state: string | undefined): string | undefined {
    if (state === undefined || NO_VALUE.has(state.trim().toLowerCase())) return undefined;
    const ms = /^\d+(\.\d+)?$/.test(state.trim()) ? Number(state) : Date.parse(state);
    return Number.isFinite(ms) && ms >= Date.UTC(2001, 0, 1) ? new Date(ms).toISOString() : undefined;
}

/** A device's health, from all of its entities in Home Assistant. */
export function deviceHealth(entities: readonly HealthEntity[]): DeviceHealth {
    // what Zigbee2MQTT made for it and Home Assistant has a state for: these go unavailable with the device
    const own = entities.filter((e) => e.platform === "mqtt" && !e.disabled && e.state !== undefined && !isEventsEntity(e));
    const offline = own.length > 0 && own.every((e) => e.state === UNAVAILABLE);
    const stateOf = (is: (e: HealthEntity) => boolean) => own.find((e) => e.entityId.startsWith("sensor.") && is(e))?.state;
    const lastSeen = lastSeenOf(stateOf((e) => isProperty(e.uniqueId, "last_seen")));
    const linkQuality = numberOf(
        stateOf((e) => isProperty(e.uniqueId, "linkquality")),
        0,
        255,
    );
    const battery = numberOf(
        stateOf((e) => e.deviceClass === "battery"),
        0,
        100,
    );
    return {
        offline,
        ...(lastSeen !== undefined ? {lastSeen} : {}),
        ...(linkQuality !== undefined ? {linkQuality} : {}),
        ...(battery !== undefined ? {battery: Math.round(battery)} : {}),
    };
}

/** Whether its battery is known and low. */
export const batteryLow = (h: DeviceHealth) => h.battery !== undefined && h.battery < LOW_BATTERY;

/** What is wrong with the device itself, in a word, for its card; null when nothing is known to be. */
export function healthWord(h: DeviceHealth): "Offline" | "Battery low" | null {
    return h.offline ? "Offline" : batteryLow(h) ? "Battery low" : null;
}

/** What an offline device's card and page say. */
export const OFFLINE = "Offline: Home Assistant has it as unavailable. Check its power or batteries; if every device is offline, check Zigbee2MQTT.";

/** What is wrong with the device itself, in plain words: these count under Needs attention. */
export function healthProblems(h: DeviceHealth): string[] {
    return [...(h.offline ? [OFFLINE] : []), ...(batteryLow(h) ? [`Battery low: ${h.battery} %.`] : [])];
}

/**
 * What the device list shows of a device's health: whether it is offline, and its battery. When this changes, open
 * pages are told; when it was last seen and how well change with every message, and are read with the page.
 */
export const healthMark = (h: DeviceHealth) => `${h.offline ? "offline" : "there"} ${h.battery ?? "-"}`;
