// LED alerts on a device's page (#59): an alert's inputs read and written back (src/model/led-alert.ts), and the alerts
// of a device listed, saved and removed through a store (src/server/led-alerts.ts), on the demo house.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import type {Inputs} from "../src/model/device-config";
import {alertButtons, alertProblems, alertSummary, buttonsText, colourName, newAlert, readAlert, writeAlert} from "../src/model/led-alert";
import {type Backups, memoryBackups} from "../src/server/backups";
import {demoSnapshot} from "../src/server/demo";
import {listDevices} from "../src/server/inventory";
import {alertsOf, removeAlert, saveAlert} from "../src/server/led-alerts";
import {configHash} from "../src/server/save";
import {demoStore, type Store} from "../src/server/store";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_kp_led_notify.yaml"), "utf8"));
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));

/** The alert two of a house's own alerts are: one device's bottom LED, solid, until it clears. */
const GARAGE: Inputs = {
    keypads: ["d1"],
    watch_entities: ["binary_sensor.garage_open_after_dark"],
    trigger_to: "on",
    hold: "until_clear",
    buttons: "2",
    effect: "solid",
    color: "red",
    brightness: 60,
    priority: 30,
};

describe("an LED alert's inputs", () => {
    it("reads what an automation sets, with the blueprint's defaults for the rest", () => {
        expect(readAlert(GARAGE, catalogue)).toEqual({
            devices: ["d1"],
            watch: ["binary_sensor.garage_open_after_dark"],
            state: "on",
            hold: "until_clear",
            buttons: "2",
            effect: "solid",
            color: "red",
            speed: 800,
            count: 3,
            leadIn: 0,
            duration: 0,
            brightness: 60,
            nightBrightness: 0,
            night: "",
            priority: 30,
            mute: [],
        });
    });

    it("writes back what it read unchanged, and only what was edited", () => {
        expect(writeAlert(readAlert(GARAGE, catalogue), GARAGE, catalogue)).toEqual(GARAGE);
        const edited = {...readAlert(GARAGE, catalogue), leadIn: 6, night: "input_boolean.night_mode", nightBrightness: 15};
        expect(writeAlert(edited, GARAGE, catalogue)).toEqual({...GARAGE, lead_in: 6, night_entity: "input_boolean.night_mode", night_brightness: 15});
        // an input the editor doesn't know is kept
        expect(writeAlert(readAlert({...GARAGE, later: 1}, catalogue), {...GARAGE, later: 1}, catalogue)).toEqual({...GARAGE, later: 1});
        // no Night entity is the input's empty default: left out, or [] where it was set
        const night = {...GARAGE, night_entity: "input_boolean.night_mode"};
        expect(writeAlert({...readAlert(night, catalogue), night: ""}, night, catalogue)).toEqual({...GARAGE, night_entity: []});
    });

    it("writes a new alert with only what differs from the blueprint's defaults", () => {
        const alert = {...newAlert("d1", catalogue), watch: ["binary_sensor.door"], color: "amber"};
        expect(writeAlert(alert, {}, catalogue)).toEqual({keypads: ["d1"], watch_entities: ["binary_sensor.door"], color: "amber"});
    });

    it("says what an alert needs before it can be saved", () => {
        expect(alertProblems(newAlert("d1", catalogue))).toEqual(["Pick what it watches."]);
        expect(alertProblems({...newAlert("d1", catalogue), devices: [], watch: ["x.y"], state: " ", buttons: ""})).toEqual([
            "Pick a device to show it on.",
            "Say which state shows it.",
            "Pick its LEDs.",
        ]);
        // a doorbell's event entity, in cycles mode, plays on any change
        expect(alertProblems({...newAlert("d1", catalogue), watch: ["event.doorbell"], hold: "cycles", state: ""})).toEqual([]);
    });

    it("reads its LEDs as the device's Buttons: names, a paddle's top and bottom, and slots on every model but the KC120277", () => {
        expect(alertButtons("all", "C4-DIM1-Z")).toBe("all");
        expect(alertButtons("button_3, button_1", "C4-KC120277")).toEqual([1, 3]);
        expect(alertButtons("bottom", "C4-DIM1-Z")).toEqual([2]);
        expect(alertButtons("1, 3 5", "C4-KP6-Z")).toEqual([1, 3, 5]);
        // a KC120277's slots aren't its Buttons; nor is anything else the page can't pick
        expect(alertButtons("2", "C4-KC120277")).toBeNull();
        expect(alertButtons("led_7", "C4-KP6-Z")).toBeNull();
        expect(alertButtons("", "C4-KP6-Z")).toBeNull();
        expect([buttonsText("all"), buttonsText([3, 1])]).toEqual(["all", "button_1, button_3"]);
    });

    it("says what it does in a sentence", () => {
        const labels = ["Top", "Bottom"];
        const nameOf = (e: string) => ({"binary_sensor.garage_open_after_dark": "Garage open after dark", "binary_sensor.door": "Door"})[e] ?? e;
        expect(alertSummary(readAlert(GARAGE, catalogue), labels, "C4-DIM1-Z", nameOf)).toBe("Shows red on Bottom while Garage open after dark is on");
        const washer = {...readAlert(GARAGE, catalogue), color: "warm_white", leadIn: 6, watch: ["binary_sensor.door", "x.y"], buttons: "all"};
        expect(alertSummary(washer, labels, "C4-DIM1-Z", nameOf)).toBe("Blinks 6 times, then shows warm white on every LED while Door or x.y is on");
        const bell = {...readAlert(GARAGE, catalogue), hold: "cycles" as const, count: 1, effect: "blink", state: "", buttons: "button_1"};
        expect(alertSummary(bell, labels, "C4-DIM1-Z", nameOf)).toBe("Blinks red on Top 1 time when Garage open after dark changes");
        expect([colourName("warm_white"), colourName("#ff8800")]).toEqual(["Warm white", "#ff8800"]);
    });
});

