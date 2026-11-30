/**
 * A blueprint's earlier copies: what each install of Studio's copy, and each copy put back, replaced in Home Assistant.
 * The last KEEP are kept for each of the blueprints Studio installs, as files in the add-on's /data/blueprint-backups
 * (`<time>-<blueprint>.yaml`, as they have always been named) or in memory (the demo, the tests). Installing a copy and
 * putting one back are the same write: the replaced copy is kept first, then the new one goes in through the store.
 */

import fs from "node:fs";
import path from "node:path";

import type {BlueprintCopy} from "../model/blueprint-status";
import {atOf, BackupError, freeTime, KEEP, type Keeper, memoryKept, replacing, STAMP, stampOf} from "./backups";
import {blueprintContent, inputDifferences, saysStudios, sha256} from "./blueprint-check";
import type {InstalledBlueprint, Store, StudioBlueprint} from "./store";

export type {BlueprintCopy};

/** The blueprints Studio installs, and keeps earlier copies of. */
export const STUDIO_BLUEPRINTS: readonly StudioBlueprint[] = ["c4_device", "c4_remote", "c4_kp_led_notify"];

/** One kept copy of a blueprint. */
export interface BlueprintBackup {
    /** When it was replaced (ISO time). */
    at: string;
    yaml: string;
}

/** Where a blueprint's earlier copies are written and read. */
export interface BlueprintBackups extends Keeper<StudioBlueprint> {
    /** Keeps a copy, and answers when (its `at` in the list). Nothing older is removed until `prune`. */
    write(blueprint: StudioBlueprint, yaml: string): string;
    /** The kept copies, newest first. */
    list(blueprint: StudioBlueprint): BlueprintBackup[];
}

/** Earlier copies in memory, until the server stops (the demo, the tests). */
export function memoryBlueprintBackups(): BlueprintBackups {
    const kept = memoryKept<string>();
    return {...kept, list: (blueprint) => kept.list(blueprint).map((b) => ({at: b.at, yaml: b.value}))};
}

/** Earlier copies as files in `dir`, all three blueprints' side by side: `2026-01-02T03-04-05-678Z-c4_device.yaml`. */
export function fileBlueprintBackups(dir: string): BlueprintBackups {
    const fileOf = (blueprint: StudioBlueprint, at: string) => path.join(dir, `${stampOf(at)}-${blueprint}.yaml`);
    /** A blueprint's files, oldest first: the time each name starts with sorts them. */
    const filesOf = (blueprint: StudioBlueprint) => {
        const name = new RegExp(`^${STAMP}-${blueprint}\\.yaml$`);
        return fs.existsSync(dir)
            ? fs
                  .readdirSync(dir)
                  .filter((f) => name.test(f))
                  .sort()
            : [];
    };
    return {
        write(blueprint, yaml) {
            fs.mkdirSync(dir, {recursive: true});
            const at = freeTime((t) => fs.existsSync(fileOf(blueprint, t)));
            fs.writeFileSync(fileOf(blueprint, at), yaml);
            return at;
        },
        remove(blueprint, at) {
            if (new RegExp(`^${STAMP}$`).test(stampOf(at))) fs.rmSync(fileOf(blueprint, at), {force: true});
        },
        prune(blueprint) {
            const files = filesOf(blueprint);
            for (const f of files.slice(0, Math.max(0, files.length - KEEP))) fs.rmSync(path.join(dir, f));
        },
        list(blueprint) {
            return filesOf(blueprint)
                .reverse()
                .flatMap((f) => {
                    try {
                        return [{at: atOf(f.slice(0, -`-${blueprint}.yaml`.length)), yaml: fs.readFileSync(path.join(dir, f), "utf8")}];
                    } catch {
                        return [];
                    }
                });
        },
    };
}

/** What a copy says (as a hash) and how it differs from Studio's. */
type Read = Pick<BlueprintCopy, "studios" | "onlyCopy" | "onlyStudio" | "changedDefaults"> & {says: string};
/** Each copy as it was read, by the two texts: a kept copy never changes, and reading a blueprint is slow. */
const read = new Map<string, Read>();
/** What a blueprint says, as a hash: the same for a copy Home Assistant rewrote when it saved it. Its text's, when it isn't YAML. */
const saysOf = (yaml: string) => sha256(blueprintContent(yaml) ?? yaml);

