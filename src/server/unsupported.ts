/**
 * The Control4 devices Studio can't set up, and why: a model neither c4_device nor c4_remote takes, or one control4-z2m
 * doesn't know yet. A device control4-z2m can't name joins as its generic model (C4-Zigbee) until its check-in arrives,
 * and stays that way if the check-in names a model this build doesn't support; its "Reported model" reading says which.
 * Listed so that no Control4 device in Home Assistant is left out of Studio without a word.
 *
 * A Control4 device Home Assistant has through another integration (ZHA, the Control4 integration) is listed too, with
 * that as why, unless it is the same Zigbee device as one in Zigbee2MQTT: an entry ZHA left behind when the device moved
 * to Zigbee2MQTT would otherwise show the device twice, once set up and once not (issue #119).
 */
import contract from "../../contract/control4-z2m.json";
import {profileOf, remoteProfileOf} from "../model/profiles";
import type {UnsupportedDevice} from "../model/unsupported";
import {type DeviceEntry, type HaSnapshot, ieeeOf} from "./inventory";

export type {UnsupportedDevice};

/** control4-z2m's model for a device it can't name yet (GENERIC_MODEL there). */
export const GENERIC_MODEL = "C4-Zigbee";

/** The models control4-z2m supports, by the model Home Assistant shows (each alias reports as its model). */
const Z2M_MODELS: ReadonlySet<string> = new Set(contract.models.map((m) => m.model));

/** The "Reported model" reading control4-z2m gives a device it can't name, as Zigbee2MQTT names it in Home Assistant. */
const REPORTED_MODEL = /_reported_model(_zigbee2mqtt)?$/;

/** Whether a device registry entry is a Control4 one: control4-z2m names Control4 as every device's manufacturer. */
const isControl4 = (manufacturer: string | null, modelId: string | null) => manufacturer === "Control4" || (!!modelId && /^(C4|LOZ)-/.test(modelId));

/** A C4-Zigbee device's reported model, when its check-in has named one. */
function reportedModelOf(snap: HaSnapshot, deviceId: string): string | null {
    for (const e of snap.entities) {
        if (e.device_id !== deviceId || e.disabled_by || !REPORTED_MODEL.test(e.unique_id)) continue;
        const s = snap.states[e.entity_id]?.state;
        if (s && s !== "unknown" && s !== "unavailable") return s;
    }
    return null;
}

/** A Zigbee IEEE as 0x and 16 lowercase hex digits, from 00:0f:ff:…, 0x000fff… or 000fff…; null if it isn't one. */
function asIeee(id: string): string | null {
    const hex = id.replace(/^0x/i, "").replace(/[:-]/g, "").toLowerCase();
    return /^[0-9a-f]{16}$/.test(hex) ? `0x${hex}` : null;
}

/** A device's Zigbee IEEE as any integration records it: Zigbee2MQTT's identifier, ZHA's, or a zigbee connection. */
function zigbeeIeeeOf(d: DeviceEntry): string | null {
    const z2m = ieeeOf(d);
    if (z2m) return z2m;
    for (const [kind, id] of [...(d.connections ?? []), ...d.identifiers]) {
        const ieee = kind === "zigbee" || kind === "zha" ? asIeee(id) : null;
        if (ieee) return ieee;
    }
    return null;
}

/** The integrations other than Zigbee2MQTT a Control4 device may be in Home Assistant through, by domain, in words. */
const INTEGRATIONS: Readonly<Record<string, string>> = {zha: "ZHA", control4: "the Control4 integration", mqtt: "MQTT"};

/** The integration a device is in Home Assistant through, from its first identifier's domain, in words. */
function integrationOf(d: DeviceEntry): string {
    const domain = d.identifiers[0]?.[0];
    return domain ? (INTEGRATIONS[domain] ?? `the ${domain} integration`) : "another integration";
}

/** Why a Control4 device Home Assistant has through an integration other than Zigbee2MQTT isn't set up here. */
export function whyElsewhere(integration: string): string {
    return `Home Assistant has it through ${integration}, not Zigbee2MQTT, and Studio sets up the devices control4-z2m runs. If it has moved to Zigbee2MQTT, this entry is left over: delete it in Home Assistant.`;
}

/** Why a model can't be set up in Studio, in plain words. */
export function whyUnsupported(model: string, reportedModel: string | null): string {
    if (model === GENERIC_MODEL)
        return reportedModel
            ? `It checked in as a ${reportedModel}, which this control4-z2m doesn't support yet. Update control4-z2m, or ask for the model to be added.`
            : "control4-z2m doesn't know its model yet. Press one of its buttons so it checks in, or set its model in Zigbee2MQTT (c4_model).";
    if (Z2M_MODELS.has(model)) return `control4-z2m supports the ${model}, but Studio's blueprints can't set it up yet.`;
    return `Neither control4-z2m nor Studio knows the ${model}.`;
}

/** Every Control4 device that neither c4_device nor c4_remote takes, sorted by area then name. */
export function listUnsupported(snap: HaSnapshot): UnsupportedDevice[] {
    const areas = new Map(snap.areas.map((a) => [a.area_id, a.name]));
    const inZ2m = new Set(snap.devices.map(ieeeOf).filter((i) => i !== null));
    const out: UnsupportedDevice[] = [];
    for (const d of snap.devices) {
        if (!isControl4(d.manufacturer, d.model_id || d.model) || profileOf(d.model_id) || remoteProfileOf(d.model_id)) continue;
        const z2m = ieeeOf(d) !== null;
        if (!z2m) {
            // the same Zigbee device as one in Zigbee2MQTT, left behind in another integration: Zigbee2MQTT's is the one
            const ieee = zigbeeIeeeOf(d);
            if (ieee && inZ2m.has(ieee)) continue;
        }
        const model = d.model_id || d.model || GENERIC_MODEL;
        const reportedModel = z2m && model === GENERIC_MODEL ? reportedModelOf(snap, d.id) : null;
        out.push({
            id: d.id,
            name: d.name_by_user || d.name || model,
            area: (d.area_id && areas.get(d.area_id)) || null,
            model,
            reportedModel,
            why: z2m ? whyUnsupported(model, reportedModel) : whyElsewhere(integrationOf(d)),
            testable: z2m,
        });
    }
    const key = (s: UnsupportedDevice) => `${s.area ?? "￿"}\u0000${s.name}`.toLowerCase();
    return out.sort((x, y) => key(x).localeCompare(key(y)));
}
