/**
 * Whether Home Assistant's copy of a blueprint Studio edits (c4_device, c4_remote) is the one Studio was built with:
 * the same text (by hash), or the same blueprint as Home Assistant rewrites it when it saves one; and if not, which
 * inputs one has and the other lacks, and which defaults differ. Studio edits the inputs it knows; automations run on
 * the blueprint Home Assistant has.
 */

import {createHash} from "node:crypto";

import {parseDocument} from "yaml";

import type {BlueprintStatus} from "../model/blueprint-status";
import {INPUT_TAG, readCatalogue} from "../model/catalogue";

export type {BlueprintStatus};

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Selector settings Home Assistant's schemas hold as lists, though a blueprint may give one value. */
const LISTED = new Set(["domain", "device_class"]);

/** A selector's settings as Home Assistant keeps them, less the defaults it fills in. */
function selectorContent(kind: string, settings: unknown): unknown {
    if (!isRecord(settings)) return settings ?? {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(settings)) {
        if (v === false) continue;
        if (LISTED.has(k) && typeof v === "string") out[k] = [v];
        else if (k === "filter" && Array.isArray(v)) out[k] = v.map((f) => selectorContent("filter", f));
        else out[k] = v;
    }
    if (kind === "number") {
        if (out.step === 1) delete out.step;
        if (out.mode === "slider") delete out.mode;
    }
    return out;
}

/** `node` with every selector's settings as selectorContent gives them, and objects' keys sorted. */
function canonical(node: unknown, key = ""): unknown {
    if (Array.isArray(node)) return node.map((x) => canonical(x));
    if (!isRecord(node)) return node;
    if (key === "selector")
        return Object.fromEntries(
            Object.keys(node)
                .sort()
                .map((kind) => [kind, canonical(selectorContent(kind, node[kind]))]),
        );
    return Object.fromEntries(
        Object.keys(node)
            .sort()
            .map((k) => [k, canonical(node[k], k)]),
    );
}

/**
 * What a blueprint says, without what Home Assistant writes into one it saves (blueprint/save, as Studio's install
 * uses): it writes the YAML out again in its own style, adds `source_url`, and fills in each selector's defaults
 * (multiple, multiline, reorder, custom_value and sort as false; a number's step 1 and mode slider; a domain or device
 * class as a list). Undefined when the text isn't YAML.
 */
export function blueprintContent(yaml: string): string | undefined {
    const doc = parseDocument(yaml, {customTags: [INPUT_TAG as never], uniqueKeys: true});
    if (doc.errors.length) return undefined;
    const data = doc.toJS() as Record<string, unknown>;
    if (isRecord(data.blueprint)) delete data.blueprint.source_url;
    return JSON.stringify(canonical(data));
}

type CatalogueInputs = ReturnType<typeof readCatalogue>["inputs"];

/**
 * Studio's own copies, read once each: what one says and its inputs. They never change while the add-on runs, and
 * reading a blueprint is slow (c4_device is 2,000 lines), so every comparison reads only the other copy.
 */
const studios = new Map<string, {content: string | undefined; inputs: CatalogueInputs}>();
function studiosCopy(bundled: string) {
    let read = studios.get(bundled);
    if (!read) {
        read = {content: blueprintContent(bundled), inputs: readCatalogue(bundled).inputs};
        studios.set(bundled, read);
    }
    return read;
}

/** Whether a blueprint says what Studio's copy says, given what it says (blueprintContent). */
export const saysStudios = (content: string | undefined, bundled: string) => content !== undefined && content === studiosCopy(bundled).content;

/** The inputs only one of a blueprint and Studio's copy has, and the defaults that differ; none when it can't be read as a blueprint. */
export function inputDifferences(installed: string, bundled: string): Pick<BlueprintStatus, "onlyInstalled" | "onlyBundled" | "changedDefaults"> {
    let theirs: CatalogueInputs;
    try {
        theirs = readCatalogue(installed).inputs;
    } catch {
        return {onlyInstalled: [], onlyBundled: [], changedDefaults: []};
    }
    const ours = studiosCopy(bundled).inputs;
    return {
        onlyInstalled: [...theirs.keys()].filter((k) => !ours.has(k)),
        onlyBundled: [...ours.keys()].filter((k) => !theirs.has(k)),
        changedDefaults: [...ours.keys()].filter((k) => theirs.has(k) && JSON.stringify(ours.get(k)?.default) !== JSON.stringify(theirs.get(k)?.default)),
    };
}

/** The two blueprints compared: identical text or content, or the inputs that differ. */
export function compareBlueprints(path: string, installed: string | undefined, bundled: string, bundledVersion: string): BlueprintStatus {
    const bundledHash = sha256(bundled);
    const base = {path, bundledHash, bundledVersion, onlyInstalled: [], onlyBundled: [], changedDefaults: []};
    if (installed === undefined) return {...base, readable: false, same: false};
    const installedHash = sha256(installed);
    if (installedHash === bundledHash) return {...base, readable: true, same: true, installedHash};
    if (saysStudios(blueprintContent(installed), bundled)) return {...base, readable: true, same: true, installedHash};
    return {...base, readable: true, same: false, installedHash, ...inputDifferences(installed, bundled)};
}
