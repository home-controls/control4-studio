/**
 * The Zigbee2MQTT page's server side: every instance on the broker and the control4-z2m release it runs (from its
 * retained bridge info and its control4 status, watched all the time), the releases on offer, and one update run at a
 * time: download and check the release, read every instance's retained state, plan, check the transport, then put the
 * release on each chosen instance in turn (z2m-deploy.ts), stopping at the first that can't be proven.
 */

import {randomUUID} from "node:crypto";

export type {InstanceView, JobView, Overview, StepView};

import {compareVersions, type InstanceView, type JobView, type Overview, type ReleaseInfo, type StepView} from "../model/z2m-status";
import {checkTransport, Inbox, type Outcome, plan, pushInstance, SAVE_ORDER, SUBSCRIBE_TOPICS, saveRequest, type Target, TIMEOUTS} from "./z2m-deploy";
import type {Releases} from "./z2m-releases";

/** MQTT through Home Assistant: subscriptions last until their function is called (and across reconnects). */
export interface MqttLink {
    subscribe(topic: string, fn: (topic: string, payload: string) => void): Promise<() => void>;
    publish(topic: string, payload: string): Promise<void>;
}

export interface Updater {
    overview(): Promise<Overview>;
    /** Starts an update run of `tag` on `bases` (those without control4-z2m get a first install); one at a time. */
    run(tag: string, bases: string[]): JobView;
    subscribe(fn: () => void): () => void;
}

/** Retained messages are collected until none has come for this long (or the cap). */
const SETTLE = {quietMs: 2_000, maxMs: 15_000};

