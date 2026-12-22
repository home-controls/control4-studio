/**
 * The automation configs a save replaced, kept as JSON files (the last KEEP per automation) in the add-on's /data, so
 * an earlier set-up can be brought back into the editor. And what every backup of Studio's has in common, these and a
 * blueprint's earlier copies (blueprint-backups.ts): the last KEEP are kept, and a write to Home Assistant goes through
 * `replacing`, which keeps what the write replaces and takes the copy back when Home Assistant refused the write.
 * An import (export-import.ts) adds configs that were kept elsewhere, each under the time it was kept there.
 */

import fs from "node:fs";
import path from "node:path";

import type {StoredConfig} from "./save";

/** How many earlier copies are kept: per automation, and per blueprint. */
export const KEEP = 10;

/** One kept config. */
export interface Backup {
    /** When it was replaced (ISO time). */
    at: string;
    config: StoredConfig;
}

/** What every kind of backup does once the write it was kept for is over. */
export interface Keeper<K extends string = string> {
    /** Takes back the copy `write` kept at `at`: Home Assistant refused the write it was for. */
    remove(id: K, at: string): void;
    /** Removes all but the last KEEP. */
    prune(id: K): void;
}

/** Where backups are written and read. */
export interface Backups extends Keeper {
    /** Keeps a config, and answers when (its `at` in the list). Nothing older is removed until `prune`. */
    write(id: string, config: StoredConfig): string;
    /** The kept configs, newest first. */
    list(id: string): Backup[];
    /**
     * Keeps a config that was kept elsewhere, under its own time (an import). False, and nothing is kept, when one is kept
     * at that time already, or the time isn't one Studio writes. Nothing older is removed until `prune`.
     */
    add(id: string, at: string, config: StoredConfig): boolean;
}

/** No backups. */
export const noBackups: Backups = {write: () => "", remove: () => {}, prune: () => {}, list: () => [], add: () => false};

/** A time as it is in a file's name (`2026-01-02T03-04-05-678Z`), and back. */
export const stampOf = (at: string) => at.replace(/[:.]/g, "-");
export const atOf = (stamp: string) => stamp.replace(/T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, "T$1:$2:$3.$4Z");
/** A time in a file's name, as a pattern. */
export const STAMP = String.raw`\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z`;

/** Whether `at` is a time as Studio writes one (`2026-01-02T03:04:05.678Z`): what a kept copy's time, and its file's name, is made of. */
export function isTime(at: string): boolean {
    const t = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at) ? Date.parse(at) : Number.NaN;
    return !Number.isNaN(t) && new Date(t).toISOString() === at;
}

/** Now, as an ISO time no kept copy has yet: a millisecond later when two are kept in the same one. */
export function freeTime(taken: (at: string) => boolean, now = Date.now()): string {
    let t = now;
    while (taken(new Date(t).toISOString())) t++;
    return new Date(t).toISOString();
}

/** Copies in memory, newest first, until the server stops (the demo, the tests): what both kinds of backup keep there. */
export function memoryKept<T>(): Keeper & {
    write(id: string, value: T): string;
    list(id: string): {at: string; value: T}[];
    /** Keeps a copy under a time of its own, in its place by time; false when one is kept at that time already. */
    add(id: string, at: string, value: T): boolean;
} {
    const kept = new Map<string, {at: string; value: T}[]>();
    const of = (id: string) => kept.get(id) ?? [];
    return {
        write(id, value) {
            const at = freeTime((t) => of(id).some((b) => b.at === t));
            kept.set(id, [{at, value: structuredClone(value)}, ...of(id)]);
            return at;
        },
        add(id, at, value) {
            if (!isTime(at) || of(id).some((b) => b.at === at)) return false;
            kept.set(
                id,
                [...of(id), {at, value: structuredClone(value)}].sort((a, b) => (a.at < b.at ? 1 : -1)),
            );
            return true;
        },
        remove(id, at) {
            kept.set(
                id,
                of(id).filter((b) => b.at !== at),
            );
        },
        prune(id) {
            kept.set(id, of(id).slice(0, KEEP));
        },
        list: (id) => structuredClone(of(id)),
    };
}

