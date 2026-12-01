/**
 * The demo house's Zigbee2MQTT side, in memory: a broker with three instances, one running a control4-z2m release too
 * old for remote menus, one with external JS on but no control4-z2m yet and one with external JS off, that answer
 * saves, removals and republish the way Zigbee2MQTT 2.14 does (the file written before it is imported, "ok" even when
 * the extension's start() throws, the new extension's status published as it starts). Three made-up releases go with
 * it. The tests use the same broker.
 */

import type {ReleaseInfo} from "../model/z2m-status";
import {buildId, FILE, type Kind, type Release} from "./z2m-deploy";
import type {Releases} from "./z2m-releases";
import type {MqttLink} from "./z2m-updater";

type Files = Partial<Record<Kind, string>>;

/** How a simulated instance misbehaves, for the tests. */
export interface Quirks {
    /** A save whose import throws: answered with an error, the file still written. */
    importFails?: (kind: Kind, code: string) => boolean;
    /** An extension whose start() throws: answered ok, and no extension runs. */
    startFails?: (code: string) => boolean;
    /** A request nobody answers. */
    silent?: (topic: string) => boolean;
    /** Problems the running build reports. */
    problems?: (extension: string, converter: string) => string[];
}

export interface DemoInstance {
    base: string;
    externalJs?: boolean;
    files: Files;
    /** The release version its status reports, while it runs `files`. */
    version?: string;
    quirks?: Quirks;
}

/** A broker holding `instances`, answering after `delayMs`; `versions` maps a build to its release version. */
export function demoBroker(instances: DemoInstance[], versions: Map<string, string>, delayMs = 0): MqttLink & {instance(base: string): DemoInstance} {
    const retained = new Map<string, string>();
    const subs = new Set<{pattern: RegExp; fn: (topic: string, payload: string) => void}>();
    const later = (fn: () => void) => (delayMs ? setTimeout(fn, delayMs) : queueMicrotask(fn));
    const deliver = (topic: string, payload: string, retain = false) => {
        if (retain) retained.set(topic, payload);
        for (const s of [...subs]) if (s.pattern.test(topic)) s.fn(topic, payload);
    };
    const running = new Map<string, {extension?: string}>();
    const publishState = (z: DemoInstance) => {
        retained.set(
            `${z.base}/bridge/info`,
            JSON.stringify({version: "2.14.3", config: {advanced: z.externalJs === undefined ? {} : {enable_external_js: z.externalJs}}}),
        );
        if (z.externalJs === false) return;
        for (const kind of ["converter", "extension"] as Kind[]) {
            const list = z.files[kind] === undefined ? [] : [{name: FILE, code: z.files[kind]}];
            deliver(`${z.base}/bridge/${kind}s`, JSON.stringify(list), true);
        }
    };
    const status = (z: DemoInstance) => {
        const ext = running.get(z.base)?.extension;
        const conv = z.files.converter;
        if (!ext) return;
        const build = conv === undefined ? null : buildId(ext, conv);
        const payload = {
            base: z.base,
            at: new Date().toISOString(),
            version: (build && versions.get(build)) ?? z.version ?? "dev",
            build,
            contract: 1,
            problems: [...(conv === undefined ? ["converter_missing"] : []), ...(z.quirks?.problems?.(ext, conv ?? "") ?? [])],
        };
        deliver(`control4/status/${z.base}`, JSON.stringify(payload), true);
    };
    for (const z of instances) {
        if (z.files.extension && z.externalJs !== false) running.set(z.base, {extension: z.files.extension});
        publishState(z);
        status(z);
    }
    const handle = (topic: string, payload: string) => {
        const m = /^(.+)\/bridge\/request\/(converter|extension|control4)\/(save|remove|republish)$/.exec(topic);
        if (!m) return deliver(topic, payload);
        const z = instances.find((x) => x.base === m[1]);
        if (!z || z.quirks?.silent?.(topic)) return;
        const p = JSON.parse(payload) as {code?: string; transaction?: string};
        const reply = (status: string, error?: string) =>
            deliver(`${z.base}/bridge/response/${m[2]}/${m[3]}`, JSON.stringify({status, data: {}, transaction: p.transaction, ...(error ? {error} : {})}));
        if (m[2] === "control4") {
            if (running.get(z.base)?.extension) reply("ok");
            return;
        }
        const kind = m[2] as Kind;
        if (m[3] === "remove") {
            delete z.files[kind];
            if (kind === "extension") running.delete(z.base);
            publishState(z);
            return reply("ok");
        }
        z.files[kind] = p.code;
        publishState(z);
        if (z.quirks?.importFails?.(kind, String(p.code))) return reply("error", `${FILE} contains invalid code: boom`);
        if (kind === "extension") running.set(z.base, {extension: z.quirks?.startFails?.(String(p.code)) ? undefined : p.code});
        // The running extension's status reads the new converter; a new extension publishes its own as it starts.
        status(z);
        reply("ok");
    };
    return {
        async subscribe(topic, fn) {
            const pattern = new RegExp(
                `^${topic
                    .replace(/[.^$()|[\]\\{}*?]/g, "\\$&")
                    .replace(/\+/g, "[^/]+")
                    .replace(/\/#$/, "(/.*)?")}$`,
            );
            const sub = {pattern, fn};
            subs.add(sub);
            for (const [t, p] of retained) if (pattern.test(t)) later(() => fn(t, p));
            return () => subs.delete(sub);
        },
        async publish(topic, payload) {
            later(() => handle(topic, payload));
        },
        instance: (base) => instances.find((x) => x.base === base) as DemoInstance,
    };
}

