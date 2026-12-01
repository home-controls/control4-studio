/**
 * What Studio keeps for itself, as one file a person can carry: each device's finish and keycap engravings
 * (appearance.ts), and the earlier versions of each automation Studio saved (a device's, a remote's, an LED alert's).
 * The stable and pre-release add-ons each keep their own, and so does every Home Assistant: the file takes it from one
 * to another. The automations themselves are not in it: they are Home Assistant's, and its own backup covers them.
 * Nor are the blueprints' earlier copies: a blueprint is the rules every device runs, each copy is over 100 kB, and a
 * file should not be a way to put rules into a house that nobody reads on the way in.
 *
 * The file names each device by its Zigbee address as well as by Home Assistant's device id, with its name and model:
 * an import finds a device by its address first, so the file still fits after the device was paired again or the
 * house moved, and a device that isn't there can be listed by name. Earlier versions are kept under the device (or
 * remote) whose automation they were, not under the automation's id, which may be another one elsewhere. An LED alert
 * has no device of its own (it shows on several): it is found by its automation's id, else by its name when exactly
 * one alert there has it. Earlier versions of an automation the house no longer has (an alert that was deleted) are
 * not in the file: there is nothing left to keep them under.
 *
 * Reading a file trusts nothing in it (`readExport`): everything is cleaned as Studio's own saves are, what can't be
 * kept is left out and said, and a file that isn't Studio's, is damaged or is from a newer Studio is refused whole.
 * `planImport` then says what an import would change, before anything is: a finish or an engraving in the file fills
 * what is empty here, and replaces a different one only when asked to; earlier versions are added by their time, never
 * twice, and each automation keeps its last few. Nothing here is ever removed for not being in the file, and importing
 * the same file again changes nothing. Pure: the server reads and writes (src/server/export-import.ts).
 */

import {type Appearance, cleanAppearance} from "./appearance";

/** What the file says it is, and the version of its shape this Studio writes. */
export const EXPORT_FORMAT = "control4-studio-export";
export const EXPORT_VERSION = 1;

/**
 * The largest import the server reads, in bytes of the request that carries the file. Home Assistant's Supervisor reads
 * at most 16 MiB of a request to an add-on, so anything larger never arrives: this is a little under, so that Studio
 * says so itself. An export is a few kilobytes for each earlier version: ten of them for 100 automations is about 5 MB.
 */
export const IMPORT_MAX_BYTES = 15 * 1024 * 1024;

/** The largest earlier version an import keeps, as JSON: a set-up is a few kilobytes. */
export const VERSION_MAX_CHARS = 256 * 1024;

/** How far ahead of now an earlier version's time may be (a clock that is off): one dated later would never be the oldest. */
const AHEAD_MS = 24 * 60 * 60 * 1000;

/** For a person who opens the file. */
export const ABOUT =
    "What Control4 Studio keeps for itself: each device's finish and keycap engravings, and the earlier versions of each automation it saved. " +
    "The automations themselves are not in this file: they are Home Assistant's, and Home Assistant's own backup covers them. " +
    "The blueprints' earlier copies are not in it either. Import it at the foot of Control4 Studio's device list.";

/** An automation's config as a save replaced it, and when (ISO time, as Studio writes it: `2026-01-02T03:04:05.678Z`). */
export interface ExportedVersion {
    at: string;
    config: Record<string, unknown>;
}

/** How the file names a device: by its Zigbee address and by Home Assistant's id (at least one), for a person by name and model. */
export interface ExportedName {
    ieee: string | null;
    id: string | null;
    name: string;
    model: string;
}

/** One wall device or remote in the file. A remote has no appearance. */
export interface ExportedDevice extends ExportedName {
    appearance?: Appearance;
    /** The id its automation had where the file was written: for a person, not for an import. */
    automation?: string;
    /** Its automation's earlier versions, newest first. */
    earlier?: ExportedVersion[];
}

