/**
 * Getting started: what has to be in place before a house's first Control4 device can be set up, as steps in the order
 * they are done, each with whether it is done, what is wrong in a plain sentence when it isn't, and what fixes it: an
 * action Studio can do (install a blueprint, put control4-z2m on a Zigbee2MQTT instance) or the guide. Pure: the facts
 * are what the server already knows (src/server/getting-started.ts gathers them).
 *
 * The steps: Home Assistant's MQTT integration; the Zigbee2MQTT instances found through it; control4-z2m on them; the
 * blueprints Studio installs; the Control4 devices and their events entities; a first device set up.
 *
 * What is normal life is not a step left to do, so the panel doesn't stay for ever:
 *
 * - **Devices not set up yet.** The last step is done once one device has its automation. The rest are counted on its
 *   line and wait in the list's "Not set up" filter.
 * - **A blueprint nothing uses.** c4_remote is needed once the house has a remote, c4_kp_led_notify once it has an
 *   LED alert. Until then each is offered, and says it is optional.
 * - **A Zigbee2MQTT instance without control4-z2m, once another has it.** Studio can't tell whether it has Control4
 *   devices (they only show once control4-z2m is there), so it is offered there and left to the user. One that holds
 *   Control4 devices Studio knows of is not optional.
 * - **An older control4-z2m release.** Only a release too old for something the house has counts (remote menus); the
 *   Zigbee2MQTT tab says when a newer one is out.
 */

import type {StudioBlueprint} from "./blueprint-status";
import {compareVersions} from "./z2m-status";

/** The guide's Getting started section, for what Studio can't do itself. */
export const GUIDE = "https://github.com/home-controls/control4-studio/blob/main/control4_studio/DOCS.md#getting-started";

/** The control4-z2m release the menus on a remote's screen need. */
export const MENUS_NEED = "0.5.0";

/** A blueprint as Home Assistant has it, against Studio's copy. */
export interface StartBlueprint {
    /** `same`: Studio's copy. `differs`: another copy. `missing`: Home Assistant has none. `unread`: it has one Studio can't read. */
    state: "same" | "differs" | "missing" | "unread";
    /** How another copy differs, in words ("lacks 1 input Studio's has"); none when the inputs are the same. */
    differs?: string;
}

/** A Zigbee2MQTT instance, as far as the steps need it. */
export interface StartInstance {
    base: string;
    /** Its advanced.enable_external_js; undefined when its bridge info doesn't say. */
    externalJs?: boolean;
    /** The control4-z2m release it runs ("dev" for a build from source); absent when it reports none. */
    version?: string;
    /** The problems its control4-z2m reports. */
    problems: string[];
}

/** A Control4 device or remote in Home Assistant, as far as the steps need it. */
export interface StartDevice {
    id: string;
    name: string;
    remote: boolean;
    /** Its Zigbee2MQTT instance's base topic; null when Studio doesn't know it. */
    base: string | null;
    /** Whether it has its Control4 events entity. */
    events: boolean;
    /** Whether it has its c4_device or c4_remote automation. */
    setUp: boolean;
}

/** What the server knows. */
export interface StartFacts {
    /** Whether Studio can use MQTT through Home Assistant, and what it was told when it can't. */
    mqtt: {ok: true} | {ok: false; why?: string};
    instances: StartInstance[];
    /** The newest full control4-z2m release on offer; undefined when the releases can't be listed. */
    latest?: {tag: string; version: string};
    blueprints: Record<StudioBlueprint, StartBlueprint>;
    devices: StartDevice[];
    /** How many LED alerts (c4_kp_led_notify automations) the house has. */
    alerts: number;
}