export function updater(mqtt: MqttLink, releases: Releases, t = TIMEOUTS, settle = SETTLE): Updater {
    const infos = new Map<string, {version?: string; externalJs?: boolean}>();
    const statuses = new Map<string, {version?: string; build?: string | null; problems: string[]; at?: string}>();
    const listeners = new Set<() => void>();
    let job: JobView | undefined;
    let running = false;
    let watching: Promise<void> | undefined;

    const emit = () => {
        for (const fn of listeners) fn();
    };
    const json = (text: string): unknown => {
        try {
            return JSON.parse(text);
        } catch {
            return undefined;
        }
    };
    const onInfo = (topic: string, payload: string) => {
        const info = json(payload) as {version?: unknown; config?: {advanced?: {enable_external_js?: unknown}}} | undefined;
        if (!info || typeof info !== "object") return;
        const ext = info.config?.advanced?.enable_external_js;
        infos.set(topic.slice(0, -"/bridge/info".length), {
            version: typeof info.version === "string" ? info.version : undefined,
            externalJs: typeof ext === "boolean" ? ext : undefined,
        });
        emit();
    };
    const onStatus = (topic: string, payload: string) => {
        const s = json(payload) as {version?: unknown; build?: unknown; problems?: unknown; at?: unknown} | undefined;
        if (!s || typeof s !== "object") return;
        statuses.set(topic.slice("control4/status/".length), {
            version: typeof s.version === "string" ? s.version : undefined,
            build: typeof s.build === "string" ? s.build : null,
            problems: Array.isArray(s.problems) ? s.problems.filter((p): p is string => typeof p === "string") : [],
            at: typeof s.at === "string" ? s.at : undefined,
        });
        emit();
    };
    const watch = () => {
        const made: (() => void)[] = [];
        watching ??= (async () => {
            made.push(await mqtt.subscribe("+/bridge/info", onInfo));
            made.push(await mqtt.subscribe("+/+/bridge/info", onInfo));
            made.push(await mqtt.subscribe("control4/status/#", onStatus));
        })().catch((e) => {
            // the next look makes them all again
            for (const off of made) off();
            watching = undefined;
            throw e;
        });
        return watching;
    };

    async function execute(j: JobView, tag: string, bases: string[]): Promise<void> {
        const step = (base: string) => j.steps.find((s) => s.base === base) as StepView;
        const phase = (text: string | undefined) => {
            j.phase = text;
            emit();
        };
        const unsubscribe: (() => void)[] = [];
        try {
            phase(`Downloading control4-z2m ${tag}`);
            const release = await releases.download(tag);
            phase("Reading the Zigbee2MQTT instances");
            const inbox = new Inbox((topic, payload) => mqtt.publish(topic, payload));
            const check = `control4/studio/transport-check/${randomUUID()}`;
            for (const topic of [...SUBSCRIBE_TOPICS, check]) unsubscribe.push(await mqtt.subscribe(topic, (tp, p) => inbox.add(tp, p)));
            await inbox.settled(settle.quietMs, settle.maxMs);
            const targets = plan(inbox.retained(), release.build);
            phase("Checking that Home Assistant passes the files through unchanged");
            await checkTransport(
                inbox,
                check,
                SAVE_ORDER.map((kind) => saveRequest("check", kind, release[kind], "check").payload),
            );
            let stopped: string | undefined;
            for (const base of bases) {
                const s = step(base);
                if (stopped) {
                    Object.assign(s, {state: "skipped", result: stopped});
                    continue;
                }
                const target: Target | undefined = targets.find((x) => x.base === base);
                if (!target) {
                    Object.assign(s, {state: "skipped", result: "no such Zigbee2MQTT instance on the broker now"});
                    continue;
                }
                if (target.action === "skip" || target.action === "report") {
                    Object.assign(s, {state: "skipped", result: target.reason});
                    emit();
                    continue;
                }
                Object.assign(s, {state: "working", install: target.action === "install"});
                phase(`${target.action === "install" ? "Installing on" : "Updating"} ${base}`);
                const out: Outcome = await pushInstance(inbox, target, release, t);
                Object.assign(s, {state: out.ok ? "done" : "failed", result: out.result});
                if (!out.ok) stopped = `not tried: the run stopped after ${base} failed`;
                emit();
            }
        } catch (e) {
            j.error = (e as Error).message;
            for (const s of j.steps) if (s.state === "waiting") Object.assign(s, {state: "skipped", result: "not tried"});
        } finally {
            for (const off of unsubscribe) off();
            j.phase = undefined;
            j.finishedAt = new Date().toISOString();
            running = false;
            emit();
        }
    }

    return {
        async overview() {
            // without MQTT there is no instance to show: the answer says why
            const mqttError = await watch().then(
                () => undefined,
                (e: unknown) => (e instanceof Error ? e.message : String(e)),
            );
            let list: ReleaseInfo[] = [];
            let releasesError: string | undefined;
            try {
                list = await releases.list();
            } catch (e) {
                releasesError = (e as Error).message;
            }
            const latest = list.find((r) => !r.candidate);
            const bases = [...new Set([...infos.keys(), ...statuses.keys()])].sort();
            const instances = bases.map((base): InstanceView => {
                const i = infos.get(base);
                const s = statuses.get(base);
                return {
                    base,
                    z2mVersion: i?.version,
                    externalJs: i?.externalJs,
                    version: s?.version,
                    build: s?.build,
                    problems: s?.problems ?? [],
                    statusAt: s?.at,
                };
            });
            const behind = latest ? instances.filter((x) => x.version && x.version !== "dev" && compareVersions(x.version, latest.version) < 0).length : 0;
            return {...(mqttError === undefined ? {} : {mqttError}), instances, releases: list, releasesError, latest, behind, job};
        },
        run(tag, bases) {
            if (running) throw new Error("An update is already running.");
            if (!bases.length) throw new Error("Pick at least one Zigbee2MQTT instance.");
            running = true;
            const j: JobView = {
                tag,
                startedAt: new Date().toISOString(),
                steps: bases.map((base) => ({base, install: !statuses.has(base), state: "waiting"})),
            };
            job = j;
            emit();
            void execute(j, tag, bases);
            return j;
        },
        subscribe(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
    };
}
