/**
 * Export and import of what Studio keeps for itself (src/model/studio-export.ts has the file and the rules): each
 * device's finish and engravings (appearance.ts), and the earlier versions of each automation (backups.ts). The export
 * reads; nothing is changed by it. The import reads a file's text, works out what it would change against the house
 * as it is now, and only with `apply` writes it: looks through `looks.set`, which cleans them once more, and earlier
 * versions under the automation the device has here, each under its own time, then the oldest beyond the last KEEP go.
 * A file Studio can't read is refused whole, with nothing changed.
 */

import type {Catalogue} from "../model/catalogue";
import {readAlert} from "../model/led-alert";
import {type HereDevice, type ImportSummary, type KeptDevice, planImport, readExport, type StudioExport, writeExport} from "../model/studio-export";
import type {Appearances} from "./appearance";
import {type Backups, KEEP} from "./backups";
import {type HaSnapshot, listDevices} from "./inventory";
import {listRemotes} from "./remotes";

/** What an import reads and writes: the house, and what Studio keeps. */
export interface Kept {
    snap: HaSnapshot;
    looks: Appearances;
    backups: Backups;
    /** c4_kp_led_notify's inputs, to read which devices an alert shows on. */
    alertCatalogue: Catalogue;
}

/** The house's devices, remotes and LED alerts, each with what Studio keeps for it. */
function keptOf({snap, looks, backups, alertCatalogue}: Kept) {
    const all = looks.all();
    const earlier = (automation: string | null | undefined) => (automation ? backups.list(automation) : []);
    const devices = listDevices(snap);
    const named = new Map(devices.map((d) => [d.id, d]));
    const kept = (d: {id: string; ieee: string | null; name: string; model: string; automation: {id: string} | null}, look: boolean): KeptDevice => ({
        ieee: d.ieee,
        id: d.id,
        name: d.name,
        model: d.model,
        appearance: look ? (all[d.id] ?? null) : null,
        automation: d.automation?.id ?? null,
        earlier: earlier(d.automation?.id),
    });
    return {
        devices: devices.map((d) => kept(d, true)),
        remotes: listRemotes(snap).map((r) => kept(r, false)),
        alerts: snap.ledAlerts.map((a) => ({
            id: a.id,
            name: a.alias,
            devices: readAlert(a.inputs, alertCatalogue).devices.map((id) => {
                const d = named.get(id);
                return {ieee: d?.ieee ?? null, id, name: d?.name ?? "", model: d?.model ?? ""};
            }),
            earlier: earlier(a.id),
        })),
    };
}

/** The export: what Studio keeps for this house, as the file (`studio` is this Studio's version). */
export function exportFile(kept: Kept, studio: string, now = Date.now()): StudioExport {
    return writeExport({studio, now, ...keptOf(kept)});
}

/** The export's name as a file, with the day it was written. */
export const exportName = (file: StudioExport) => `control4-studio-export-${file.exported.slice(0, 10)}.json`;

/** What an import answers: what it would change (or, applied, what it changed), or why not. */
export type ImportResult = {ok: true; applied: boolean; summary: ImportSummary} | {ok: false; status: 400 | 500; error: string};

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/**
 * An import, from what the page sends: `{text, replace, apply}`. `text` is the file as it was read, so a file that
 * isn't JSON is refused here, in the same words as any other that isn't Studio's. Without `apply` nothing is changed:
 * the answer is what an import would do. With it, the same is worked out again against the house as it is now, and
 * written. Importing a file a second time finds everything here, and changes nothing.
 */
export function importFile(kept: Kept, body: unknown, now = Date.now()): ImportResult {
    if (!isRecord(body) || typeof body.text !== "string") return {ok: false, status: 400, error: "The page sent a request this server can't read."};
    const read = readExport(body.text, {now});
    if (!read.ok) return {ok: false, status: 400, error: `${read.error} Nothing was changed.`};
    const house = keptOf(kept);
    const here = (d: KeptDevice): HereDevice => ({...d, kept: d.earlier.map((v) => v.at)});
    const plan = planImport({
        file: read.file,
        refused: read.refused,
        here: {
            devices: house.devices.map(here),
            remotes: house.remotes.map(here),
            alerts: house.alerts.map((a) => ({id: a.id, name: a.name, kept: a.earlier.map((v) => v.at)})),
        },
        replace: body.replace === true,
        keep: KEEP,
    });
    if (body.apply !== true) return {ok: true, applied: false, summary: plan.summary};
    try {
        for (const {id, look} of plan.looks) kept.looks.set(id, look);
        for (const {automation, add} of plan.versions) {
            for (const v of add) kept.backups.add(automation, v.at, v.config);
            kept.backups.prune(automation);
        }
    } catch (e) {
        // each write is whole and an import leaves what is here alone, so the same file finishes what this one began
        const why = e instanceof Error ? e.message : String(e);
        return {
            ok: false,
            status: 500,
            error: `Studio couldn't write everything from the file (${why}). What it wrote stays: import the file again to finish.`,
        };
    }
    return {ok: true, applied: true, summary: plan.summary};
}
