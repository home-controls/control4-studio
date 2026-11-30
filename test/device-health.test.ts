// A device's health (src/model/device-health.ts) from its entities and their states, as Zigbee2MQTT's Home Assistant
// integration gives them; in the device and remote lists on the demo house (src/server/health.ts); and what of it the
// live store tells open pages about.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import type {Inputs} from "../src/model/device-config";
import {batteryLow, deviceHealth, type HealthEntity, healthProblems, healthWord, lastSeenOf, OFFLINE} from "../src/model/device-health";
import {demoSnapshot} from "../src/server/demo";
import {healthMarks, healthOf, mayChangeHealth} from "../src/server/health";
import {type HaSnapshot, listDevices} from "../src/server/inventory";
import {listRemotes} from "../src/server/remotes";

const IEEE = "0x000fff0000000abc";
const NOW = Date.UTC(2026, 10, 29, 12, 0, 0);
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.resolve(__dirname, "fixtures", "c4-device-automations.json"), "utf8"));
const demo = () => demoSnapshot(fixtures, NOW);

/** An entity Zigbee2MQTT made for the device: `property` is the middle of its unique id. */
const z2m = (entityId: string, property: string, state?: string, more: Partial<HealthEntity> = {}): HealthEntity => ({
    entityId,
    uniqueId: `${IEEE}_${property}_zigbee2mqtt`,
    platform: "mqtt",
    disabled: false,
    ...(state === undefined ? {} : {state}),
    ...more,
});
/** control4-z2m's events entity: `unknown` until a button is pressed, and never unavailable with the device. */
const events = (state = "unknown"): HealthEntity => ({
    entityId: "event.hall_control4_events",
    uniqueId: `${IEEE}_control4_event`,
    platform: "mqtt",
    disabled: false,
    state,
});
const dimmer = (state: string) => [z2m("light.hall", "light", state), z2m("number.hall_min", "min_brightness", state === "unavailable" ? state : "10")];

describe("offline", () => {
    it("is every entity Zigbee2MQTT made for the device being unavailable", () => {
        expect(deviceHealth(dimmer("unavailable")).offline).toBe(true);
        expect(deviceHealth(dimmer("on")).offline).toBe(false);
    });

    it("is not one entity being unavailable while another has a state", () => {
        expect(deviceHealth([z2m("light.hall", "light", "unavailable"), z2m("number.hall_min", "min_brightness", "10")]).offline).toBe(false);
    });

    it("leaves out the Control4 events entity, which has no availability: unknown before any press, or a press's time", () => {
        expect(deviceHealth([...dimmer("unavailable"), events()]).offline).toBe(true);
        expect(deviceHealth([...dimmer("unavailable"), events("2026-11-29T10:00:00.000+00:00")]).offline).toBe(true);
        // with nothing else to go by, the events entity says nothing either way
        expect(deviceHealth([events()]).offline).toBe(false);
        expect(deviceHealth([events("unavailable")]).offline).toBe(false);
    });

    it("takes an entity that is unknown as there: it has no value yet, but Home Assistant can reach it", () => {
        expect(deviceHealth([z2m("light.hall", "light", "unavailable"), z2m("select.hall_mode", "led_mode", "unknown")]).offline).toBe(false);
    });

    it("leaves out disabled entities and ones Home Assistant has no state for", () => {
        const disabled = z2m("sensor.hall_linkquality", "linkquality", undefined, {disabled: true});
        expect(deviceHealth([...dimmer("unavailable"), disabled, z2m("update.hall", "update")]).offline).toBe(true);
        // a device with only such entities is not known to be offline
        expect(deviceHealth([disabled, z2m("update.hall", "update")]).offline).toBe(false);
        expect(deviceHealth([]).offline).toBe(false);
    });

    it("leaves out entities of other integrations on the same device", () => {
        const helper: HealthEntity = {entityId: "sensor.hall_energy_today", uniqueId: "abc123", platform: "utility_meter", disabled: false, state: "1.2"};
        expect(deviceHealth([...dimmer("unavailable"), helper]).offline).toBe(true);
        expect(deviceHealth([{...helper, state: "unavailable"}, ...dimmer("on")]).offline).toBe(false);
    });
});

