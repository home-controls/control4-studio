/**
 * Test this device, the server's part (src/model/device-test.ts says what the test is): for a Control4 device Studio
 * can't set up yet and that is in Zigbee2MQTT, who it is, its answers to read-only questions, and what it sends while
 * its buttons are pressed. Everything goes through Home Assistant's MQTT (live.ts), as the Zigbee2MQTT page's does.
 *
 * - GET api/devices/<id>/test (who): Zigbee2MQTT's definition and exposes, from its retained `<base>/bridge/devices`;
 *   the versions; the button positions (its `button_layout`, else its actions); and the names a report must not show.
 * - POST api/devices/<id>/test/ask ({question}): one of the read-only questions (isReadOnlyQuestion: any other is refused
 *   here, before anything is sent), published as control4-z2m's `c4_get` on `<base>/<device>/set/c4_get`. control4-z2m
 *   publishes the answer in the device's state, as `c4_reply`, on `<base>/<device>`: the first new one in the question's
 *   namespace is the answer (answerTo), or none in ANSWER_WAIT.
 * - POST api/devices/<id>/test/listen ({button, gesture, ms}): what the device sends for that long, or until the action
 *   that ends the gesture and a moment after: control4-z2m's events on `control4/<ieee>/event`, and the presses Home
 *   Assistant's Control4 events entity has.
 *
 * One question or one listen at a time for a device. Nothing here writes a setting: c4_get is a Get.
 */

import contract from "../../contract/control4-z2m.json";
import {
    AFTER_END,
    type Answer,
    answerTo,
    type C4Reply,
    endsPress,
    GESTURES,
    type Heard,
    heardFrom,
    isGesture,
    isReadOnlyQuestion,
    LONGEST_LISTEN,
    positionsOf,
    replyIn,
    replyKey,
    type WhoItIs,
} from "../model/device-test";
import {nameTable} from "../model/report-clean";
import type {Overview} from "../model/z2m-status";
import {type HaSnapshot, ieeeOf} from "./inventory";
import type {LiveEvent} from "./live";
import {knownNames} from "./report";
import {listUnsupported} from "./unsupported";
import type {MqttLink} from "./z2m-updater";

/** How long Studio waits: for Zigbee2MQTT's device list, for a retained state to arrive before a question, and for an answer. */
export interface TestWaits {
    devices: number;
    settle: number;
    answer: number;
}
export const TEST_WAITS: TestWaits = {devices: 4_000, settle: 300, answer: 5_000};

/** What the test needs from the house. */
export interface TestDeps {
    mqtt: MqttLink | undefined;
    /** Home Assistant's events (live.ts), for the presses its Control4 events entity has. */
    events?(fn: (e: LiveEvent) => void): () => void;
    /** The demo house's device presses its buttons when Studio listens (demo-test-device.ts); a real one waits for the person. */
    cue?(ieee: string, button: number, gesture: keyof typeof GESTURES): void;
    waits?: TestWaits;
    now?(): number;
}

export type TestAnswer<T> = {ok: true; value: T} | {ok: false; status: number; error: string};

/** What `<base>/bridge/devices` says of one device (the fields used here). */
interface BridgeDevice {
    ieee_address?: string;
    friendly_name?: string;
    software_build_id?: string | null;
    definition?: {model?: string; vendor?: string; description?: string; exposes?: Expose[]} | null;
}
interface Expose {
    type?: string;
    name?: string;
    property?: string;
    endpoint?: string;
    values?: unknown[];
    features?: Expose[];
}

/** What a device exposes, in short, and the actions it can send. */
export function exposesOf(exposes: readonly Expose[]): {words: string[]; actions: string[]} {
    const words: string[] = [];
    let actions: string[] = [];
    for (const e of exposes) {
        const name = e.property ?? e.name ?? e.type ?? "?";
        if (e.features?.length)
            words.push(`${e.type ?? name}${e.endpoint ? ` ${e.endpoint}` : ""} (${e.features.map((f) => f.property ?? f.name).join(", ")})`);
        else if (name === "action" && Array.isArray(e.values)) {
            actions = e.values.map(String);
            words.push(`action: ${actions.length} values`);
        } else words.push(name);
    }
    return {words, actions};
}

