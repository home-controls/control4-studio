/**
 * The automation configs a save replaced, kept as JSON files (the last KEEP per automation) in the add-on's /data, so
 * an earlier set-up can be brought back into the editor.
 */

import fs from "node:fs";
import path from "node:path";

import type {StoredConfig} from "./save";

/** How many earlier configs are kept per automation. */
const KEEP = 10;

/** One kept config. */
export interface Backup {
    /** When it was replaced (ISO time). */
    at: string;
    config: StoredConfig;
}

/** Where backups are written and read. */
export interface Backups {
    write(id: string, config: StoredConfig): void;
    list(id: string): Backup[];
}

/** No backups. */
export const noBackups: Backups = {write: () => {}, list: () => []};

/** Backups in memory, until the server stops (the demo, the tests). */
export function memoryBackups(): Backups {
    const kept = new Map<string, Backup[]>();
    return {
        write(id, config) {
            const list = [{at: new Date().toISOString(), config: structuredClone(config)}, ...(kept.get(id) ?? [])];
            kept.set(id, list.slice(0, KEEP));
        },
        list: (id) => structuredClone(kept.get(id) ?? []),
    };
}

const safe = (id: string) => id.replace(/[^a-z0-9_]/gi, "_");

/** Backups as files under `dir`, one folder per automation. */
export function fileBackups(dir: string): Backups {
    return {
        write(id, config) {
            const folder = path.join(dir, safe(id));
            fs.mkdirSync(folder, {recursive: true});
            const at = new Date().toISOString();
            fs.writeFileSync(path.join(folder, `${at.replace(/[:.]/g, "-")}.json`), JSON.stringify({at, config}, null, 2));
            const files = fs
                .readdirSync(folder)
                .filter((f) => f.endsWith(".json"))
                .sort();
            for (const f of files.slice(0, Math.max(0, files.length - KEEP))) fs.rmSync(path.join(folder, f));
        },
        list(id) {
            const folder = path.join(dir, safe(id));
            if (!fs.existsSync(folder)) return [];
            return fs
                .readdirSync(folder)
                .filter((f) => f.endsWith(".json"))
                .sort()
                .reverse()
                .flatMap((f) => {
                    try {
                        return [JSON.parse(fs.readFileSync(path.join(folder, f), "utf8")) as Backup];
                    } catch {
                        return [];
                    }
                });
        },
    };
}