/** What fixes something. Each is something the page could already do; the steps add nothing that changes the house. */
export type Fix =
    /** Install Studio's copy of a blueprint; `replaces` when Home Assistant has another copy, which is kept. */
    | {kind: "blueprint"; label: string; blueprint: StudioBlueprint; replaces: boolean}
    /** Put a control4-z2m release on an instance: a first install, or an update. */
    | {kind: "control4-z2m"; label: string; tag: string; base: string; install: boolean}
    /** The Zigbee2MQTT tab, where a release is picked by hand. */
    | {kind: "tab"; label: string}
    /** Something Studio can't do: the guide says how. */
    | {kind: "guide"; label: string; href: string}
    /** Narrow the device list to the devices meant. */
    | {kind: "show"; label: string; filter: "unset" | "problems"};

/** One thing in a step that is not in place. */
export interface StartItem {
    /** What a panel folded by hand remembers it by. */
    key: string;
    /** What is wrong, in a plain sentence. */
    text: string;
    /** Not needed yet, or not Studio's to decide: it is offered, and the step is done without it. */
    optional: boolean;
    fix?: Fix;
}

export type StepId = "mqtt" | "zigbee2mqtt" | "control4-z2m" | "blueprints" | "devices" | "first";

export interface Step {
    id: StepId;
    title: string;
    /** `waiting`: it can't be looked at until an earlier step is done. */
    state: "done" | "todo" | "waiting";
    /** Where it stands, in a few words, after its title. */
    summary: string;
    /** What the step is for, in a sentence. */
    about: string;
    items: StartItem[];
}

