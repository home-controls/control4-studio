/**
 * The demo house's devices Studio can't set up, as Test this device meets them (device-test.ts), in front of the demo's
 * Zigbee2MQTT broker (z2m-demo.ts): Zigbee2MQTT's retained device list names them with a definition, and the demo's
 * made-up model, a KD120 in all but name, answers questions and presses its buttons when Studio listens.
 *
 * - Its answers are made up, in the shape control4-z2m publishes one (`c4_reply` in the device's state): they are not what
 *   a real KD120 says. The device that has just joined answers nothing, as one that hasn't checked in may not.
 * - A press is control4-z2m's events for the gesture, on `control4/<ieee>/event`, faster than a person's (a hold of half a
 *   second), each also as a press Home Assistant's Control4 events entity would have (`pressed`). Only its positions
 *   (button_layout) press: a button it hasn't got sends nothing.
 *
 * Everything else goes to the broker behind it.
 */

import contract from "../../contract/control4-z2m.json";
import {type Gesture, positionsOf} from "../model/device-test";
import {DEMO_UNKNOWN_MODEL} from "./demo";
import {type HaSnapshot, ieeeOf} from "./inventory";
import {GENERIC_MODEL, listUnsupported} from "./unsupported";
import type {MqttLink} from "./z2m-updater";

/** A demo device the test may meet. */
export interface DemoTestDevice {
    id: string;
    ieee: string;
    name: string;
    model: string;
    base: string;
    /** Its button positions; none for one that presses nothing. */
    positions: number[];
    /** Whether it answers questions. */
    answers: boolean;
}

/** The demo house's devices Test this device may meet: those it can't set up, in Zigbee2MQTT. Only its made-up model answers and presses. */
export function demoUntested(snap: HaSnapshot): DemoTestDevice[] {
    return listUnsupported(snap).flatMap((u) => {
        const d = snap.devices.find((x) => x.id === u.id);
        const ieee = d && ieeeOf(d);
        if (!d || !ieee) return [];
        const answers = d.model_id === DEMO_UNKNOWN_MODEL;
        const z = snap.z2m[ieee];
        const positions = answers ? positionsOf(z?.options.button_layout, []).positions : [];
        return [{id: d.id, ieee, name: d.name ?? ieee, model: d.model_id ?? "", base: z?.base ?? "zigbee2mqtt", positions, answers}];
    });
}

const KD120 = contract.models.find((m) => m.model === "C4-KD120");

/** Zigbee2MQTT's definition of a demo device, as its device list has it. */
function definitionOf(d: DemoTestDevice) {
    if (d.model === GENERIC_MODEL)
        return {
            model: GENERIC_MODEL,
            vendor: "Control4",
            description: "Control4 device (model not known yet)",
            exposes: [{type: "enum", name: "action", property: "action", values: []}],
        };
    return {
        model: d.model,
        vendor: "Control4",
        description: "Keypad dimmer (untested)",
        exposes: [
            {
                type: "light",
                features: [
                    {name: "state", property: "state"},
                    {name: "brightness", property: "brightness"},
                ],
            },
            {type: "enum", name: "action", property: "action", values: Object.keys(KD120?.actions ?? {})},
            ...["power", "voltage", "energy", "linkquality"].map((p) => ({type: "numeric", name: p, property: p})),
        ],
    };
}

/** A made-up answer to `question`, as a KD120 might give one: status 000, then the question's words and some data. */
function madeUpAnswer(question: string): string[] {
    const [ns, ...args] = question.split(" ");
    if (ns === "c4.sy.fwv") return ["05", "02", "1c"];
    if (ns === "c4.dmx.btn") return [...args, args[0] === "00" ? "01" : "00"];
    if (ns === "c4.dmx.led") return [...args, args[1] === "00" ? "000000" : "0000ff"];
    if (ns === "c4.dmx.dim") return ["00", "64"];
    if (ns === "c4.dmx.warn") return [...args, "00"];
    return ["00"];
}

/** The actions a gesture sends, by its suffix, with when each comes (ms after Studio starts listening). */
const PRESSES: Record<Gesture, [suffix: string, ms: number][]> = {
    tap: [
        ["press", 200],
        ["release", 320],
        ["fast_single", 600],
        ["single", 900],
    ],
    double: [
        ["press", 200],
        ["release", 300],
        ["press", 420],
        ["release", 520],
        ["fast_double", 800],
        ["double", 1_100],
    ],
    hold: [
        ["press", 200],
        ["hold", 700],
        ["hold_release", 1_000],
    ],
};

/** `inner` with the demo's untested devices in front: their device list, their answers and their presses. */
export function demoTestDevices(
    inner: MqttLink,
    devices: DemoTestDevice[],
    pressed?: (device: string, button: number, event: string) => void,
): MqttLink & {cue(ieee: string, button: number, gesture: Gesture): void} {
    const subs = new Set<{topic: string; fn: (topic: string, payload: string) => void}>();
    const deliver = (topic: string, payload: string) => {
        for (const s of [...subs]) if (s.topic === topic) s.fn(topic, payload);
    };
    const later = (ms: number, fn: () => void) => setTimeout(fn, ms).unref?.();
    let sequence = 0x40;
    const deviceList = (base: string) =>
        JSON.stringify(
            devices
                .filter((d) => d.base === base)
                .map((d) => ({ieee_address: d.ieee, friendly_name: d.name, software_build_id: null, definition: definitionOf(d)})),
        );
    const handles = (topic: string) =>
        devices.some((d) => topic === `${d.base}/bridge/devices` || topic === `${d.base}/${d.name}` || topic === `${contract.sharedTopic}/${d.ieee}/event`);
    return {
        async subscribe(topic, fn) {
            if (!handles(topic)) return inner.subscribe(topic, fn);
            const sub = {topic, fn};
            subs.add(sub);
            // the device list is retained: a new subscriber has it at once
            const base = topic.slice(0, -"/bridge/devices".length);
            if (topic.endsWith("/bridge/devices")) later(50, () => fn(topic, deviceList(base)));
            return () => subs.delete(sub);
        },
        async publish(topic, payload) {
            const d = devices.find((x) => topic === `${x.base}/${x.name}/set/c4_get`);
            if (!d) return inner.publish(topic, payload);
            if (!d.answers) return;
            const seq = (sequence++ & 0xffff).toString(16).padStart(4, "0");
            const [ns] = payload.split(" ");
            const data = madeUpAnswer(payload);
            const reply = {sequence: seq, status: "000", namespace: ns, data, raw_text: `0r${seq} 000 ${ns} ${data.join(" ")}`};
            later(120, () => deliver(`${d.base}/${d.name}`, JSON.stringify({state: "ON", brightness: 128, linkquality: 120, c4_reply: reply})));
        },
        cue(ieee, button, gesture) {
            const d = devices.find((x) => x.ieee === ieee);
            if (!d?.positions.includes(button)) return;
            for (const [suffix, ms] of PRESSES[gesture]) {
                const gestureName = suffix as keyof typeof contract.gestures;
                const command = contract.gestures[gestureName];
                const event = {
                    ieee,
                    device: d.name,
                    model: d.model,
                    action: `button_${button}_${suffix}`,
                    button: `button_${button}`,
                    gesture: suffix,
                    command,
                    button_id: button - 1,
                    base: d.base,
                    event_type: command,
                };
                later(ms, () => {
                    deliver(`${contract.sharedTopic}/${ieee}/event`, JSON.stringify(event));
                    pressed?.(d.id, button, command);
                });
            }
        },
    };
}