describe("last seen", () => {
    const seen = (state: string | undefined, more: Partial<HealthEntity> = {}) =>
        deviceHealth([...dimmer("on"), z2m("sensor.hall_last_seen", "last_seen", state, more)]).lastSeen;

    it("reads Zigbee2MQTT's ISO_8601, as Home Assistant shows a timestamp sensor", () => {
        expect(seen("2026-11-29T11:58:00+00:00")).toBe("2026-11-29T11:58:00.000Z");
        expect(seen("2026-11-29T11:58:00.941Z")).toBe("2026-11-29T11:58:00.941Z");
    });

    it("reads ISO_8601_local, with its offset", () => {
        expect(seen("2026-11-29T12:58:00.000+01:00")).toBe("2026-11-29T11:58:00.000Z");
    });

    it("reads epoch, in milliseconds", () => {
        expect(seen(String(Date.UTC(2026, 10, 29, 11, 58)))).toBe("2026-11-29T11:58:00.000Z");
    });

    it("says nothing while the sensor is unavailable, unknown, disabled or not there", () => {
        expect(seen("unavailable")).toBeUndefined();
        expect(seen("unknown")).toBeUndefined();
        expect(seen(undefined, {disabled: true})).toBeUndefined();
        expect(seen("2026-11-29T11:58:00+00:00", {disabled: true})).toBeUndefined();
        expect(deviceHealth(dimmer("on")).lastSeen).toBeUndefined();
    });

    it("says nothing for what is not a time, or for Zigbee2MQTT's 0 for a device it never heard from", () => {
        expect(lastSeenOf("5 minutes ago")).toBeUndefined();
        expect(lastSeenOf("0")).toBeUndefined();
        expect(lastSeenOf("1970-01-01T00:00:00.000Z")).toBeUndefined();
        expect(lastSeenOf("")).toBeUndefined();
    });

    it("is found by its unique id whatever the Zigbee2MQTT instance's base topic, not by its entity id", () => {
        const renamed: HealthEntity = {
            entityId: "sensor.heard_from",
            uniqueId: `${IEEE}_last_seen_zigbee2mqtt_upstairs`,
            platform: "mqtt",
            disabled: false,
            state: "2026-11-29T11:58:00+00:00",
        };
        expect(deviceHealth([renamed]).lastSeen).toBe("2026-11-29T11:58:00.000Z");
        // another sensor that merely has a time is not it
        expect(deviceHealth([z2m("sensor.hall_last_seen", "last_boot", "2026-11-29T11:58:00+00:00")]).lastSeen).toBeUndefined();
    });
});

describe("link quality", () => {
    const lqi = (state: string | undefined, more: Partial<HealthEntity> = {}) =>
        deviceHealth([...dimmer("on"), z2m("sensor.hall_linkquality", "linkquality", state, more)]).linkQuality;

    it("is Zigbee2MQTT's linkquality sensor, 0 to 255", () => {
        expect(lqi("142")).toBe(142);
        expect(lqi("0")).toBe(0);
    });

    it("says nothing while it is unavailable, unknown, disabled, not there or not a link quality", () => {
        for (const state of ["unavailable", "unknown", "", "300", "-1", "good"]) expect(lqi(state)).toBeUndefined();
        expect(lqi(undefined, {disabled: true})).toBeUndefined();
        expect(deviceHealth(dimmer("on")).linkQuality).toBeUndefined();
    });
});

describe("battery", () => {
    const battery = (state: string) => deviceHealth([z2m("sensor.den_remote_battery", "battery", state, {deviceClass: "battery"}), events()]);

    it("is the sensor with the battery device class, in percent", () => {
        expect(battery("84")).toEqual({offline: false, battery: 84});
        expect(battery("84.6").battery).toBe(85);
    });

    it("is low under 20 %", () => {
        expect(batteryLow(battery("19"))).toBe(true);
        expect(batteryLow(battery("20"))).toBe(false);
        expect(batteryLow(battery("0"))).toBe(true);
    });

    it("says nothing while it is unknown or unavailable, and then is not low", () => {
        expect(battery("unknown").battery).toBeUndefined();
        expect(batteryLow(battery("unknown"))).toBe(false);
        expect(battery("unavailable")).toEqual({offline: true});
    });

    it("is not a battery's voltage, which has another device class", () => {
        expect(deviceHealth([z2m("sensor.den_remote_battery_voltage", "battery_voltage", "2.9", {deviceClass: "voltage"})]).battery).toBeUndefined();
    });
});

describe("what a device in trouble is told as", () => {
    it("says Offline before a low battery, in a word and among its problems", () => {
        expect(healthWord({offline: true, battery: 5})).toBe("Offline");
        expect(healthWord({offline: false, battery: 5})).toBe("Battery low");
        expect(healthWord({offline: false, battery: 50, lastSeen: "2026-11-29T11:58:00.000Z", linkQuality: 20})).toBeNull();
        expect(healthProblems({offline: true, battery: 5})).toEqual([OFFLINE, "Battery low: 5 %."]);
        expect(healthProblems({offline: false})).toEqual([]);
    });
});