/** Backups in memory, until the server stops (the demo, the tests). */
export function memoryBackups(): Backups {
    const kept = memoryKept<StoredConfig>();
    return {...kept, list: (id) => kept.list(id).map((b) => ({at: b.at, config: b.value}))};
}

/** Writes a file whole, through a temporary one beside it, so a full disk or a crash can't leave half of it under its name. */
export function writeWhole(file: string, text: string): void {
    fs.mkdirSync(path.dirname(file), {recursive: true});
    const tmp = `${file}.tmp`;
    try {
        fs.writeFileSync(tmp, text);
        fs.renameSync(tmp, file);
    } catch (e) {
        fs.rmSync(tmp, {force: true});
        throw e;
    }
}

const safe = (id: string) => id.replace(/[^a-z0-9_]/gi, "_");

/** Backups as files under `dir`, one folder per automation. */
export function fileBackups(dir: string): Backups {
    const folderOf = (id: string) => path.join(dir, safe(id));
    const fileOf = (id: string, at: string) => path.join(folderOf(id), `${stampOf(at)}.json`);
    /** An automation's backup files, oldest first. */
    const filesOf = (id: string) =>
        fs.existsSync(folderOf(id))
            ? fs
                  .readdirSync(folderOf(id))
                  .filter((f) => f.endsWith(".json"))
                  .sort()
            : [];
    return {
        write(id, config) {
            const at = freeTime((t) => fs.existsSync(fileOf(id, t)));
            writeWhole(fileOf(id, at), JSON.stringify({at, config}, null, 2));
            return at;
        },
        add(id, at, config) {
            if (!isTime(at) || fs.existsSync(fileOf(id, at))) return false;
            writeWhole(fileOf(id, at), JSON.stringify({at, config}, null, 2));
            return true;
        },
        remove(id, at) {
            if (new RegExp(`^${STAMP}$`).test(stampOf(at))) fs.rmSync(fileOf(id, at), {force: true});
        },
        prune(id) {
            const files = filesOf(id);
            for (const f of files.slice(0, Math.max(0, files.length - KEEP))) fs.rmSync(path.join(folderOf(id), f));
        },
        list(id) {
            return filesOf(id)
                .reverse()
                .flatMap((f) => {
                    try {
                        return [JSON.parse(fs.readFileSync(path.join(folderOf(id), f), "utf8")) as Backup];
                    } catch {
                        return [];
                    }
                });
        },
    };
}

/** A copy of what a write would replace couldn't be kept, so the write was never sent. */
export class BackupError extends Error {
    constructor(cause: unknown) {
        super(`Nothing was changed: Studio couldn't keep a copy of what this replaces (${cause instanceof Error ? cause.message : String(cause)}).`);
        this.name = "BackupError";
    }
}

/**
 * A write to Home Assistant, with what it replaces kept.
 *
 * `keep` writes the copy first and answers its time (undefined when there is nothing to keep), so nothing is ever
 * replaced without one: when the copy can't be written, the write is never sent, and this throws a BackupError.
 *
 * A write that fails is thrown on as it was. Its copy is taken back when `unchanged` says Home Assistant still has what
 * it had, so a write Home Assistant refused uses none of the KEEP; when that can't be told, the copy stays. Only a write
 * that went through removes the oldest copies.
 */
export async function replacing<K extends string, T>(o: {
    backups: Keeper<K>;
    id: K;
    keep: () => string | undefined;
    write: () => Promise<T>;
    unchanged: () => Promise<boolean>;
}): Promise<T> {
    let at: string | undefined;
    try {
        at = o.keep();
    } catch (e) {
        throw new BackupError(e);
    }
    let written: T;
    try {
        written = await o.write();
    } catch (e) {
        try {
            if (at !== undefined && (await o.unchanged())) o.backups.remove(o.id, at);
        } catch {
            // not known to be unchanged, or the copy wouldn't go: one copy too many is the safe side
        }
        throw e;
    }
    try {
        if (at !== undefined) o.backups.prune(o.id);
    } catch {
        // the write went through and its copy is kept; the next write removes the oldest
    }
    return written;
}