/** Releases from memory: `tag` -> its two files. */
export function memoryReleases(files: {tag: string; candidate?: boolean; extension: string; converter: string}[]): Releases & {versions: Map<string, string>} {
    const versions = new Map(files.map((f) => [buildId(f.extension, f.converter), f.tag.replace(/^v/, "")]));
    return {
        versions,
        async list(): Promise<ReleaseInfo[]> {
            return files.map((f) => ({
                tag: f.tag,
                version: f.tag.replace(/^v/, ""),
                candidate: !!f.candidate,
                publishedAt: "2026-11-28T12:00:00Z",
                url: `https://github.com/home-controls/control4-z2m/releases/tag/${f.tag}`,
            }));
        },
        async download(tag): Promise<Release> {
            const f = files.find((x) => x.tag === tag);
            if (!f) throw new Error(`control4-z2m has no release ${tag} with both files`);
            return {extension: f.extension, converter: f.converter, build: buildId(f.extension, f.converter)};
        },
    };
}

/**
 * The demo house's Zigbee2MQTT side: three instances and three releases. The house's devices are on the first, whose
 * control4-z2m is older than its remotes' menus need (0.5.0): Getting started has an update to offer.
 */
export function demoZ2m() {
    const code = (kind: Kind, v: string) => `// control4-z2m ${v}: the demo house's ${kind}\n`;
    const releases = memoryReleases([
        {tag: "v0.5.1-rc.1", candidate: true, extension: code("extension", "0.5.1-rc.1"), converter: code("converter", "0.5.1-rc.1")},
        {tag: "v0.5.0", extension: code("extension", "0.5.0"), converter: code("converter", "0.5.0")},
        {tag: "v0.4.1", extension: code("extension", "0.4.1"), converter: code("converter", "0.4.1")},
    ]);
    const mqtt = demoBroker(
        [
            {base: "zigbee2mqtt", externalJs: true, files: {extension: code("extension", "0.4.1"), converter: code("converter", "0.4.1")}},
            {base: "zigbee2mqtt_2", externalJs: true, files: {}},
            {base: "zigbee2mqtt_3", externalJs: false, files: {}},
        ],
        releases.versions,
        700,
    );
    return {mqtt, releases};
}
