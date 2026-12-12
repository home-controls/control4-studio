/**
 * The Control4 devices Studio can't set up, and why: a model neither c4_device nor c4_remote takes, or one control4-z2m
 * doesn't know yet. A device control4-z2m can't name joins as its generic model (C4-Zigbee) until its check-in arrives,
 * and stays that way if the check-in names a model this build doesn't support; its "Reported model" reading says which.
 * Listed so that no Control4 device in Home Assistant is left out of Studio without a word.
 */
import contract from "../../contract/control4-z2m.json";
import {profileOf, remoteProfileOf} from "../model/profiles";
import type {UnsupportedDevice} from "../model/unsupported";
import type {HaSnapshot} from "./inventory";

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
    const out: UnsupportedDevice[] = [];
    for (const d of snap.devices) {
        if (!isControl4(d.manufacturer, d.model_id) || profileOf(d.model_id) || remoteProfileOf(d.model_id)) continue;
        const model = d.model_id || d.model || GENERIC_MODEL;
        const reportedModel = model === GENERIC_MODEL ? reportedModelOf(snap, d.id) : null;
        out.push({
            id: d.id,
            name: d.name_by_user || d.name || model,
            area: (d.area_id && areas.get(d.area_id)) || null,
            model,
            reportedModel,
            why: whyUnsupported(model, reportedModel),
        });
    }
    const key = (s: UnsupportedDevice) => `${s.area ?? "￿"}\u0000${s.name}`.toLowerCase();
    return out.sort((x, y) => key(x).localeCompare(key(y)));
}