export interface GettingStarted {
    steps: Step[];
    /** How many steps are not done. */
    left: number;
    /** The first step to do: the one the panel opens. Null when every step is done. */
    next: StepId | null;
    /** The key of everything that keeps a step from being done. */
    missing: string[];
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "a", "a and b", "a, b and c". */
const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
/** The first few names, then how many more. */
const some = (names: string[], few = 3) => (names.length > few ? `${names.slice(0, few).join(", ")} and ${names.length - few} more` : listed(names));

const guide = (label = "How, in the guide"): Fix => ({kind: "guide", label, href: GUIDE});

function mqttStep(f: StartFacts): Step {
    const base = {
        id: "mqtt" as const,
        title: "Home Assistant's MQTT integration",
        about: "Zigbee2MQTT's devices reach Home Assistant through it, and Studio finds Zigbee2MQTT and puts control4-z2m on it through it.",
    };
    if (f.mqtt.ok) return {...base, state: "done", summary: "Studio can use it", items: []};
    const text = `Studio can't use MQTT through Home Assistant${f.mqtt.why ? ` (${f.mqtt.why.replace(/[.\s]+$/, "")})` : ""}. Add Home Assistant's MQTT integration, on the broker Zigbee2MQTT uses.`;
    return {...base, state: "todo", summary: "Studio can't use it", items: [{key: "mqtt", text, optional: false, fix: guide()}]};
}

function zigbee2mqttStep(f: StartFacts): Step {
    const base = {
        id: "zigbee2mqtt" as const,
        title: "Zigbee2MQTT",
        about: "Your Control4 devices are paired to Zigbee2MQTT. Studio looks for every instance of it on the broker.",
    };
    if (!f.mqtt.ok) return {...base, state: "waiting", summary: "Studio looks for it through MQTT, once that works", items: []};
    const names = f.instances.map((i) => i.base);
    if (names.length)
        return {...base, state: "done", summary: names.length === 1 ? `found: ${names[0]}` : `${names.length} instances found: ${some(names)}`, items: []};
    const text =
        "No Zigbee2MQTT instance has shown itself on Home Assistant's MQTT broker. Check that Zigbee2MQTT is running, and that it uses the same broker as Home Assistant's MQTT integration.";
    return {...base, state: "todo", summary: "none found", items: [{key: "zigbee2mqtt", text, optional: false, fix: guide()}]};
}

/** Each device's instance: the one Studio knows, or the only one there is. */
function placed(f: StartFacts): (d: StartDevice) => string | null {
    const only = f.instances.length === 1 ? f.instances[0].base : null;
    return (d) => d.base ?? only;
}

function control4Step(f: StartFacts): Step {
    const base = {
        id: "control4-z2m" as const,
        title: "control4-z2m on Zigbee2MQTT",
        about: "control4-z2m is what lets Zigbee2MQTT talk to Control4 devices. It gives each one the Control4 events entity its automation hears button presses through.",
    };
    if (!f.mqtt.ok || !f.instances.length) return {...base, state: "waiting", summary: "once Zigbee2MQTT is found", items: []};
    const at = placed(f);
    const running = f.instances.filter((i) => i.version !== undefined);
    const latest = f.latest;
    const tab: Fix = {kind: "tab", label: "Open the Zigbee2MQTT tab"};
    /** The newest release on an instance, or the tab when the releases can't be listed or the newest is too old too. */
    const put = (i: StartInstance, install: boolean, atLeast?: string): Fix =>
        latest && !(atLeast && compareVersions(latest.version, atLeast) < 0)
            ? {kind: "control4-z2m", label: install ? `Install control4-z2m ${latest.tag}` : `Update to ${latest.tag}`, tag: latest.tag, base: i.base, install}
            : tab;
    const items: StartItem[] = [];
    for (const i of f.instances) {
        const key = `control4-z2m:${i.base}`;
        const here = f.devices.filter((d) => at(d) === i.base);
        // a remote whose instance Studio doesn't know may be on this one
        const menus = here.some((d) => d.remote) || f.devices.some((d) => d.remote && at(d) === null);
        if (i.version === undefined) {
            // without control4-z2m its Control4 devices don't show, so Studio only knows of ones a converter put there by hand
            const optional = running.length > 0 && here.length === 0;
            const needs = optional
                ? " It needs it only if it has Control4 devices: they show here once it does."
                : here.length
                  ? ` ${plural(here.length, "Control4 device")} on it ${here.length === 1 ? "needs" : "need"} it.`
                  : "";
            if (i.externalJs === false)
                items.push({
                    key,
                    optional,
                    text: `${i.base} has no control4-z2m, and its external JS is off, so Studio can't install it.${needs} Turn on advanced.enable_external_js in its Zigbee2MQTT settings; Studio can install it then.`,
                    fix: guide(),
                });
            else items.push({key, optional, text: `${i.base} has no control4-z2m yet.${needs}`, fix: put(i, true)});
        } else if (i.problems.length) {
            items.push({
                key,
                optional: false,
                text: `control4-z2m on ${i.base} reports ${i.problems.length === 1 ? "a problem" : "problems"}: ${i.problems.join(", ")}. Put a release on it again.`,
                fix: put(i, false),
            });
        } else if (menus && i.version !== "dev" && compareVersions(i.version, MENUS_NEED) < 0) {
            items.push({
                key,
                optional: false,
                text: `${i.base} runs control4-z2m ${i.version}. The menus on a remote's screen need ${MENUS_NEED} or later.`,
                fix: put(i, false, MENUS_NEED),
            });
        }
    }
    const todo = items.filter((x) => !x.optional);
    if (todo.length) {
        const summary = !running.length
            ? "not installed yet"
            : todo.length === 1
              ? `${todo[0].key.slice("control4-z2m:".length)} needs attention`
              : `${todo.length} instances need attention`;
        // what is to do first, then what is only offered
        return {...base, state: "todo", summary, items: [...todo, ...items.filter((x) => x.optional)]};
    }
    const summary =
        running.length < f.instances.length
            ? `on ${running.length} of ${f.instances.length} instances`
            : running.length === 1
              ? `${running[0].version === "dev" ? "built from source" : running[0].version}, on ${running[0].base}`
              : `on all ${running.length} instances`;
    return {...base, state: "done", summary, items};
}

/** What each blueprint is for, and what needs it. */
const BLUEPRINTS: {name: StudioBlueprint; makes: string; onlyFor: string}[] = [
    {name: "c4_device", makes: "Every wall device's automation is made from it.", onlyFor: "Only wall devices need it: optional until you have one."},
    {name: "c4_remote", makes: "Every remote's automation is made from it.", onlyFor: "Only an SR250 or SR260 remote needs it: optional until you have one."},
    {
        name: "c4_kp_led_notify",
        makes: "Every LED alert is made from it.",
        onlyFor: "Only LED alerts need it: optional until you add one, and a device's page offers it then.",
    },
];

function blueprintsStep(f: StartFacts): Step {
    const base = {
        id: "blueprints" as const,
        title: "Studio's blueprints in Home Assistant",
        about: "Studio saves ordinary Home Assistant automations, made from blueprints it brings with it. Home Assistant needs the same copies Studio was built with.",
    };
    const remotes = f.devices.filter((d) => d.remote).length;
    const wall = f.devices.length - remotes;
    // a house with nothing yet starts with wall devices' blueprint
    const needed: Record<StudioBlueprint, boolean> = {c4_device: wall > 0 || remotes === 0, c4_remote: remotes > 0, c4_kp_led_notify: f.alerts > 0};
    const items: StartItem[] = [];
    for (const {name, makes, onlyFor} of BLUEPRINTS) {
        const b = f.blueprints[name];
        const key = `blueprint:${name}`;
        const optional = !needed[name];
        if (b.state === "missing")
            items.push({
                key,
                optional,
                text: `Home Assistant doesn't have the ${name} blueprint yet. ${optional ? onlyFor : makes}`,
                fix: {kind: "blueprint", label: `Install ${name}`, blueprint: name, replaces: false},
            });
        else if (b.state === "differs")
            items.push({
                key,
                optional,
                text: `Home Assistant's ${name} blueprint is not the copy Studio was built with${b.differs ? `: it ${b.differs}` : ""}. Studio edits the inputs its own copy has; the automations run on Home Assistant's.${optional ? " Nothing uses it yet." : ""}`,
                fix: {kind: "blueprint", label: "Install Studio's copy", blueprint: name, replaces: true},
            });
        else if (b.state === "unread")
            // nothing says it is wrong, so it holds nothing up
            items.push({
                key,
                optional: true,
                text: `Home Assistant has a ${name} blueprint that Studio can't read, so it can't check that it is its own copy.`,
                fix: {kind: "blueprint", label: "Install Studio's copy", blueprint: name, replaces: true},
            });
    }
    const todo = items.filter((x) => !x.optional);
    const nameOf = (x: StartItem) => x.key.slice("blueprint:".length);
    if (todo.length) {
        const missing = todo.filter((x) => f.blueprints[nameOf(x) as StudioBlueprint].state === "missing").map(nameOf);
        const other = todo.filter((x) => !missing.includes(nameOf(x))).map(nameOf);
        const summary = [
            missing.length ? `${listed(missing)} ${missing.length === 1 ? "isn't" : "aren't"} installed` : "",
            other.length ? `${listed(other)} ${other.length === 1 ? "differs" : "differ"} from Studio's` : "",
        ]
            .filter(Boolean)
            .join("; ");
        return {...base, state: "todo", summary, items: [...todo, ...items.filter((x) => x.optional)]};
    }
    const same = BLUEPRINTS.map((b) => b.name).filter((n) => f.blueprints[n].state === "same");
    const summary = same.length ? `${listed(same)} ${same.length === 1 ? "is Studio's copy" : "are Studio's copies"}` : "nothing the house needs is missing";
    return {...base, state: "done", summary, items};
}

function devicesStep(f: StartFacts): Step {
    const base = {
        id: "devices" as const,
        title: "Your Control4 devices in Home Assistant",
        about: "Each Control4 device paired to Zigbee2MQTT shows in Home Assistant, with a Control4 events entity that says which button was pressed.",
    };
    if (!f.devices.length) {
        const running = f.instances.filter((i) => i.version !== undefined).map((i) => i.base);
        // no instance with control4-z2m: a Control4 device can't show yet
        if (!running.length) return {...base, state: "waiting", summary: "they show once control4-z2m is on their Zigbee2MQTT", items: []};
        const text = `No Control4 device has reached Home Assistant yet. Pair your devices in Zigbee2MQTT, on an instance with control4-z2m (${some(running)}), with Zigbee2MQTT's Home Assistant integration turned on. Each one shows here as soon as Home Assistant has it.`;
        return {...base, state: "todo", summary: "none found yet", items: [{key: "devices", text, optional: false, fix: guide()}]};
    }
    const without = f.devices.filter((d) => !d.events);
    if (!without.length) return {...base, state: "done", summary: `${f.devices.length} found, each with its Control4 events entity`, items: []};
    const names = some(without.map((d) => d.name));
    const text = `${without.length === 1 ? `${names} has` : `${without.length} devices have`} no Control4 events entity, so ${without.length === 1 ? "its" : "their"} buttons can't run an automation${without.length === 1 ? "" : `: ${names}`}. Update control4-z2m on ${without.length === 1 ? "its" : "their"} Zigbee2MQTT instance, and check that Zigbee2MQTT's Home Assistant integration is on.`;
    return {
        ...base,
        state: "todo",
        summary: `${plural(without.length, "device")} without ${without.length === 1 ? "its" : "their"} Control4 events entity`,
        items: [{key: "events", text, optional: false, fix: {kind: "show", label: "Show what needs attention", filter: "problems"}}],
    };
}

function firstStep(f: StartFacts): Step {
    const base = {
        id: "first" as const,
        title: "A first device set up",
        about: "Pick a device in the list, click a button on its drawing, choose what it does, and save. Studio writes its automation.",
    };
    const n = f.devices.length;
    if (!n) return {...base, state: "waiting", summary: "once a device is found", items: []};
    const unset = f.devices.filter((d) => !d.setUp).length;
    if (unset === n) {
        const text = `${n === 1 ? "Your device isn't" : `None of your ${n} devices is`} set up yet. Pick ${n === 1 ? "it" : "one"} in the list below, click a button on its drawing, choose what it does, and save.`;
        return {...base, state: "todo", summary: "none yet", items: [{key: "first", text, optional: false}]};
    }
    if (!unset) return {...base, state: "done", summary: n === 1 ? "your device is set up" : `all ${n} are set up`, items: []};
    const text = `${plural(unset, "device")} ${unset === 1 ? "isn't" : "aren't"} set up yet. ${unset === 1 ? "It waits" : "They wait"} under Not set up until you get to ${unset === 1 ? "it" : "them"}.`;
    return {
        ...base,
        state: "done",
        summary: `${n - unset} of ${n} are set up`,
        items: [{key: "unset", text, optional: true, fix: {kind: "show", label: unset === 1 ? "Show it" : "Show them", filter: "unset"}}],
    };
}

/** The steps, in order, from what the server knows. */
export function gettingStarted(f: StartFacts): GettingStarted {
    const steps = [mqttStep(f), zigbee2mqttStep(f), control4Step(f), blueprintsStep(f), devicesStep(f), firstStep(f)];
    return {
        steps,
        left: steps.filter((s) => s.state !== "done").length,
        next: steps.find((s) => s.state === "todo")?.id ?? null,
        missing: steps.filter((s) => s.state === "todo").flatMap((s) => s.items.filter((x) => !x.optional).map((x) => x.key)),
    };
}

/**
 * Whether a panel folded by hand stays folded: `foldedWith` is what was missing when it was folded (null: not folded).
 * It stays folded while nothing else is missing, and opens again when something is. With nothing missing there is no
 * panel, and nothing is remembered: what goes missing later shows.
 */
export function staysFolded(missing: readonly string[], foldedWith: readonly string[] | null): boolean {
    return foldedWith !== null && missing.length > 0 && missing.every((k) => foldedWith.includes(k));
}