/** One LED alert in the file: its automation's id and name, the devices it showed on (for a person), and its earlier versions. */
export interface ExportedAlert {
    id: string;
    name: string;
    devices: ExportedName[];
    earlier: ExportedVersion[];
}

/** The file. */
export interface StudioExport {
    format: typeof EXPORT_FORMAT;
    version: number;
    /** The Control4 Studio that wrote it, and when. */
    studio: string;
    exported: string;
    about: string;
    devices: ExportedDevice[];
    remotes: ExportedDevice[];
    alerts: ExportedAlert[];
}

/** A device or a remote as the house has it, with what Studio keeps for it. */
export interface KeptDevice {
    ieee: string | null;
    id: string;
    name: string;
    model: string;
    appearance: Appearance | null;
    /** Its automation's id; null when it has none. */
    automation: string | null;
    /** Its automation's earlier versions. */
    earlier: ExportedVersion[];
}

/** An LED alert as the house has it. */
export interface KeptAlert {
    id: string;
    name: string;
    devices: ExportedName[];
    earlier: ExportedVersion[];
}

const newestFirst = (a: ExportedVersion, b: ExportedVersion) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0);

/** The file for a house: every device, remote and alert Studio keeps something for. One with nothing kept is left out. */
export function writeExport(o: {studio: string; now: number; devices: KeptDevice[]; remotes: KeptDevice[]; alerts: KeptAlert[]}): StudioExport {
    const device = (d: KeptDevice, looks: boolean): ExportedDevice[] => {
        const appearance = looks ? cleanAppearance(d.appearance) : null;
        if (!appearance && d.earlier.length === 0) return [];
        return [
            {
                ieee: d.ieee,
                id: d.id,
                name: d.name,
                model: d.model,
                ...(appearance ? {appearance} : {}),
                ...(d.earlier.length && d.automation ? {automation: d.automation} : {}),
                ...(d.earlier.length ? {earlier: [...d.earlier].sort(newestFirst)} : {}),
            },
        ];
    };
    return {
        format: EXPORT_FORMAT,
        version: EXPORT_VERSION,
        studio: o.studio,
        exported: new Date(o.now).toISOString(),
        about: ABOUT,
        devices: o.devices.flatMap((d) => device(d, true)),
        remotes: o.remotes.flatMap((d) => device(d, false)),
        alerts: o.alerts.filter((a) => a.earlier.length).map((a) => ({id: a.id, name: a.name, devices: a.devices, earlier: [...a.earlier].sort(newestFirst)})),
    };
}

/** What kind of thing an entry in the file is, and the blueprint its automation is of. */
export type Kind = "device" | "remote" | "alert";
const BLUEPRINT: Record<Kind, string> = {device: "c4_device", remote: "c4_remote", alert: "c4_kp_led_notify"};
const WORD: Record<Kind, string> = {device: "device", remote: "remote", alert: "LED alert"};

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
/** A text from the file, on one line and no longer than `max`; empty when it isn't text. */
const lineOf = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A time as Studio writes one, and not ahead of now. */
function timeProblem(at: unknown, now: number): string | undefined {
    if (typeof at !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at)) return "no time Studio can read";
    const t = Date.parse(at);
    if (Number.isNaN(t) || new Date(t).toISOString() !== at) return "no time Studio can read";
    return t > now + AHEAD_MS ? "dated in the future" : undefined;
}

/** Why a config isn't one Studio would have kept for this kind of automation; undefined when it is. */
function configProblem(config: unknown, kind: Kind): string | undefined {
    const uses = isRecord(config) ? config.use_blueprint : undefined;
    const fits =
        isRecord(uses) &&
        typeof uses.path === "string" &&
        new RegExp(`(^|/)${BLUEPRINT[kind]}\\.yaml$`).test(uses.path) &&
        isRecord(uses.input) &&
        ["id", "alias", "description"].every(
            (k) => (config as Record<string, unknown>)[k] === undefined || typeof (config as Record<string, unknown>)[k] === "string",
        );
    if (!fits) return `not a ${BLUEPRINT[kind]} set-up`;
    return JSON.stringify(config).length > VERSION_MAX_CHARS ? "too large" : undefined;
}

