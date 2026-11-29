/**
 * Putting a control4-z2m release on a Zigbee2MQTT instance as a hot-load: Zigbee2MQTT and its coordinator keep
 * running. Ported from control4-z2m's tools/deploy.mjs (the same steps, held to the same tests), plus first installs.
 * Everything goes over MQTT through Home Assistant (its MQTT integration), so it needs no broker credentials.
 *
 * - Instances are found from their retained `<base>/bridge/info`, `bridge/extensions` and `bridge/converters`.
 * - One with `advanced.enable_external_js` off can only be reported. One without the two control4.mjs files can be
 *   installed on; one with them updated; one whose status already reports the release's build is skipped.
 * - The converter is saved first, then the extension (Zigbee2MQTT's bridge/request/<kind>/save), so the new
 *   extension's start-up status already reads the new converter and carries the final build.
 * - A push is proven only by the instance's status (`control4/status/<base>`) showing the release's build with no
 *   problem it wasn't already reporting: Zigbee2MQTT answers a save "ok" even when the new extension's start() throws.
 * - After a proven push, `republish` makes Home Assistant see the new exposes.
 * - A push that can't be proven is undone: each file it saved gets back the code the instance had published before,
 *   or, on a first install, is removed again (bridge/request/<kind>/remove).
 */

import {createHash} from "node:crypto";

export const FILE = "control4.mjs";

/** The two files, and the order a push saves them in. */
export type Kind = "converter" | "extension";
export const SAVE_ORDER: Kind[] = ["converter", "extension"];

export const TIMEOUTS = {
    /** A converter save re-resolves every device's definition before it answers. */
    save: 60_000,
    /** The new extension publishes its status as it starts. */
    proof: 45_000,
    /** A rollback that leaves the extension alone is proven by its next minutely status. */
    rollback: 75_000,
    republish: 15_000,
    remove: 30_000,
};

/**
 * What a run reads: every instance's bridge info, external JS lists and bridge responses (base topics of one or two
 * levels), and every status. All are subscribed before anything is sent: an answer that came before its
 * subscription would be lost (answers aren't retained).
 */
export const SUBSCRIBE_TOPICS = [
    "+/bridge/info",
    "+/+/bridge/info",
    "+/bridge/extensions",
    "+/+/bridge/extensions",
    "+/bridge/converters",
    "+/+/bridge/converters",
    "+/bridge/response/#",
    "+/+/bridge/response/#",
    "control4/status/#",
];

/** A release's two files, and the build an instance running them reports. */
export interface Release {
    converter: string;
    extension: string;
    build: string;
}

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

/** The build an instance reports for an extension file and a converter file (control4-z2m's src/core/build.ts). */
export function buildId(extension: string | Buffer, converter: string | Buffer): string {
    return sha256(`${sha256(extension)}:${sha256(converter)}`).slice(0, 12);
}

export type Status = {build?: string | null; problems?: string[]; version?: string} & Record<string, unknown>;

/** What a run does with one instance. */
export interface Target {
    base: string;
    /** Zigbee2MQTT's version, from its bridge info. */
    version?: string;
    action: "push" | "install" | "skip" | "report";
    reason?: string;
    /** The build its status reported before the run (null: no build known). */
    before: string | null;
    statusBefore?: Status;
    problemsBefore: string[];
    /** The control4.mjs code it had published for each file (none on a first install). */
    kept: Partial<Record<Kind, string>>;
}