const NOT_TESTABLE = "No Control4 device in Zigbee2MQTT that Studio can't set up has that id.";
const NO_MQTT = "No MQTT through Home Assistant: is its MQTT integration set up?";
const BUSY = "Studio is already asking or listening to this device: wait for that to finish.";
export const NOT_ASKED =
    "Studio asks a device only the read-only questions it knows: c4.sy.fwv, c4.dmx.btn, c4.dmx.led, c4.dmx.dim, c4.dmx.warn and c4.dmx.pwr.";

/** The test's three parts, over `deps`. */
export function deviceTests(deps: TestDeps) {
    const waits = deps.waits ?? TEST_WAITS;
    const now = deps.now ?? Date.now;
    const busy = new Set<string>();
    const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

    /** A device that can be tested: Control4, not set up by Studio, in Zigbee2MQTT. Its IEEE and its instance's base topic. */
    function testable(snap: HaSnapshot, id: string) {
        const u = listUnsupported(snap).find((x) => x.id === id && x.testable);
        const d = u && snap.devices.find((x) => x.id === id);
        const ieee = d ? ieeeOf(d) : null;
        if (!u || !ieee) return undefined;
        return {u, ieee, base: snap.z2m[ieee]?.base ?? "zigbee2mqtt", options: snap.z2m[ieee]?.options ?? {}};
    }

    /** What Zigbee2MQTT's retained device list says of `ieee`; undefined when it doesn't say in time. */
    async function bridgeDevice(mqtt: MqttLink, base: string, ieee: string): Promise<BridgeDevice | undefined> {
        /** The subscription, once made; when the answer came first, it is let go as soon as it is. */
        let off: (() => void) | undefined;
        let over = false;
        try {
            return await new Promise<BridgeDevice | undefined>((done) => {
                setTimeout(() => done(undefined), waits.devices);
                mqtt.subscribe(`${base}/bridge/devices`, (_t, payload) => {
                    try {
                        const list = JSON.parse(payload) as BridgeDevice[];
                        done(Array.isArray(list) ? list.find((x) => x.ieee_address?.toLowerCase() === ieee) : undefined);
                    } catch {
                        done(undefined);
                    }
                }).then(
                    (o) => {
                        if (over) o();
                        else off = o;
                    },
                    () => done(undefined),
                );
            });
        } finally {
            over = true;
            off?.();
        }
    }

    /** The topic a device's state is on and its /set under: its Zigbee2MQTT name, else its IEEE (which Zigbee2MQTT takes too). */
    const located = new Map<string, string>();
    async function topicOf(mqtt: MqttLink, base: string, ieee: string, options: Record<string, unknown>): Promise<string> {
        const known = located.get(ieee);
        if (known) return known;
        const name = (await bridgeDevice(mqtt, base, ieee))?.friendly_name ?? (typeof options.friendly_name === "string" ? options.friendly_name : ieee);
        const topic = `${base}/${name}`;
        located.set(ieee, topic);
        return topic;
    }

    /** Runs `fn` as the device's one question or listen; refused while another runs. */
    async function alone<T>(id: string, fn: () => Promise<TestAnswer<T>>): Promise<TestAnswer<T>> {
        if (busy.has(id)) return {ok: false, status: 409, error: BUSY};
        busy.add(id);
        try {
            return await fn();
        } finally {
            busy.delete(id);
        }
    }

    return {
        async who(
            snap: HaSnapshot,
            id: string,
            versions: {studio: string; homeAssistant: string | undefined; overview: Overview | undefined},
        ): Promise<TestAnswer<WhoItIs>> {
            const t = testable(snap, id);
            if (!t) return {ok: false, status: 404, error: NOT_TESTABLE};
            if (!deps.mqtt) return {ok: false, status: 501, error: NO_MQTT};
            const z = await bridgeDevice(deps.mqtt, t.base, t.ieee);
            if (z?.friendly_name) located.set(t.ieee, `${t.base}/${z.friendly_name}`);
            const {words, actions} = exposesOf(z?.definition?.exposes ?? []);
            const {positions, from} = positionsOf(t.options.button_layout, actions);
            const instance = versions.overview?.instances.find((i) => i.base === t.base);
            const def = z?.definition;
            return {
                ok: true,
                value: {
                    model: t.u.model,
                    reportedModel: t.u.reportedModel,
                    definition: def ? {model: def.model ?? "?", vendor: def.vendor ?? "?", description: def.description ?? ""} : null,
                    exposes: words,
                    softwareBuild: z?.software_build_id ?? null,
                    studio: versions.studio,
                    homeAssistant: versions.homeAssistant ?? null,
                    zigbee2mqtt: instance?.z2mVersion ?? null,
                    control4z2m: instance?.version ?? null,
                    positions,
                    positionsFrom: from,
                    names: nameTable(knownNames(snap)),
                },
            };
        },

        async ask(snap: HaSnapshot, id: string, body: unknown): Promise<TestAnswer<Answer>> {
            // refused before anything else is looked at: nothing but a read-only question is ever sent
            const question = (body as {question?: unknown} | null)?.question;
            if (!isReadOnlyQuestion(question)) return {ok: false, status: 400, error: NOT_ASKED};
            const t = testable(snap, id);
            if (!t) return {ok: false, status: 404, error: NOT_TESTABLE};
            const mqtt = deps.mqtt;
            if (!mqtt) return {ok: false, status: 501, error: NO_MQTT};
            return alone(id, async () => {
                const topic = await topicOf(mqtt, t.base, t.ieee, t.options);
                /** The replies the device's state already carried: Zigbee2MQTT repeats the last one until the next. */
                const seen = new Set<string>();
                let asked: number | undefined;
                let answered: (r: C4Reply | null) => void = () => {};
                const answer = new Promise<C4Reply | null>((done) => {
                    answered = done;
                });
                const off = await mqtt.subscribe(topic, (_t, payload) => {
                    if (asked === undefined) {
                        const r = replyIn(payload);
                        if (r) seen.add(replyKey(r));
                        return;
                    }
                    const r = answerTo(question, payload, seen);
                    if (r) answered(r);
                });
                try {
                    await sleep(waits.settle);
                    asked = now();
                    setTimeout(() => answered(null), waits.answer);
                    await mqtt.publish(`${topic}/set/c4_get`, question);
                    const reply = await answer;
                    return {ok: true, value: {question, reply, ms: now() - asked}};
                } finally {
                    off();
                }
            });
        },

        async listen(snap: HaSnapshot, id: string, body: unknown): Promise<TestAnswer<{heard: Heard[]; ms: number}>> {
            const b = (body ?? {}) as {button?: unknown; gesture?: unknown; ms?: unknown};
            const button = b.button;
            const gesture = b.gesture;
            if (typeof button !== "number" || !Number.isInteger(button) || button < 1 || button > 16 || !isGesture(gesture))
                return {ok: false, status: 400, error: "Name a button (1 to 16) and a press: tap, double or hold."};
            const ms = typeof b.ms === "number" && Number.isFinite(b.ms) ? Math.min(Math.max(b.ms, 1_000), LONGEST_LISTEN) : GESTURES[gesture].waitMs;
            const t = testable(snap, id);
            if (!t) return {ok: false, status: 404, error: NOT_TESTABLE};
            const mqtt = deps.mqtt;
            if (!mqtt) return {ok: false, status: 501, error: NO_MQTT};
            return alone(id, async () => {
                const heard: Heard[] = [];
                const from = now();
                let over: () => void = () => {};
                const done = new Promise<void>((resolve) => {
                    over = resolve;
                    setTimeout(resolve, ms);
                });
                const offMqtt = await mqtt.subscribe(`${contract.sharedTopic}/${t.ieee}/event`, (_t, payload) => {
                    const h = heardFrom(payload, now() - from);
                    if (!h) return;
                    heard.push(h);
                    if (endsPress(gesture, button, h)) setTimeout(over, AFTER_END);
                });
                const offHa = deps.events?.((e) => {
                    if (e.kind === "press" && e.device === id) heard.push({at: now() - from, source: "home-assistant", event: e.event, button: e.button});
                });
                try {
                    deps.cue?.(t.ieee, button, gesture);
                    await done;
                    return {ok: true, value: {heard: [...heard].sort((x, y) => x.at - y.at), ms: now() - from}};
                } finally {
                    offMqtt();
                    offHa?.();
                }
            });
        },
    };
}

export type DeviceTests = ReturnType<typeof deviceTests>;