/** An entry's earlier versions, newest first, each one cleaned; and how many were left out, by why. */
function readVersions(list: unknown, kind: Kind, now: number): {versions: ExportedVersion[]; left: Map<string, number>} {
    const left = new Map<string, number>();
    const leave = (why: string) => left.set(why, (left.get(why) ?? 0) + 1);
    const versions = new Map<string, ExportedVersion>();
    if (list !== undefined && !Array.isArray(list)) leave("not a list");
    for (const v of Array.isArray(list) ? list : []) {
        const problem = !isRecord(v) ? "not a version" : (timeProblem(v.at, now) ?? configProblem(v.config, kind));
        if (problem) leave(problem);
        else if (versions.has(v.at as string)) leave("the same time twice");
        else versions.set(v.at as string, {at: v.at as string, config: v.config as Record<string, unknown>});
    }
    return {versions: [...versions.values()].sort(newestFirst), left};
}

/** How the file names a device, cleaned; null when it has neither an address nor an id Studio can read. */
function readName(x: unknown): ExportedName | null {
    if (!isRecord(x)) return null;
    const ieee = typeof x.ieee === "string" && /^0x[0-9a-f]{16}$/i.test(x.ieee) ? x.ieee.toLowerCase() : null;
    const id = typeof x.id === "string" && /^[0-9a-f]{32}$/.test(x.id) ? x.id : null;
    if (!ieee && !id) return null;
    return {ieee, id, name: lineOf(x.name, 200), model: lineOf(x.model, 60)};
}

/** How a file of an older version becomes the next version's, one step for each version, taken in turn. */
export type Upgrades = Readonly<Record<number, (file: Record<string, unknown>) => Record<string, unknown>>>;
/** None yet: version 1 is the first. A version 2 adds `1: (file) => ...` here, and its test. */
const UPGRADES: Upgrades = {};

/** A file read: what Studio can use of it, and what it left out and why; or why the whole file is refused. */
export type ReadExport = {ok: true; file: StudioExport; refused: string[]} | {ok: false; error: string};

/**
 * Reads a file's text as an export. Refused whole: text that isn't JSON, a file that doesn't say it is Studio's export,
 * one from a newer Studio (it may say things this one would drop), one from a version there is no step up from, and one
 * whose lists aren't lists. Inside a file Studio does read, an entry or an earlier version it can't keep is left out,
 * and `refused` says which and why. `current` and `upgrades` are this Studio's; a test gives its own.
 */
