/**
 * Each device's look as Studio keeps it (its finish and keycap engravings, src/model/appearance.ts): one JSON file in
 * the add-on's /data, or memory for the demo and the tests. Home Assistant never sees it.
 */

import fs from "node:fs";

import {type Appearance, cleanAppearance} from "../model/appearance";
import {writeWhole} from "./backups";
import {logWarning} from "./server-log";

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
            // a copy: what is held changes only once it is written
            const all = {...read()};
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

/**
 * Looks in one JSON file, written whole. One that is there but can't be read is kept beside it as `<file>.unreadable`,
 * since the next look set writes the file again without what it had.
 */
export function fileAppearances(file: string): Appearances {
    let held: Record<string, Appearance> | undefined;
    const read = () => {
        if (held) return held;
        try {
            const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
            const all: Record<string, Appearance> = {};
            for (const [id, v] of Object.entries(raw)) {
                const clean = cleanAppearance(v);
                if (clean) all[id] = clean;
            }
            held = all;
        } catch (e) {
            held = {};
            if (fs.existsSync(file)) {
                let kept = `kept as ${file}.unreadable`;
                try {
                    fs.copyFileSync(file, `${file}.unreadable`);
                } catch (why) {
                    kept = `and not kept: ${(why as Error).message}`;
                }
                logWarning(`Control4 Studio: the devices' finishes and engravings couldn't be read (${(e as Error).message}), ${kept}`);
            }
        }
        return held;
    };
    return keep(read, (all) => {
        writeWhole(file, JSON.stringify(all, null, 2));
        held = all;
    });
}