function readCopy(yaml: string, bundled: string): Read {
    const key = `${sha256(bundled)} ${sha256(yaml)}`;
    let copy = read.get(key);
    if (!copy) {
        const content = blueprintContent(yaml);
        const studios = yaml === bundled || saysStudios(content, bundled);
        const d = studios ? {onlyInstalled: [], onlyBundled: [], changedDefaults: []} : inputDifferences(yaml, bundled);
        copy = {says: sha256(content ?? yaml), studios, onlyCopy: d.onlyInstalled, onlyStudio: d.onlyBundled, changedDefaults: d.changedDefaults};
        read.set(key, copy);
    }
    return copy;
}

/**
 * A blueprint's earlier copies as the page lists them, newest first: when each was replaced, whether Home Assistant has
 * it now (`installed` is its copy's text, when Studio can read it), and how it differs from Studio's copy (`bundled`).
 * Other requests are answered between two copies read for the first time.
 */
export async function copiesOf(
    backups: BlueprintBackups,
    blueprint: StudioBlueprint,
    installed: string | undefined,
    bundled: string,
): Promise<BlueprintCopy[]> {
    const theirs = installed === undefined ? undefined : saysOf(installed);
    const copies: BlueprintCopy[] = [];
    for (const b of backups.list(blueprint)) {
        const before = read.size;
        const {says, ...differs} = readCopy(b.yaml, bundled);
        copies.push({at: b.at, current: says === theirs, ...differs});
        if (read.size > before) await new Promise((next) => setImmediate(next));
    }
    return copies;
}

/** What installing a copy answers: done, or why not. */
export type InstallResult = {ok: true} | {ok: false; status: 400 | 404 | 500 | 501; error: string};

/** A blueprint in Home Assistant, as an install finds it. */
export interface Installing {
    blueprint: StudioBlueprint;
    /** Its path under blueprints/automation, where Home Assistant has it or would put it. */
    path: string;
    /** Its text there now; undefined when Home Assistant has none, or Studio can't read it (nothing to keep). */
    replaced: string | undefined;
    /** Reads it again, to tell whether an install that failed left it as it was. */
    read: InstalledBlueprint;
}

/**
 * Installs a copy of a blueprint through the store, with the copy it replaces kept first (backups.ts, `replacing`):
 * nothing is installed when that can't be written (500), and an install Home Assistant refuses, which is thrown on,
 * leaves no copy behind. `sourceUrl` is where Home Assistant then says the blueprint came from.
 */
export async function installCopy(store: Store, backups: BlueprintBackups, at: Installing, yaml: string, sourceUrl?: string): Promise<InstallResult> {
    if (!store.installBlueprint) return {ok: false, status: 501, error: "This server can't install blueprints."};
    const install = store.installBlueprint.bind(store);
    const replaced = at.replaced;
    try {
        await replacing({
            backups,
            id: at.blueprint,
            keep: () => (replaced === undefined ? undefined : backups.write(at.blueprint, replaced)),
            write: () => install(at.path, yaml, sourceUrl),
            unchanged: async () => (await at.read(at.path)) === replaced,
        });
    } catch (e) {
        if (e instanceof BackupError) return {ok: false, status: 500, error: e.message};
        throw e;
    }
    return {ok: true};
}

/**
 * Puts an earlier copy back: the copy kept at `time` (as the list names it) is installed as an install of Studio's is,
 * with the copy it replaces kept first. It goes in as it was, saying itself where it came from.
 */
export async function putBack(store: Store, backups: BlueprintBackups, at: Installing, time: unknown): Promise<InstallResult> {
    if (typeof time !== "string") return {ok: false, status: 400, error: "The page sent a request this server can't read."};
    const copy = backups.list(at.blueprint).find((b) => b.at === time);
    if (!copy) return {ok: false, status: 404, error: `No such earlier copy of ${at.blueprint}. Reload to see the ones Studio has.`};
    return installCopy(store, backups, at, copy.yaml);
}
