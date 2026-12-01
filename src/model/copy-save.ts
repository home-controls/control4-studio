/**
 * Saving a copy on several devices, one after the other, each the way its own page saves it: the set-up the copy gave
 * it, with the hash of the automation the copy was worked out from, so a device whose automation changed since is
 * refused and says so while the others go through. What saves is the caller's (the page's saveDevice, which is the
 * server's: the stale check, the earlier version kept, the read-back). Nothing is saved twice or hidden: every device
 * has its line.
 */

import type {DeviceConfig} from "./device-config";

/** One device a copy is saved on. */
export interface CopySave {
    id: string;
    name: string;
    /** Its set-up after the copy. */
    config: DeviceConfig;
    /** The hash of its automation as the copy read it ("none" for a device that has none: saving makes one). */
    baseHash: string;
}

/** What a save answers, as far as a copy needs it. */
export type CopySaved = {ok: true; created: boolean} | {ok: false; error: string};

/** What became of one device's copy. */
export type CopyOutcome = {id: string; name: string} & ({saved: true; created: boolean} | {saved: false; error: string});

/** Saves each copy in turn. One that is refused, or whose save throws, is that device's line; the rest still go. */
export async function saveCopies(copies: readonly CopySave[], save: (copy: CopySave) => Promise<CopySaved>): Promise<CopyOutcome[]> {
    const out: CopyOutcome[] = [];
    for (const copy of copies) {
        const {id, name} = copy;
        try {
            const r = await save(copy);
            out.push(r.ok ? {id, name, saved: true, created: r.created} : {id, name, saved: false, error: r.error});
        } catch (e) {
            out.push({id, name, saved: false, error: (e as Error).message});
        }
    }
    return out;
}

/** The outcomes in a sentence: "Saved on 3 devices", and which weren't and why. */
export function outcomeWords(outcomes: readonly CopyOutcome[]): string {
    const saved = outcomes.filter((o) => o.saved).length;
    const failed = outcomes.flatMap((o) => (o.saved ? [] : [`${o.name} (${o.error})`]));
    const done = `Saved on ${saved} device${saved === 1 ? "" : "s"}`;
    return failed.length ? `${done}. Not saved: ${failed.join("; ")}` : done;
}