/** The demo house, and a device of it by name. */
async function house(name: string) {
    const store = demoStore(() => demoSnapshot(fixtures));
    const device = listDevices(await store.snapshot()).find((d) => d.name === name);
    if (!device) throw new Error(`no demo device ${name}`);
    return {store, device};
}
const hashOf = async (store: Store, id: string) => configHash(await store.storedConfig(id));
const inputsOf = async (store: Store, id: string) => (await store.storedConfig(id))?.use_blueprint?.input;

describe("a device's LED alerts", () => {
    it("lists the alerts that show on it, and the other devices a shared one shows on", async () => {
        const {store, device} = await house("Dimmer 12");
        const keypad = listDevices(await store.snapshot()).find((d) => d.name === "Keypad 1");
        const alerts = alertsOf(await store.snapshot(), device.id, catalogue);
        expect(alerts.map((a) => [a.alias, a.alert.watch, a.alsoOn])).toEqual([
            ["Front door unlocked", ["lock.front_door"], [{id: keypad?.id, name: "Keypad 1"}]],
        ]);
        expect(alertsOf(await store.snapshot(), (await house("Dimmer 2")).device.id, catalogue).map((a) => [a.alias, a.alert.leadIn, a.alsoOn])).toEqual([
            ["Washer finished", 6, []],
        ]);
    });

    it("saves an edit, keeping the old automation as a backup, and stops when it changed since the page read it", async () => {
        const {store, device} = await house("Dimmer 20");
        const [view] = alertsOf(await store.snapshot(), device.id, catalogue);
        const backups = memoryBackups();
        const before = await store.storedConfig(view.id);
        const baseHash = await hashOf(store, view.id);
        const alert = {...view.alert, leadIn: 4, night: "input_boolean.night_mode", nightBrightness: 10};
        const saved = await saveAlert(store, catalogue, device.id, {id: view.id, alias: "Garage door left open", alert, baseHash}, backups);
        expect(saved).toMatchObject({ok: true, id: view.id, created: false});
        expect(await inputsOf(store, view.id)).toMatchObject({lead_in: 4, night_entity: "input_boolean.night_mode", night_brightness: 10, buttons: "2"});
        expect((await store.storedConfig(view.id))?.alias).toBe("Garage door left open");
        expect(backups.list(view.id)[0].config).toEqual(before);
        // the page still holds the old hash
        expect(await saveAlert(store, catalogue, device.id, {id: view.id, alias: "x", alert, baseHash})).toMatchObject({ok: false, status: 409});
    });

    it("makes a new alert, named for what it is, with an id no automation has", async () => {
        const {store, device} = await house("New 6-button keypad");
        const alert = {...newAlert(device.id, catalogue), watch: ["binary_sensor.garage_door"], color: "red", buttons: buttonsText([6])};
        const saved = await saveAlert(store, catalogue, device.id, {alias: "Garage door open", alert, baseHash: "none"});
        expect(saved).toMatchObject({ok: true, created: true, id: "c4_led_alert_garage_door_open_2"});
        const stored = await store.storedConfig("c4_led_alert_garage_door_open_2");
        expect(stored?.use_blueprint).toEqual({
            path: "control4/c4_kp_led_notify.yaml",
            input: {keypads: [device.id], watch_entities: ["binary_sensor.garage_door"], buttons: "button_6", color: "red"},
        });
        expect(alertsOf(await store.snapshot(), device.id, catalogue).map((a) => a.alias)).toEqual(["Garage door open"]);
    });

    it("refuses an alert it can't save: not on this device, on a device without LEDs, unfinished, or unreadable", async () => {
        const {store, device} = await house("Dimmer 20");
        const snap = await store.snapshot();
        const [view] = alertsOf(snap, device.id, catalogue);
        const fan = listDevices(snap).find((d) => d.model === "C4-4SF120");
        const other = listDevices(snap).find((d) => d.name === "Dimmer 3");
        const base = {alias: "x", baseHash: "none"};
        expect(await saveAlert(store, catalogue, other?.id ?? "", {...base, id: view.id, alert: view.alert})).toMatchObject({ok: false, status: 404});
        expect(await saveAlert(store, catalogue, fan?.id ?? "", {...base, alert: {...view.alert, devices: [fan?.id]}})).toMatchObject({ok: false, status: 404});
        expect(await saveAlert(store, catalogue, device.id, {...base, alert: {...view.alert, devices: [device.id, fan?.id]}})).toMatchObject({
            ok: false,
            status: 400,
            error: "An alert shows only on Control4 devices with LEDs.",
        });
        expect(await saveAlert(store, catalogue, device.id, {...base, alert: {...view.alert, watch: []}})).toMatchObject({
            ok: false,
            error: "Pick what it watches.",
        });
        expect(await saveAlert(store, catalogue, device.id, {...base, alert: {...view.alert, speed: "fast"}})).toMatchObject({ok: false, status: 400});
        expect(await saveAlert(store, catalogue, device.id, {...base, alias: " ", alert: view.alert})).toMatchObject({
            ok: false,
            error: "Give the alert a name.",
        });
    });

    it("takes a shared alert off one device, and keeps it on the others", async () => {
        const {store, device} = await house("Dimmer 12");
        const [view] = alertsOf(await store.snapshot(), device.id, catalogue);
        const backups = memoryBackups();
        const removed = await removeAlert(store, catalogue, device.id, view.id, {baseHash: await hashOf(store, view.id)}, backups);
        expect(removed).toMatchObject({ok: true, id: view.id});
        expect(removed.ok && removed.deleted).toBeFalsy();
        expect((await inputsOf(store, view.id))?.keypads).toEqual(view.alsoOn.map((d) => d.id));
        expect(alertsOf(await store.snapshot(), device.id, catalogue)).toEqual([]);
        expect(backups.list(view.id)).toHaveLength(1);
    });

    it("deletes an alert that shows on this device only, after keeping a backup, unless it changed since the page read it", async () => {
        const {store, device} = await house("Dimmer 2");
        const [view] = alertsOf(await store.snapshot(), device.id, catalogue);
        const backups = memoryBackups();
        const before = await store.storedConfig(view.id);
        expect(await removeAlert(store, catalogue, device.id, view.id, {baseHash: "stale"}, backups)).toMatchObject({ok: false, status: 409});
        expect(await store.storedConfig(view.id)).toBeDefined();
        expect(await removeAlert(store, catalogue, device.id, view.id, {baseHash: configHash(before)}, backups)).toMatchObject({ok: true, deleted: true});
        expect(await store.storedConfig(view.id)).toBeUndefined();
        expect((await store.snapshot()).automationIds).not.toContain(view.id);
        expect(backups.list(view.id)[0].config).toEqual(before);
        expect(await removeAlert(store, catalogue, device.id, view.id, {baseHash: "none"})).toMatchObject({ok: false, status: 404});
    });

    it("leaves no backup of an edit, a removal or a deletion Home Assistant refused", async () => {
        const refusal = async () => {
            throw new Error("Home Assistant refused");
        };
        // an edit is a save; taking an alert off one of its devices is one too (Dimmer 12's), off its only device a deletion
        for (const name of ["Dimmer 20", "Dimmer 12"]) {
            const {store, device} = await house(name);
            const [view] = alertsOf(await store.snapshot(), device.id, catalogue);
            const backups = memoryBackups();
            const before = await store.storedConfig(view.id);
            const baseHash = configHash(before);
            const refusing: Store = {...store, save: refusal, deleteAutomation: refusal};
            const edit = {id: view.id, alias: view.alias, alert: {...view.alert, leadIn: 4}, baseHash};
            expect(await saveAlert(refusing, catalogue, device.id, edit, backups), name).toMatchObject({ok: false, status: 502});
            expect(await removeAlert(refusing, catalogue, device.id, view.id, {baseHash}, backups), name).toMatchObject({ok: false, status: 502});
            expect(await store.storedConfig(view.id), name).toEqual(before);
            expect(backups.list(view.id), name).toEqual([]);
        }
        // a deletion Home Assistant refused says what it said
        const {store, device} = await house("Dimmer 2");
        const [view] = alertsOf(await store.snapshot(), device.id, catalogue);
        const backups = memoryBackups();
        const before = await store.storedConfig(view.id);
        const refusing: Store = {...store, deleteAutomation: refusal};
        expect(await removeAlert(refusing, catalogue, device.id, view.id, {baseHash: configHash(before)}, backups)).toEqual({
            ok: false,
            status: 502,
            error: "Home Assistant refused",
        });
        expect(await store.storedConfig(view.id)).toEqual(before);
        expect(backups.list(view.id)).toEqual([]);
    });

    it("deletes nothing when the backup can't be kept, and says why", async () => {
        const {store, device} = await house("Dimmer 2");
        const [view] = alertsOf(await store.snapshot(), device.id, catalogue);
        const before = await store.storedConfig(view.id);
        const full: Backups = {
            ...memoryBackups(),
            write: () => {
                throw new Error("EROFS: read-only file system");
            },
        };
        expect(await removeAlert(store, catalogue, device.id, view.id, {baseHash: configHash(before)}, full)).toEqual({
            ok: false,
            status: 500,
            error: "Nothing was changed: Studio couldn't keep a copy of what this replaces (EROFS: read-only file system).",
        });
        expect(await store.storedConfig(view.id)).toEqual(before);
    });
});
