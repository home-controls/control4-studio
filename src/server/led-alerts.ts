/**
 * The LED alerts on a device's page: the c4_kp_led_notify automations that show on it, each read as the editor shows
 * it and saying which other devices it shows on; and saving one (a new one, or an edit) or removing it from the
 * device, with the stale check, the backup and the read-back every Studio save has (store.ts saveSetUp). Removing it
 * from the last device it shows on deletes the automation, with a backup of it kept (none when Home Assistant refuses).
 */

import type {Catalogue} from "../model/catalogue";
import {ALERT_BLUEPRINT, type AlertView, alertProblems, type LedAlert, readAlert, writeAlert} from "../model/led-alert";
import {profileOf} from "../model/profiles";
import {BackupError, type Backups, noBackups, replacing} from "./backups";
import {type C4Automation, type HaSnapshot, listDevices} from "./inventory";
import {configHash, type SavePlan, type StoredConfig, slug} from "./save";
import {type SaveResult, type Store, saveSetUp} from "./store";

export type {AlertView};

/** What a page's save of an alert sends. */
export interface AlertSaveRequest {
    /** The alert's automation id; none for a new alert. */
    id?: string;
    /** Its name. */
    alias: string;
    alert: LedAlert;
    /** The hash of the stored config the editor started from ("none" for a new alert). */
    baseHash: string;
}

/** The devices an alert's inputs name. */
const devicesOf = (a: C4Automation, catalogue: Catalogue) => readAlert(a.inputs, catalogue).devices;