export function readExport(text: string, o: {now: number; current?: number; upgrades?: Upgrades}): ReadExport {
    const current = o.current ?? EXPORT_VERSION;
    const upgrades = o.upgrades ?? UPGRADES;
    let file: unknown;
    try {
        file = JSON.parse(text);
    } catch {
        return {ok: false, error: "This isn't a Control4 Studio export: it isn't JSON."};
    }
    if (!isRecord(file) || file.format !== EXPORT_FORMAT) return {ok: false, error: "This isn't a Control4 Studio export: it doesn't say it is one."};
    const version = file.version;
    if (typeof version !== "number" || !Number.isInteger(version) || version < 0)
        return {ok: false, error: "This Control4 Studio export doesn't say which version of the file it is."};
    const studio = lineOf(file.studio, 40);
    if (version > current)
        return {
            ok: false,
            error: `This export is from a newer Control4 Studio${studio ? ` (${studio})` : ""}: its file is version ${version}, and this Studio reads up to version ${current}. Update Control4 Studio, then import it again.`,
        };
    for (let v = version; v < current; v++) {
        const step = upgrades[v];
        if (!step) return {ok: false, error: `This export's file is version ${version}, which this Control4 Studio can't read.`};
        try {
            file = step(file as Record<string, unknown>);
        } catch {
            file = null;
        }
        if (!isRecord(file)) return {ok: false, error: `This export is damaged: Studio couldn't read it as a version ${version} file.`};
    }
    const doc = file as Record<string, unknown>;
    const lists = {devices: doc.devices ?? [], remotes: doc.remotes ?? [], alerts: doc.alerts ?? []};
    for (const [name, list] of Object.entries(lists)) if (!Array.isArray(list)) return {ok: false, error: `This export is damaged: its ${name} aren't a list.`};

    const refused: string[] = [];
    const leftOut = (name: string, left: Map<string, number>) => {
        for (const [why, n] of left) refused.push(`${name}: ${count(n, "earlier version")} left out (${why}).`);
    };
    const devices = (list: unknown[], kind: "device" | "remote"): ExportedDevice[] =>
        list.flatMap((x, i) => {
            const named = readName(x);
            if (!named) {
                refused.push(`A ${kind} in the file (number ${i + 1}) has no Zigbee address or Home Assistant id Studio can read: left out.`);
                return [];
            }
            const entry = x as Record<string, unknown>;
            const appearance = kind === "device" ? cleanAppearance(entry.appearance) : null;
            const {versions, left} = readVersions(entry.earlier, kind, o.now);
            leftOut(named.name || named.ieee || named.id || kind, left);
            const automation = lineOf(entry.automation, 200);
            return [
                {
                    ...named,
                    ...(appearance ? {appearance} : {}),
                    ...(versions.length && automation ? {automation} : {}),
                    ...(versions.length ? {earlier: versions} : {}),
                },
            ];
        });
    const walls = devices(lists.devices as unknown[], "device");
    const remotes = devices(lists.remotes as unknown[], "remote");
    const alerts = (lists.alerts as unknown[]).flatMap((x, i): ExportedAlert[] => {
        const id = isRecord(x) ? lineOf(x.id, 200) : "";
        const name = isRecord(x) ? lineOf(x.name, 200) : "";
        if (!isRecord(x) || (!id && !name)) {
            refused.push(`An LED alert in the file (number ${i + 1}) has no automation id or name: left out.`);
            return [];
        }
        const {versions, left} = readVersions(x.earlier, "alert", o.now);
        leftOut(name || id, left);
        const on = Array.isArray(x.devices) ? x.devices.flatMap((d) => readName(d) ?? []) : [];
        return [{id, name, devices: on, earlier: versions}];
    });
    const exported = typeof doc.exported === "string" && !Number.isNaN(Date.parse(doc.exported)) ? new Date(doc.exported).toISOString() : "";
    return {
        ok: true,
        file: {
            format: EXPORT_FORMAT,
            version: current,
            studio,
            exported,
            about: ABOUT,
            devices: walls,
            remotes,
            alerts,
        },
        refused,
    };
}

/** What an import does with one value from the file: sets it where there was none, replaces another, keeps the one here, or finds it here already. */
export type Change = "set" | "replace" | "keep" | "same";

/** One device, remote or LED alert an import found here, and what it would do with it. */
export interface ImportItem {
    kind: Kind;
    /** Its id and name here. */
    id: string;
    name: string;
    /** How it was found: by its Zigbee address, by Home Assistant's id, or (an alert) by its name. */
    by: "address" | "id" | "name";
    finish?: {to: string; from: string | null; change: Change};
    /** Each engraving in the file, by Button number. */
    engravings: {button: string; to: string; from: string | null; change: Change}[];
    /** Its earlier versions in the file; none when the file has none for it. */
    versions?: {
        /** How many would be added. */
        add: number;
        /** How many are here already (the same time). */
        here: number;
        /** How many are older than the ones kept, so stay out. */
        older: number;
        /** How many of the oldest here make room for the ones added. */
        drop: number;
        /** How many can't be kept because it has no automation here to keep them under. */
        unplaced: number;
    };
}

/** One entry in the file that isn't in this Home Assistant: listed, and left out. */
export interface MissingItem {
    kind: Kind;
    name: string;
    model: string;
    ieee: string | null;
    finish: boolean;
    engravings: number;
    versions: number;
}