function parse(text: string | undefined): unknown {
    if (text === undefined) return undefined;
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

/** The control4.mjs code in a retained file list, if it has one. */
function codeIn(list: unknown): string | undefined {
    if (!Array.isArray(list)) return undefined;
    const f = list.find((x) => (x as {name?: unknown})?.name === FILE) as {code?: unknown} | undefined;
    return typeof f?.code === "string" ? f.code : undefined;
}

/** What to do with each Zigbee2MQTT instance on the broker, from the retained messages (topic -> payload text). */
export function plan(retained: Map<string, string>, build: string): Target[] {
    const json = (topic: string) => parse(retained.get(topic));
    const bases = [...retained.keys()]
        .map((t) => /^(.+)\/bridge\/info$/.exec(t)?.[1])
        .filter((b): b is string => b !== undefined && !!json(`${b}/bridge/info`) && typeof json(`${b}/bridge/info`) === "object")
        .sort();
    return bases.map((base) => {
        const info = json(`${base}/bridge/info`) as {version?: unknown; config?: {advanced?: {enable_external_js?: unknown}}};
        const status = json(`control4/status/${base}`) as Status | undefined;
        const row = {
            base,
            version: typeof info.version === "string" ? info.version : undefined,
            before: typeof status?.build === "string" ? status.build : null,
            statusBefore: status && typeof status === "object" ? status : undefined,
            problemsBefore: Array.isArray(status?.problems) ? status.problems : [],
        };
        if (info.config?.advanced?.enable_external_js === false) {
            return {
                ...row,
                action: "report",
                reason: "external JS is off in its Zigbee2MQTT settings (advanced.enable_external_js): turn it on first",
                kept: {},
            } satisfies Target;
        }
        const kept: Partial<Record<Kind, string>> = {};
        for (const kind of SAVE_ORDER) {
            const code = codeIn(json(`${base}/bridge/${kind}s`));
            if (code !== undefined) kept[kind] = code;
        }
        if (SAVE_ORDER.some((kind) => kept[kind] === undefined)) {
            const missing = SAVE_ORDER.filter((kind) => kept[kind] === undefined).map((k) => `${k} file`);
            return {...row, action: "install", reason: `no control4-z2m ${missing.join(" or ")} yet`, kept} satisfies Target;
        }
        if (row.before === build) return {...row, action: "skip", reason: "already on this release", kept} satisfies Target;
        return {...row, action: "push", kept} satisfies Target;
    });
}

/**
 * Whether a status proves its instance runs `build`: true; a string saying why not; or undefined to keep waiting.
 * Another build means keep waiting: it is the old extension's minutely status from between the two saves, or a build
 * not known yet (null).
 */
export function judge(status: unknown, build: string, problemsBefore: string[] = []): true | string | undefined {
    const s = status as Status | undefined;
    if (!s || typeof s !== "object" || s.build !== build) return undefined;
    const added = (Array.isArray(s.problems) ? s.problems : []).filter((p) => !problemsBefore.includes(p));
    return added.length ? `new problem${added.length > 1 ? "s" : ""}: ${added.join(", ")}` : true;
}

/** The request that saves `code` as control4.mjs, and the topic its answer comes on. */
export function saveRequest(base: string, kind: Kind, code: string, transaction: string) {
    return {
        topic: `${base}/bridge/request/${kind}/save`,
        response: `${base}/bridge/response/${kind}/save`,
        payload: JSON.stringify({name: FILE, code, transaction}),
    };
}

/** The request that removes control4.mjs, and the topic its answer comes on. */
export function removeRequest(base: string, kind: Kind, transaction: string) {
    return {
        topic: `${base}/bridge/request/${kind}/remove`,
        response: `${base}/bridge/response/${kind}/remove`,
        payload: JSON.stringify({name: FILE, transaction}),
    };
}

/** The build a rollback puts back: that of the two files the instance had published (none on a first install). */
export function rollbackBuild(kept: Partial<Record<Kind, string>>): string | null {
    return kept.extension !== undefined && kept.converter !== undefined ? buildId(kept.extension, kept.converter) : null;
}

/** What a push hears and says. */
export interface Io {
    /** Sends one message. */
    publish(topic: string, payload: string): Promise<void>;
    /** A position in what has been received so far. */
    mark(): number;
    /** The first non-undefined accept(json, text) for a message on `topic` received after `since`; undefined after `ms`. */
    wait<T>(topic: string, since: number, ms: number, accept: (json: unknown, text: string) => T | undefined): Promise<T | undefined>;
    /** The last payload text received on `topic`. */
    latest(topic: string): string | undefined;
}

/** One instance's outcome: the build before and now, and what happened, in words. */
export interface Outcome {
    base: string;
    before: string | null;
    now: string | null;
    ok: boolean;
    result: string;
}

/** Saves the release's two files on one instance and proves it, or puts back what it ran. */
export async function pushInstance(io: Io, target: Target, release: Release, t = TIMEOUTS): Promise<Outcome> {
    const {base} = target;
    let n = 0;
    const stamp = Date.now().toString(36);
    const request = async (topic: string, response: string, payload: string, transaction: string, ms: number) => {
        const since = io.mark();
        await io.publish(topic, payload);
        const reply = await io.wait(response, since, ms, (p) => ((p as {transaction?: string})?.transaction === transaction ? (p as Reply) : undefined));
        return {reply, since};
    };
    const save = (kind: Kind, code: string) => {
        const transaction = `c4s-${stamp}-${++n}`;
        const r = saveRequest(base, kind, code, transaction);
        return request(r.topic, r.response, r.payload, transaction, t.save);
    };
    const remove = (kind: Kind) => {
        const transaction = `c4s-${stamp}-${++n}`;
        const r = removeRequest(base, kind, transaction);
        return request(r.topic, r.response, r.payload, transaction, t.remove);
    };
    const answer = (what: string, ms: number, reply: Reply | undefined) =>
        !reply ? `${what}: no answer within ${ms / 1000} s` : reply.status !== "ok" ? `${what}: ${reply.error ?? reply.status}` : undefined;

    // Zigbee2MQTT writes a file before importing it, so a save that fails still leaves the file written.
    const saved: Kind[] = [];
    let failure: string | undefined;
    let since = io.mark();
    for (const kind of SAVE_ORDER) {
        const r = await save(kind, release[kind]);
        saved.push(kind);
        failure = answer(`${kind} save`, t.save, r.reply);
        if (failure) break;
        // The new extension may publish its start-up status before Zigbee2MQTT answers the save.
        since = r.since;
    }
    if (!failure) {
        const verdict = await io.wait(`control4/status/${base}`, since, t.proof, (s) => judge(s, release.build, target.problemsBefore));
        if (verdict === true) {
            const transaction = `c4s-${stamp}-${++n}`;
            const {reply} = await request(
                `${base}/bridge/request/control4/republish`,
                `${base}/bridge/response/control4/republish`,
                JSON.stringify({transaction}),
                transaction,
                t.republish,
            );
            // The build runs either way: stale exposes in Home Assistant are no reason to undo it.
            const note = reply?.status === "ok" ? "" : `; Home Assistant may show old entities until Zigbee2MQTT restarts`;
            return {base, before: target.before, now: release.build, ok: true, result: `${target.action === "install" ? "installed" : "updated"}${note}`};
        }
        failure = verdict ?? `no status with the new build within ${t.proof / 1000} s`;
    }
    const back = await rollBack(save, remove, answer, io, target, saved, t);
    return {base, before: target.before, now: back.now, ok: false, result: `failed (${failure}); ${back.result}`};
}

type Reply = {status?: string; error?: string; transaction?: string};
type Request = (kind: Kind, code: string) => Promise<{reply: Reply | undefined; since: number}>;

/**
 * Puts back what the push changed, in its order: the code the instance had published for each file it saved, or no
 * file at all where it had none (a first install). An instance that published a status before the push must report
 * the kept build again. One that published none can only be checked by the answers and its retained file lists.
 */
async function rollBack(
    save: Request,
    remove: (kind: Kind) => Promise<{reply: Reply | undefined; since: number}>,
    answer: (what: string, ms: number, reply: Reply | undefined) => string | undefined,
    io: Io,
    target: Target,
    saved: Kind[],
    t: typeof TIMEOUTS,
): Promise<{now: string | null; result: string}> {
    const {base, kept} = target;
    let since: number | undefined;
    for (const kind of SAVE_ORDER.filter((k) => saved.includes(k))) {
        const code = kept[kind];
        const r = code === undefined ? await remove(kind) : await save(kind, code);
        since ??= r.since;
        const failure = answer(`${kind} ${code === undefined ? "removal" : "save"}`, code === undefined ? t.remove : t.save, r.reply);
        if (failure) return {now: null, result: `undoing it was NOT confirmed (${failure}): check ${base} by hand`};
    }
    const build = rollbackBuild(kept);
    if (target.statusBefore && build) {
        const verdict = await io.wait(`control4/status/${base}`, since ?? io.mark(), t.rollback, (s) => judge(s, build, target.problemsBefore));
        if (verdict === true) return {now: build, result: "put back what it ran before"};
        return {
            now: null,
            result: `undoing it was NOT confirmed (${verdict ?? `its status didn't show the old build within ${t.rollback / 1000} s`}): check ${base} by hand`,
        };
    }
    const listed = (kind: Kind) => codeIn(parse(io.latest(`${base}/bridge/${kind}s`) ?? "[]")) === kept[kind];
    if (saved.every(listed)) return {now: null, result: target.action === "install" ? "removed the files again" : "put back the old files"};
    return {now: null, result: `undoing it was NOT confirmed (its file list doesn't show the old state): check ${base} by hand`};
}

/** What a run has received over MQTT, in order, with waiters for what is still to come. */
export class Inbox implements Io {
    private messages: {topic: string; text: string; json: unknown}[] = [];
    private waiters = new Set<(m: {topic: string; text: string; json: unknown}) => void>();
    private lastAt = Date.now();

    constructor(private send: (topic: string, payload: string) => Promise<void>) {}

    add(topic: string, text: string): void {
        const m = {topic, text, json: parse(text)};
        this.messages.push(m);
        this.lastAt = Date.now();
        for (const w of [...this.waiters]) w(m);
    }

    publish(topic: string, payload: string): Promise<void> {
        return this.send(topic, payload);
    }

    mark(): number {
        return this.messages.length;
    }

    latest(topic: string): string | undefined {
        for (let i = this.messages.length - 1; i >= 0; i--) if (this.messages[i].topic === topic) return this.messages[i].text;
        return undefined;
    }

    /** The latest payload text of every topic. */
    retained(): Map<string, string> {
        const out = new Map<string, string>();
        for (const m of this.messages) out.set(m.topic, m.text);
        return out;
    }

    wait<T>(topic: string, since: number, ms: number, accept: (json: unknown, text: string) => T | undefined): Promise<T | undefined> {
        for (const m of this.messages.slice(since)) {
            const v = m.topic === topic ? accept(m.json, m.text) : undefined;
            if (v !== undefined) return Promise.resolve(v);
        }
        return new Promise((resolve) => {
            const done = (v: T | undefined) => {
                clearTimeout(timer);
                this.waiters.delete(waiter);
                resolve(v);
            };
            const waiter = (m: {topic: string; text: string; json: unknown}) => {
                const v = m.topic === topic ? accept(m.json, m.text) : undefined;
                if (v !== undefined) done(v);
            };
            const timer = setTimeout(() => done(undefined), ms);
            this.waiters.add(waiter);
        });
    }

    /** Resolves once nothing has arrived for `quietMs` (counted from the call at the earliest), or after `maxMs`. */
    async settled(quietMs: number, maxMs: number): Promise<void> {
        const start = Date.now();
        while (Date.now() - Math.max(this.lastAt, start) < quietMs && Date.now() - start < maxMs) await new Promise((r) => setTimeout(r, 250));
    }
}

/**
 * Home Assistant's mqtt.publish must carry each save byte for byte: a payload it rendered as a template would corrupt
 * a push and its undo alike. So before touching any instance, send each payload to a topic no instance reads
 * (already subscribed), and compare what comes back.
 */
export async function checkTransport(inbox: Inbox, topic: string, payloads: string[], ms = 15_000): Promise<void> {
    for (const payload of payloads) {
        const since = inbox.mark();
        await inbox.publish(topic, payload);
        const back = await inbox.wait(topic, since, ms, (_json, text) => text);
        if (back !== payload) {
            throw new Error(
                back === undefined
                    ? `the transport check got nothing back on ${topic} within ${ms / 1000} s`
                    : `Home Assistant changed a payload on its way through MQTT (${payload.length} bytes sent, ${back.length} back): nothing was changed`,
            );
        }
    }
}
