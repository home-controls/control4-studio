/**
 * Whether Home Assistant's c4_device blueprint is the one Studio was built with: the same text (by hash), and if not,
 * which inputs one has and the other lacks, and which defaults differ. Studio edits the inputs it knows; automations
 * run on the blueprint Home Assistant has.
 */

import {createHash} from "node:crypto";

import type {BlueprintStatus} from "../model/blueprint-status";
import {readCatalogue} from "../model/catalogue";

export type {BlueprintStatus};

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** The two blueprints compared: identical text, or the inputs that differ. */
export function compareBlueprints(path: string, installed: string | undefined, bundled: string, bundledVersion: string): BlueprintStatus {
    const bundledHash = sha256(bundled);
    const base = {path, bundledHash, bundledVersion, onlyInstalled: [], onlyBundled: [], changedDefaults: []};
    if (installed === undefined) return {...base, readable: false, same: false};
    const installedHash = sha256(installed);
    if (installedHash === bundledHash) return {...base, readable: true, same: true, installedHash};
    let theirs: ReturnType<typeof readCatalogue>["inputs"] | undefined;
    try {
        theirs = readCatalogue(installed).inputs;
    } catch {
        theirs = undefined;
    }
    const ours = readCatalogue(bundled).inputs;
    if (!theirs) return {...base, readable: true, same: false, installedHash};
    return {
        ...base,
        readable: true,
        same: false,
        installedHash,
        onlyInstalled: [...theirs.keys()].filter((k) => !ours.has(k)),
        onlyBundled: [...ours.keys()].filter((k) => !theirs.has(k)),
        changedDefaults: [...ours.keys()].filter((k) => theirs.has(k) && JSON.stringify(ours.get(k)?.default) !== JSON.stringify(theirs.get(k)?.default)),
    };
}
