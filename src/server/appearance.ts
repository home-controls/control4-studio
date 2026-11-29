/**
 * Each device's look as Studio keeps it (its finish and keycap engravings, src/model/appearance.ts): one JSON file in
 * the add-on's /data, or memory for the demo and the tests. Home Assistant never sees it.
 */

import fs from "node:fs";
import path from "node:path";

import {type Appearance, cleanAppearance} from "../model/appearance";

/** Where device looks are read and written, by HA device id. */
export interface Appearances {
    all(): Record<string, Appearance>;
    get(id: string): Appearance | null;
    /** Sets a device's look (cleaned: what Studio wouldn't keep is dropped); null or nothing left removes it. */
    set(id: string, look: unknown): Appearance | null;
}

function keep(read: () => Record<string, Appearance>, write: (all: Record<string, Appearance>) => void): Appearances {
    return {
        all: () => structuredClone(read()),
        get: (id) => structuredClone(read()[id] ?? null),
        set(id, look) {
            const all = read();
            const clean = cleanAppearance(look);
            if (clean) all[id] = clean;
            else delete all[id];
            write(all);
            return structuredClone(clean);
        },
    };
}

/** Looks in memory, until the server stops. */
export function memoryAppearances(start: Record<string, Appearance> = {}): Appearances {
    let held = structuredClone(start);
    return keep(
        () => held,
        (all) => {
            held = all;
        },
    );
}

/** Looks in one JSON file, written whole through a temporary file so a crash can't leave half of it. */
export function fileAppearances(file: string): Appearances {
    let held: Record<string, Appearance> | undefined;
    const read = () => {
        if (held) return held;
        try {
            const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
            held = {};
            for (const [id, v] of Object.entries(raw)) {
                const clean = cleanAppearance(v);
                if (clean) held[id] = clean;
            }
        } catch {
            held = {};
        }
        return held;
    };
    return keep(read, (all) => {
        held = all;
        fs.mkdirSync(path.dirname(file), {recursive: true});
        const tmp = `${file}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(all, null, 2));
        fs.renameSync(tmp, file);
    });
}
