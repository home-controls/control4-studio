/**
 * The shapes of automation a move into Studio can take over whole (device-move.ts): a written-out hold that only dims, or
 * only steps a fan's speed, and one that only turns a load back on. Each is recognised by everything in it, its triggers,
 * conditions, calls, targets and waits, being known to come over: c4_device does the same for the same button or load, and
 * nothing else is lost when the automation is turned off. Anything else is no known shape, whatever it may do. Pure.
 */

import {
    bodyOf,
    type Call,
    type Config,
    callsOf,
    entitiesNamed,
    entitiesOf,
    heardText,
    longestWait,
    OTHERWISE,
    triggersOf,
    variableTexts,
} from "./automation-steps";
import {buttonsIn, type DeviceRefs, type Gesture, triggerHears} from "./other-automations";

type Condition = Record<string, unknown>;

/** A template that depends on the time or on chance, or looks entities up, wherever it is. */
const OTHER = /\b(?:now|utcnow|today_at|as_timestamp|time_since|time_until|relative_time|expand|(?:area|label|floor|device|integration)_\w+)\s*\(|\brandom\b|~/;

/** A template that says what is done otherwise, or by any but: what that is for, it doesn't name. */
const OTHERS = /\{%|\b(?:else|elif|iif|not|reject\w*)\b|!=/;

/** What dims a light: a level move, or a step of its brightness. */
const DIM = /^brightness_(?:move|step)(?:_onoff|_pct)?$/;

/** A call that dims lights and does nothing else to them: a brightness step, or a Zigbee level move or step. */
export function dims(c: Call): boolean {
    const only = (data: object) =>
        Object.keys(data).some((k) => DIM.test(k)) && Object.keys(data).every((k) => DIM.test(k) || k === "transition" || k === "entity_id");
    if (c.service === "light.turn_on") return only(c.data);
    if (c.service !== "mqtt.publish") return false;
    const payload = c.data.payload;
    if (typeof payload === "object" && payload !== null) return only(payload);
    const text = String(payload ?? c.data.payload_template ?? "");
    try {
        return only(Object(JSON.parse(text)));
    } catch {
        // a template: by the keys it names
        const keys = [...text.matchAll(/["'](\w+)["']\s*:/g)].map((m) => [m[1], null]);
        return only(Object.fromEntries(keys));
    }
}

/** A call that steps a fan's speed. */
export const stepsFan = (c: Call) => /^fan\.(?:increase|decrease)_speed$/.test(c.service);

/** The conditions a list or group of conditions is made of, and how they are put together (null for a `not`). */
function partsOf(c: Condition): {all: boolean; parts: unknown[]} | null {
    const listed = (x: unknown) => (Array.isArray(x) ? x : [x]).filter((p) => (p as Condition | null)?.enabled !== false);
    if ("and" in c) return {all: true, parts: listed(c.and)};
    if ("or" in c) return {all: false, parts: listed(c.or)};
    if (c.condition === "and") return {all: true, parts: listed(c.conditions)};
    if (c.condition === "or") return {all: false, parts: listed(c.conditions)};
    return null;
}

/** A condition's template, or undefined for any other kind. */
const templateOf = (c: unknown): string | undefined =>
    typeof c === "string" ? c : (c as Condition)?.condition === "template" ? String((c as Condition).value_template) : undefined;

/** Whether a condition only looks at what set the automation off: templates and trigger ids, and groups of them. */
function plain(c: unknown): boolean {
    if (templateOf(c) !== undefined) return true;
    if (typeof c !== "object" || c === null) return false;
    const group = partsOf(c as Condition);
    return group ? group.parts.every(plain) : (c as Condition).condition === "trigger";
}

/** Whether a condition holds only for the device `refs` names: a template that says so, and nothing that says otherwise. */
function tellsApart(c: unknown, refs: DeviceRefs): boolean {
    let text = templateOf(c)?.toLowerCase();
    if (text === undefined) {
        const group = typeof c === "object" && c !== null ? partsOf(c as Condition) : null;
        return !!group && (group.all ? group.parts.some((p) => tellsApart(p, refs)) : group.parts.every((p) => tellsApart(p, refs)));
    }
    const is = new RegExp(`==\\s*\\\\?['"](?:${refs.id}|${refs.ieee})\\\\?['"]|['"](?:${refs.id}|${refs.ieee})\\\\?['"]\\s*==`);
    // an "or" beside it lets others in; one inside brackets (either of two buttons) doesn't
    if (/\bor\b/.test(text)) for (let was = ""; was !== text; ) [was, text] = [text, text.replace(/\([^()]*\)/g, "")];
    return is.test(text) && !/\bor\b/.test(text);
}

/** A hold a button's own hold can take over: what it does, and each of its calls with the buttons it runs for. */
export interface HoldShape {
    does: "dims" | "fan";
    calls: {call: Call; buttons: number[]}[];
}

/**
 * The hold an automation is on a device's buttons, or null when it is anything more. It hears holds, on buttons it names,
 * of this device and no other; it runs whatever the time and whatever else is on; and all it does is dim, or step a fan's
 * speed. `mine` is what it may name besides what it works on: the device's own entities and its buttons' Targets.
 */
export function holdShape(
    config: Config,
    hears: {gestures: readonly Gesture[]; buttons: readonly number[]},
    refs: DeviceRefs,
    mine: ReadonlySet<string>,
): HoldShape | null {
    if (hears.gestures.length !== 1 || hears.gestures[0] !== "hold" || !hears.buttons.length) return null;
    const calls = callsOf(config);
    const does = !calls.length ? null : calls.every(dims) ? "dims" : calls.every(stepsFan) ? "fan" : null;
    const body = bodyOf(config);
    if (!does || OTHER.test(body) || OTHERS.test(body)) return null;
    // it is set off by this device's buttons and nothing else, and names no other device
    const heard = triggersOf(config).map((t) =>
        triggerHears(t, refs) === "shared" && String(t.topic ?? "").endsWith("/action") ? null : triggerHears(t, refs),
    );
    if (heard.includes(null)) return null;
    const devices = [
        ...heardText(config)
            .toLowerCase()
            .matchAll(/\b(?:0x[0-9a-f]{16}|[0-9a-f]{32})\b/g),
    ].map((m) => m[0]);
    if (devices.some((d) => d !== refs.ieee && d !== refs.id)) return null;
    const when = calls.flatMap((c) => c.when);
    if (!when.every((c) => c !== OTHERWISE && plain(c))) return null;
    // on a topic or event other devices share, each call is for this one
    if (heard.includes("shared") && !calls.every((c) => c.when.some((w) => tellsApart(w, refs)))) return null;
    const worked = new Set(calls.flatMap((c) => entitiesOf(c.entities, config, []) ?? []));
    if (!entitiesNamed(config).every((e) => mine.has(e) || worked.has(e))) return null;
    /** The buttons a call runs for: those its conditions leave of the ones the automation hears. */
    const at = (c: Call) =>
        c.when.reduce<number[]>(
            (left, w) => {
                const named = buttonsIn(JSON.stringify(w), refs.buttons);
                const both = left.filter((n) => named.includes(n));
                return both.length ? both : left;
            },
            [...hears.buttons],
        );
    return {does, calls: calls.map((call) => ({call, buttons: at(call)}))};
}

/**
 * What a hold's call works on (`on`; undefined when that can't be read, empty for a Zigbee topic that isn't any known
 * light's), and whether each of its buttons works all of it, or (`picks`) one of them, picked when it runs.
 */
export function worksOn(c: Call, config: Config, topicLights: (topic: string) => readonly string[]): {on: readonly string[] | undefined; picks: boolean} {
    if (c.service !== "mqtt.publish") return {on: c.wider || !c.entities.length ? undefined : entitiesOf(c.entities, config, []), picks: false};
    const topic = String(c.data.topic ?? "");
    if (!topic.includes("{{")) return {on: topicLights(topic), picks: false};
    // one picked in the topic itself can't be read; one picked from a variable is one of those it names
    if (/['"(]/.test(topic) || !variableTexts(config).length) return {on: undefined, picks: true};
    return {on: variableTexts(config).flatMap((t) => topicLights(t.includes("/") ? t : `/${t}`)), picks: true};
}

/** Whether a condition on keeping a load on is only that it is off, which is when it is kept on anyway. */
function onlyOff(c: unknown): boolean {
    const template = templateOf(c);
    if (template !== undefined)
        return /^\s*\{\{-?\s*(?:is_state\([^()]*,\s*['"]off['"]\s*\)|trigger\.to_state\.state\s*==\s*['"]off['"]|\w+\s*\|\s*(?:count|length)\s*>\s*0)\s*-?\}\}\s*$/.test(
            template,
        );
    const s = c as Condition | null;
    return typeof s === "object" && s?.condition === "state" && s.state === "off" && s.for === undefined && s.attribute === undefined;
}

/** Whether a call turns a load all the way on and does nothing else to it. */
function fullyOn(c: Call): boolean {
    const {entity_id: _entity, transition: _transition, ...rest} = c.data;
    return Object.entries(rest).every(([k, v]) => (k === "brightness_pct" && Number(v) === 100) || (k === "brightness" && Number(v) === 255));
}

/** Whether an automation waits for something, or repeats until something, whatever that may be. */
const waits = (config: Config) => /"(?:wait_for_trigger|wait_template|while|until|count)":/.test(JSON.stringify(config.actions ?? config.action ?? []));

/** The longest a load may stay off before an automation that keeps it on turns it back on, to be the same as c4_device's 5 s. */
const SOON = 60;

/**
 * Whether an automation that watches loads go off turns `mine`, which are among them, back on: "only" when that is all it
 * does, soon, fully and always, and it names nothing but the loads it watches; "more" when it does something else too, or
 * only sometimes; "unclear" when what it turns on can't be read; null when it turns something else on, or nothing.
 */
export function keepsOn(config: Config, mine: readonly string[], watched: readonly string[]): "only" | "more" | "unclear" | null {
    const calls = callsOf(config);
    const on = calls.filter(
        (c) => /^(?:light|switch|fan|homeassistant|.*\{\{.*)\.turn_on$/.test(c.service) || (c.service === "device" && /"type":"turn_on"/.test(c.text)),
    );
    const targets = on.map((c) => (c.wider || !c.entities.length ? undefined : entitiesOf(c.entities, config, watched)));
    if (!targets.some((t) => t?.some((e) => mine.includes(e)))) return targets.includes(undefined) ? "unclear" : null;
    const only =
        calls.length === on.length &&
        targets.every((t) => t?.every((e) => watched.includes(e))) &&
        calls.every((c) => fullyOn(c) && c.when.every(onlyOff)) &&
        (longestWait(config) ?? Number.POSITIVE_INFINITY) <= SOON &&
        !OTHER.test(bodyOf(config)) &&
        !waits(config) &&
        triggersOf(config).every((t) => t.from === undefined || t.from === "on") &&
        entitiesNamed(config).every((e) => watched.includes(e));
    return only ? "only" : "more";
}

/** Whether an automation sets a number: a number.set_value whose target names it, or a template a variable or list names it for. */
export function setsNumber(config: Config, number: string): boolean {
    const names = (text: string) => new RegExp(`(?<![\\w.])${number.replace(".", "\\.")}(?!\\w)`).test(text);
    const sets = callsOf(config).filter((c) => c.service === "number.set_value");
    const targets = JSON.stringify(sets.map((c) => c.entities));
    if (names(targets)) return true;
    if (!targets.includes("{{")) return false;
    // its triggers say what starts it, not what it sets
    const {triggers: _triggers, trigger: _trigger, ...rest} = config;
    return names(bodyOf(rest));
}