/** What an import would change, as the page shows it before anything is changed. */
export interface ImportSummary {
    /** The Studio that wrote the file, and when ("" when the file doesn't say). */
    studio: string;
    exported: string;
    /** Whether a finish or an engraving in the file replaces a different one here. */
    replace: boolean;
    items: ImportItem[];
    missing: MissingItem[];
    /** What in the file Studio wouldn't keep, and why. */
    refused: string[];
    /** How many things it changes: finishes and engravings set or replaced, and earlier versions added. */
    changes: number;
}

/** An import worked out: what the page shows, and what the server writes. */
export interface ImportPlan {
    summary: ImportSummary;
    /** Each device's look after the import, where it changes. */
    looks: {id: string; look: Appearance}[];
    /** The earlier versions to add, by the automation here they go under. */
    versions: {automation: string; add: ExportedVersion[]}[];
}

/** A device or a remote here, with what Studio keeps for it now: its look, and the times of its automation's earlier versions. */
export interface HereDevice {
    ieee: string | null;
    id: string;
    name: string;
    appearance: Appearance | null;
    automation: string | null;
    kept: string[];
}

/** An LED alert here, by its automation's id. */
export interface HereAlert {
    id: string;
    name: string;
    kept: string[];
}

const changeOf = (to: string, from: string | null, replace: boolean): Change => (from === to ? "same" : from === null ? "set" : replace ? "replace" : "keep");
const changes = (c: Change) => c === "set" || c === "replace";

/**
 * Pairs the file's entries with what is here: by each key in turn (every entry by the first key before any by the
 * second), one entry to one thing here. An entry left over isn't here; one whose match another entry already took is a
 * second entry for the same thing.
 */
function pair<F, H>(
    file: F[],
    here: H[],
    keys: {by: ImportItem["by"]; of: (f: F) => string | null; in: (h: H) => string | null; onlyOne?: boolean}[],
): {found: Map<F, {here: H; by: ImportItem["by"]}>; twice: Set<F>} {
    const found = new Map<F, {here: H; by: ImportItem["by"]}>();
    const taken = new Set<H>();
    const twice = new Set<F>();
    for (const key of keys)
        for (const f of file) {
            const value = key.of(f);
            if (found.has(f) || twice.has(f) || !value) continue;
            const matches = here.filter((h) => key.in(h) === value);
            if (matches.length === 0 || (key.onlyOne && matches.length > 1)) continue;
            if (taken.has(matches[0])) twice.add(f);
            else {
                taken.add(matches[0]);
                found.set(f, {here: matches[0], by: key.by});
            }
        }
    return {found, twice};
}

/** Which of the file's versions an automation gains, when it keeps its last `keep` by time. */
function mergeVersions(file: ExportedVersion[], kept: string[], keep: number) {
    const here = new Set(kept);
    const fresh = file.filter((v) => !here.has(v.at));
    const last = new Set([...kept, ...fresh.map((v) => v.at)].sort().reverse().slice(0, keep));
    const add = fresh.filter((v) => last.has(v.at));
    return {add, here: file.length - fresh.length, older: fresh.length - add.length, drop: add.length ? kept.filter((t) => !last.has(t)).length : 0};
}

/**
 * What importing `file` here would change. Nothing is changed by this: the server shows `summary`, and on a confirm
 * writes `looks` and `versions`. `keep` is how many earlier versions an automation keeps.
 *
 * A device or remote is found by its Zigbee address, else by Home Assistant's id; an LED alert by its automation's id,
 * else by its name when exactly one alert here has it. A look in the file fills what is empty here, and with `replace`
 * also replaces a finish or an engraving that differs; nothing here is removed. Earlier versions go under the automation
 * the device has here, each time once; one it has no automation for stays out until it has one.
 */