/** The LED alerts that show on a device, by name. */
export function alertsOf(snap: HaSnapshot, deviceId: string, catalogue: Catalogue): AlertView[] {
    const names = new Map(listDevices(snap).map((d) => [d.id, d.name]));
    return snap.ledAlerts
        .filter((a) => devicesOf(a, catalogue).includes(deviceId))
        .map((a) => {
            const alert = readAlert(a.inputs, catalogue);
            const reads = [...alert.watch, ...alert.mute, ...(alert.night ? [alert.night] : [])];
            return {
                id: a.id,
                entityId: a.entity_id,
                alias: a.alias,
                enabled: a.enabled,
                alert,
                alsoOn: alert.devices.filter((d) => d !== deviceId).map((d) => ({id: d, name: names.get(d) ?? "A device Studio doesn't list"})),
                // whether it shows now: the device's drawing shows it (src/model/alert-preview.ts)
                states: Object.fromEntries(reads.flatMap((e) => (snap.states[e] ? [[e, snap.states[e].state]] : []))),
            };
        })
        .sort((x, y) => x.alias.localeCompare(y.alias));
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const strings = (x: unknown) => Array.isArray(x) && x.every((s) => typeof s === "string");

function validAlert(a: unknown): a is LedAlert {
    if (!isRecord(a)) return false;
    const texts = ["state", "buttons", "effect", "color", "night"].every((k) => typeof a[k] === "string");
    const numbers = ["speed", "count", "leadIn", "duration", "brightness", "nightBrightness", "priority"].every(
        (k) => typeof a[k] === "number" && Number.isFinite(a[k]),
    );
    return texts && numbers && strings(a.devices) && strings(a.watch) && strings(a.mute) && (a.hold === "until_clear" || a.hold === "cycles");
}

function validRequest(body: unknown): body is AlertSaveRequest {
    return (
        isRecord(body) &&
        typeof body.baseHash === "string" &&
        typeof body.alias === "string" &&
        (body.id === undefined || typeof body.id === "string") &&
        validAlert(body.alert)
    );
}

/** The Control4 devices whose LEDs an alert can show on. */
const ledDevices = (snap: HaSnapshot) => new Map(listDevices(snap).flatMap((d) => (profileOf(d.model)?.leds ? [[d.id, d] as const] : [])));

/**
 * The automation to write for an alert: an existing one keeps everything but its name and inputs; a new one gets its
 * name, the blueprint path, and an id no other automation has (`c4_led_alert_<name>`).
 */
export function planAlertSave(o: {
    existing: {id: string; config: StoredConfig} | undefined;
    alias: string;
    alert: LedAlert;
    catalogue: Catalogue;
    /** The c4_kp_led_notify blueprint's path as Home Assistant knows it, for a new alert. */
    blueprintPath: string | undefined;
    takenIds: ReadonlySet<string>;
}): SavePlan {
    const alias = o.alias.trim();
    if (o.existing) {
        const {config} = o.existing;
        const input = writeAlert(o.alert, config.use_blueprint?.input ?? {}, o.catalogue);
        return {id: o.existing.id, created: false, config: {...config, ...(alias ? {alias} : {}), use_blueprint: {...config.use_blueprint, input}}};
    }
    if (!o.blueprintPath) throw new Error("Home Assistant doesn't have the c4_kp_led_notify blueprint: install Studio's copy from this page first.");
    if (!alias) throw new Error("Give the alert a name.");
    const stem = `c4_led_alert_${slug(alias)}`;
    let id = stem;
    for (let n = 2; o.takenIds.has(id); n++) id = `${stem}_${n}`;
    return {
        id,
        created: true,
        config: {
            alias,
            description: "An LED alert, set up in Control4 Studio.",
            use_blueprint: {path: o.blueprintPath, input: writeAlert(o.alert, {}, o.catalogue)},
        },
    };
}

/**
 * Saves an alert from a device's page: a new one, or an edit of one that shows on the device. Its devices must be
 * Control4 devices with LEDs, or ones it already had.
 */
export async function saveAlert(store: Store, catalogue: Catalogue, deviceId: string, body: unknown, backups: Backups = noBackups): Promise<SaveResult> {
    if (!validRequest(body)) return {ok: false, status: 400, error: "The editor sent an alert this server can't read."};
    const snap = await store.snapshot();
    const leds = ledDevices(snap);
    if (!leds.has(deviceId)) return {ok: false, status: 404, error: "No such Control4 device with LEDs."};
    const existing = body.id === undefined ? undefined : snap.ledAlerts.find((a) => a.id === body.id);
    if (body.id !== undefined && (!existing || !devicesOf(existing, catalogue).includes(deviceId)))
        return {ok: false, status: 404, error: "No such LED alert on this device. Reload to see its alerts."};
    const had = new Set(existing ? devicesOf(existing, catalogue) : []);
    if (body.alert.devices.some((d) => !leds.has(d) && !had.has(d)))
        return {ok: false, status: 400, error: "An alert shows only on Control4 devices with LEDs."};
    const problems = alertProblems(body.alert);
    if (problems.length) return {ok: false, status: 400, error: problems.join(" ")};
    return saveSetUp(
        store,
        {
            existingId: existing?.id,
            baseHash: body.baseHash,
            what: "LED alert",
            plan: async (current) =>
                planAlertSave({
                    existing: existing && current ? {id: existing.id, config: current} : undefined,
                    alias: body.alias,
                    alert: body.alert,
                    catalogue,
                    blueprintPath: await store.blueprintPath(snap, ALERT_BLUEPRINT),
                    takenIds: new Set(snap.automationIds),
                }),
        },
        backups,
    );
}

/**
 * Takes an alert off a device: an alert that shows on other devices too is saved without this one; one that shows on
 * this device only is deleted, with a backup of it kept (backups.ts, `replacing`: none when Home Assistant refuses, and
 * nothing is deleted when the backup can't be written). Both stop when the alert changed since the page read it.
 */
export async function removeAlert(
    store: Store,
    catalogue: Catalogue,
    deviceId: string,
    alertId: string,
    body: unknown,
    backups: Backups = noBackups,
): Promise<SaveResult> {
    if (!isRecord(body) || typeof body.baseHash !== "string") return {ok: false, status: 400, error: "The page sent a request this server can't read."};
    const snap = await store.snapshot();
    const a = snap.ledAlerts.find((x) => x.id === alertId);
    if (!a || !devicesOf(a, catalogue).includes(deviceId))
        return {ok: false, status: 404, error: "No such LED alert on this device. Reload to see its alerts."};
    const alert = readAlert(a.inputs, catalogue);
    const others = alert.devices.filter((d) => d !== deviceId);
    if (others.length)
        return saveSetUp(
            store,
            {
                existingId: a.id,
                baseHash: body.baseHash,
                what: "LED alert",
                plan: async (current) => {
                    if (!current) throw new Error("This LED alert's automation was removed in Home Assistant.");
                    return planAlertSave({
                        existing: {id: a.id, config: current},
                        alias: "",
                        alert: {...readAlert(current.use_blueprint?.input ?? {}, catalogue), devices: others},
                        catalogue,
                        blueprintPath: undefined,
                        takenIds: new Set(),
                    });
                },
            },
            backups,
        );
    if (!store.deleteAutomation) return {ok: false, status: 400, error: "This server can't delete automations."};
    const current = await store.storedConfig(a.id);
    if (configHash(current) !== body.baseHash)
        return {
            ok: false,
            status: 409,
            error: "This LED alert's automation changed in Home Assistant since you opened it. Reload to see the new version.",
        };
    const remove = store.deleteAutomation.bind(store);
    try {
        await replacing({
            backups,
            id: a.id,
            keep: () => (current ? backups.write(a.id, current) : undefined),
            write: () => remove(a.id),
            unchanged: async () => configHash(await store.storedConfig(a.id)) === body.baseHash,
        });
    } catch (e) {
        return {ok: false, status: e instanceof BackupError ? 500 : 502, error: (e as Error).message};
    }
    return {ok: true, id: a.id, created: false, baseHash: "none", deleted: true};
}