describe("the demo house's device list", () => {
    const wall = (snap: HaSnapshot, name: string) => listDevices(snap).find((d) => d.name === name);

    it("has the unplugged dimmer as offline, among its problems, though its events entity is still unknown", () => {
        const snap = demo();
        const d = wall(snap, "Unplugged dimmer");
        expect(d?.health).toEqual({offline: true});
        expect(d?.problems).toEqual([OFFLINE]);
        expect(snap.states[d?.eventsEntity ?? ""]?.state).toBe("unknown");
    });

    it("has no other wall device as offline, or with a problem of its health", () => {
        const others = listDevices(demo()).filter((d) => d.name !== "Unplugged dimmer");
        expect(others.filter((d) => d.health.offline)).toEqual([]);
        expect(others.flatMap((d) => d.problems).filter((p) => /offline|battery/i.test(p))).toEqual([]);
    });

    it("says when a device was last seen and how well where its sensors are enabled, and nothing where they are not", () => {
        const snap = demo();
        const seen = wall(snap, "Keypad 9")?.health;
        expect(seen?.offline).toBe(false);
        expect(Date.parse(seen?.lastSeen ?? "")).toBeLessThanOrEqual(NOW);
        expect(Date.parse(seen?.lastSeen ?? "")).toBeGreaterThan(NOW - 2 * 3600_000);
        expect(seen?.linkQuality).toBeGreaterThanOrEqual(40);
        // its sensors are in the entity registry, disabled, as Zigbee2MQTT makes them
        expect(snap.entities.find((e) => e.entity_id === "sensor.keypad_1_last_seen")?.disabled_by).toBe("integration");
        expect(wall(snap, "Keypad 1")?.health).toEqual({offline: false});
    });

    it("has a remote low on battery among those that need attention, and the others' batteries as they are", () => {
        const remotes = Object.fromEntries(listRemotes(demo()).map((r) => [r.name, r]));
        expect(remotes["Office remote"].health).toMatchObject({offline: false, battery: 12});
        expect(remotes["Office remote"].problems).toEqual(["Battery low: 12 %."]);
        expect(remotes["Living room remote"].health).toMatchObject({offline: false, battery: 84});
        expect(remotes["Living room remote"].problems).toEqual([]);
        expect(remotes["Bedroom remote"].health.battery).toBe(61);
    });

    it("moves a device under its problems when its entities go unavailable, and back when they return", () => {
        const snap = demo();
        const d = wall(snap, "Dimmer 3");
        expect(d?.problems).toEqual([]);
        const mine = snap.entities.filter((e) => e.device_id === d?.id && !e.disabled_by && !e.unique_id.endsWith("_control4_event"));
        const before = Object.fromEntries(mine.map((e) => [e.entity_id, snap.states[e.entity_id]]));
        for (const e of mine) snap.states[e.entity_id] = {state: "unavailable", attributes: {}};
        expect(wall(snap, "Dimmer 3")?.problems).toEqual([OFFLINE]);
        expect(healthOf(snap, d?.id ?? "").offline).toBe(true);
        Object.assign(snap.states, before);
        expect(wall(snap, "Dimmer 3")?.problems).toEqual([]);
    });
});

describe("what open pages are told about", () => {
    it("is a device going offline or coming back, and a battery's level, not when it was last seen or how well", () => {
        const snap = demo();
        const marks = healthMarks(snap);
        const set = (entity: string, state: string) => {
            snap.states[entity] = {...snap.states[entity], state};
        };
        set("sensor.keypad_9_last_seen", new Date(NOW + 60_000).toISOString());
        set("sensor.keypad_9_linkquality", "77");
        expect(healthMarks(snap)).toBe(marks);
        set("sensor.office_remote_battery", "11");
        expect(healthMarks(snap)).not.toBe(marks);
        set("sensor.office_remote_battery", "12");
        expect(healthMarks(snap)).toBe(marks);
        for (const e of snap.entities) if (e.device_id === (9).toString(16).padStart(32, "0") && snap.states[e.entity_id]) set(e.entity_id, "unavailable");
        expect(healthMarks(snap)).not.toBe(marks);
    });

    it("has a line for each Control4 device and remote, and none for any other device", () => {
        const snap = demo();
        const lines = healthMarks(snap).split("\n");
        expect(lines).toHaveLength(listDevices(snap).length + listRemotes(snap).length);
        snap.devices.push({...snap.devices[0], id: "f".repeat(32), model_id: "Some lamp"});
        expect(healthMarks(snap).split("\n")).toHaveLength(lines.length);
    });

    it("looks again only for a change to or from unavailable, or of a battery: not for each press, light or sensor", () => {
        const s = (state: string, attributes: Record<string, unknown> = {}) => ({state, attributes});
        expect(mayChangeHealth(s("on"), s("unavailable"))).toBe(true);
        expect(mayChangeHealth(s("unavailable"), s("off"))).toBe(true);
        expect(mayChangeHealth(undefined, s("unavailable"))).toBe(true);
        expect(mayChangeHealth(s("unavailable"), null)).toBe(true);
        expect(mayChangeHealth(s("84", {device_class: "battery"}), s("83", {device_class: "battery"}))).toBe(true);
        // an events entity's state is the time of each press; a last_seen sensor's changes with every message
        expect(mayChangeHealth(s("2026-11-29T11:58:00+00:00"), s("2026-11-29T11:59:00+00:00"))).toBe(false);
        expect(mayChangeHealth(s("off"), s("on"))).toBe(false);
        expect(mayChangeHealth(s("unavailable"), s("unavailable"))).toBe(false);
        // a battery that reports the same level again
        expect(mayChangeHealth(s("84", {device_class: "battery"}), s("84", {device_class: "battery", voltage: 2.9}))).toBe(false);
    });
});