export function planImport(o: {
    file: StudioExport;
    refused?: string[];
    here: {devices: HereDevice[]; remotes: HereDevice[]; alerts: HereAlert[]};
    replace: boolean;
    keep: number;
}): ImportPlan {
    const items: ImportItem[] = [];
    const missing: MissingItem[] = [];
    const refused = [...(o.refused ?? [])];
    const looks: ImportPlan["looks"] = [];
    const versions: ImportPlan["versions"] = [];

    const versionsOf = (earlier: ExportedVersion[] | undefined, automation: string | null, kept: string[]): ImportItem["versions"] => {
        if (!earlier?.length) return undefined;
        if (!automation) return {add: 0, here: 0, older: 0, drop: 0, unplaced: earlier.length};
        const m = mergeVersions(earlier, kept, o.keep);
        if (m.add.length) versions.push({automation, add: m.add});
        return {add: m.add.length, here: m.here, older: m.older, drop: m.drop, unplaced: 0};
    };
    const second = (kind: Kind, name: string) => refused.push(`${name || `A ${WORD[kind]}`}: the file has it twice; the second one is left out.`);

    for (const kind of ["device", "remote"] as const) {
        const file = kind === "device" ? o.file.devices : o.file.remotes;
        const {found, twice} = pair(file, kind === "device" ? o.here.devices : o.here.remotes, [
            {by: "address", of: (f) => f.ieee, in: (h) => h.ieee},
            {by: "id", of: (f) => f.id, in: (h) => h.id},
        ]);
        for (const f of file) {
            const match = found.get(f);
            if (twice.has(f)) second(kind, f.name);
            else if (!match)
                missing.push({
                    kind,
                    name: f.name,
                    model: f.model,
                    ieee: f.ieee,
                    finish: !!f.appearance?.finish,
                    engravings: Object.keys(f.appearance?.engravings ?? {}).length,
                    versions: f.earlier?.length ?? 0,
                });
            else {
                const {here, by} = match;
                const item: ImportItem = {kind, id: here.id, name: here.name, by, engravings: []};
                const look: Appearance = structuredClone(here.appearance ?? {});
                if (f.appearance?.finish) {
                    const from = here.appearance?.finish ?? null;
                    item.finish = {to: f.appearance.finish, from, change: changeOf(f.appearance.finish, from, o.replace)};
                    if (changes(item.finish.change)) look.finish = f.appearance.finish;
                }
                for (const [button, to] of Object.entries(f.appearance?.engravings ?? {}).sort()) {
                    const from = here.appearance?.engravings?.[button] ?? null;
                    const change = changeOf(to, from, o.replace);
                    item.engravings.push({button, to, from, change});
                    if (changes(change)) look.engravings = {...look.engravings, [button]: to};
                }
                if ((item.finish && changes(item.finish.change)) || item.engravings.some((e) => changes(e.change))) looks.push({id: here.id, look});
                const v = versionsOf(f.earlier, here.automation, here.kept);
                if (v) item.versions = v;
                items.push(item);
            }
        }
    }

    const {found, twice} = pair(o.file.alerts, o.here.alerts, [
        {by: "id", of: (f) => f.id, in: (h) => h.id},
        {by: "name", of: (f) => f.name, in: (h) => h.name, onlyOne: true},
    ]);
    for (const f of o.file.alerts) {
        const match = found.get(f);
        if (twice.has(f)) second("alert", f.name);
        else if (!match) missing.push({kind: "alert", name: f.name || f.id, model: "", ieee: null, finish: false, engravings: 0, versions: f.earlier.length});
        else {
            const v = versionsOf(f.earlier, match.here.id, match.here.kept);
            items.push({kind: "alert", id: match.here.id, name: match.here.name, by: match.by, engravings: [], ...(v ? {versions: v} : {})});
        }
    }

    const changed = items.reduce(
        (n, i) => n + (i.finish && changes(i.finish.change) ? 1 : 0) + i.engravings.filter((e) => changes(e.change)).length + (i.versions?.add ?? 0),
        0,
    );
    return {
        summary: {studio: o.file.studio, exported: o.file.exported, replace: o.replace, items, missing, refused, changes: changed},
        looks,
        versions,
    };
}
