// Getting started (src/model/getting-started.ts): the steps in order for a house with nothing of Studio's, each step
// missing alone, everything in place, no MQTT and no devices; what is normal life and so no step (devices not set up, a
// blueprint nothing uses, an instance left without control4-z2m); the panel folded by hand; and the demo house, where
// fixing a step ticks it (src/server/getting-started.ts, on the demo's store and Zigbee2MQTT side).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import type {BlueprintStatus, StudioBlueprint} from "../src/model/blueprint-status";
import type {Inputs} from "../src/model/device-config";
import {
    type GettingStarted,
    GUIDE,
    gettingStarted,
    type StartBlueprint,
    type StartDevice,
    type StartFacts,
    type StartInstance,
    type StepId,
    staysFolded,
} from "../src/model/getting-started";
import {compareBlueprints} from "../src/server/blueprint-check";
import {demoSnapshot} from "../src/server/demo";
import {startBlueprint, startDevices, startFacts} from "../src/server/getting-started";
import {demoStore} from "../src/server/store";
import {demoZ2m} from "../src/server/z2m-demo";
import {type JobView, updater} from "../src/server/z2m-updater";

const ROOT = path.resolve(__dirname, "..");
const bundled = (name: StudioBlueprint) => fs.readFileSync(path.join(ROOT, "blueprints", `${name}.yaml`), "utf8");
const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.join(ROOT, "test", "fixtures", "c4-device-automations.json"), "utf8"));

const SAME: StartBlueprint = {state: "same"};
const MISSING: StartBlueprint = {state: "missing"};
const device = (n: number, more: Partial<StartDevice> = {}): StartDevice => ({
    id: n.toString(16).padStart(32, "0"),
    name: `Dimmer ${n}`,
    remote: false,
    base: "zigbee2mqtt",
    events: true,
    setUp: true,
    ...more,
});
const instance = (base: string, version?: string, more: Partial<StartInstance> = {}): StartInstance => ({
    base,
    externalJs: true,
    version,
    problems: [],
    ...more,
});

/** A house with everything in place: one instance on the newest control4-z2m, the blueprints, three devices set up, one of them a remote. */
const ready = (): StartFacts => ({
    mqtt: {ok: true},
    instances: [instance("zigbee2mqtt", "0.5.0")],
    latest: {tag: "v0.5.0", version: "0.5.0"},
    blueprints: {c4_device: SAME, c4_remote: SAME, c4_kp_led_notify: SAME},
    devices: [device(1), device(2), device(3, {name: "Remote", remote: true})],
    alerts: 1,
});
/** A Home Assistant with Zigbee2MQTT and nothing else of Studio's. */
const fresh = (): StartFacts => ({
    mqtt: {ok: true},
    instances: [instance("zigbee2mqtt")],
    latest: {tag: "v0.5.0", version: "0.5.0"},
    blueprints: {c4_device: MISSING, c4_remote: MISSING, c4_kp_led_notify: MISSING},
    devices: [],
    alerts: 0,
});

const states = (g: GettingStarted) => Object.fromEntries(g.steps.map((s) => [s.id, s.state]));
const step = (g: GettingStarted, id: StepId) => {
    const s = g.steps.find((x) => x.id === id);
    if (!s) throw new Error(`no step ${id}`);
    return s;
};
const ALL_DONE = {mqtt: "done", zigbee2mqtt: "done", "control4-z2m": "done", blueprints: "done", devices: "done", first: "done"};

describe("the steps", () => {
    it("are six, in the order they are done, each with a title and what it is for", () => {
        const g = gettingStarted(ready());
        expect(g.steps.map((s) => s.id)).toEqual(["mqtt", "zigbee2mqtt", "control4-z2m", "blueprints", "devices", "first"]);
        for (const s of g.steps) {
            expect(s.title, s.id).not.toBe("");
            expect(s.about, s.id).toMatch(/\.$/);
            expect(s.summary, s.id).not.toBe("");
        }
    });

    it("are all done in a house with everything in place: nothing is left, and nothing is offered", () => {
        const g = gettingStarted(ready());
        expect(states(g)).toEqual(ALL_DONE);
        expect(g).toMatchObject({left: 0, next: null, missing: []});
        expect(g.steps.flatMap((s) => s.items)).toEqual([]);
        expect(step(g, "control4-z2m").summary).toBe("0.5.0, on zigbee2mqtt");
        expect(step(g, "blueprints").summary).toBe("c4_device, c4_remote and c4_kp_led_notify are Studio's copies");
        expect(step(g, "devices").summary).toBe("3 found, each with its Control4 events entity");
        expect(step(g, "first").summary).toBe("all 3 are set up");
    });

    it("say what is wrong in a sentence, and every one that is to do has something that fixes it or says what to do", () => {
        for (const facts of [fresh(), {...fresh(), mqtt: {ok: false as const}}, {...ready(), instances: []}]) {
            for (const s of gettingStarted(facts).steps) {
                if (s.state === "waiting") expect(s.items, s.id).toEqual([]);
                if (s.state === "todo") expect(s.items.filter((x) => !x.optional).length, s.id).toBeGreaterThan(0);
                for (const x of s.items) expect(x.text, x.key).toMatch(/^\S.*\.$/);
            }
        }
    });
});

describe("a house with nothing of Studio's", () => {
    it("has control4-z2m to install first, then the blueprint; its devices wait for control4-z2m", () => {
        const g = gettingStarted(fresh());
        expect(states(g)).toEqual({mqtt: "done", zigbee2mqtt: "done", "control4-z2m": "todo", blueprints: "todo", devices: "waiting", first: "waiting"});
        expect(g).toMatchObject({left: 4, next: "control4-z2m", missing: ["control4-z2m:zigbee2mqtt", "blueprint:c4_device"]});
        expect(step(g, "control4-z2m")).toMatchObject({
            summary: "not installed yet",
            items: [
                {
                    text: "zigbee2mqtt has no control4-z2m yet.",
                    optional: false,
                    fix: {kind: "control4-z2m", label: "Install control4-z2m v0.5.0", tag: "v0.5.0", base: "zigbee2mqtt", install: true},
                },
            ],
        });
    });

    it("follows the steps to a first device set up", () => {
        const f = fresh();
        // control4-z2m installed: the devices can show
        f.instances = [instance("zigbee2mqtt", "0.5.0")];
        let g = gettingStarted(f);
        expect(g.next).toBe("blueprints");
        expect(states(g)).toMatchObject({"control4-z2m": "done", devices: "todo", first: "waiting"});
        // the blueprint installed: the remote's and the LED alerts' stay on offer, and hold nothing up
        f.blueprints.c4_device = SAME;
        g = gettingStarted(f);
        expect(g.next).toBe("devices");
        expect(step(g, "blueprints")).toMatchObject({state: "done", summary: "c4_device is Studio's copy"});
        expect(step(g, "blueprints").items.map((x) => [x.key, x.optional])).toEqual([
            ["blueprint:c4_remote", true],
            ["blueprint:c4_kp_led_notify", true],
        ]);
        expect(step(g, "devices").items[0]).toMatchObject({
            key: "devices",
            text: "No Control4 device has reached Home Assistant yet. Pair your devices in Zigbee2MQTT, on an instance with control4-z2m (zigbee2mqtt), with Zigbee2MQTT's Home Assistant integration turned on. Each one shows here as soon as Home Assistant has it.",
            fix: {kind: "guide", href: GUIDE},
        });
        // two devices paired
        f.devices = [device(1, {setUp: false}), device(2, {setUp: false})];
        g = gettingStarted(f);
        expect(g).toMatchObject({left: 1, next: "first", missing: ["first"]});
        expect(step(g, "first").items[0].text).toBe(
            "None of your 2 devices is set up yet. Pick one in the list below, click a button on its drawing, choose what it does, and save.",
        );
        // the first one saved: nothing is left, though the other isn't set up
        f.devices[0].setUp = true;
        g = gettingStarted(f);
        expect(states(g)).toEqual(ALL_DONE);
        expect(g).toMatchObject({left: 0, next: null, missing: []});
    });
});

describe("no MQTT", () => {
    it("is the first step, with what Studio was told, and the Zigbee2MQTT steps wait for it", () => {
        const g = gettingStarted({...ready(), mqtt: {ok: false, why: "Unknown command."}, instances: []});
        expect(states(g)).toMatchObject({mqtt: "todo", zigbee2mqtt: "waiting", "control4-z2m": "waiting"});
        expect(g).toMatchObject({left: 3, next: "mqtt", missing: ["mqtt"]});
        expect(step(g, "mqtt").items).toEqual([
            {
                key: "mqtt",
                text: "Studio can't use MQTT through Home Assistant (Unknown command). Add Home Assistant's MQTT integration, on the broker Zigbee2MQTT uses.",
                optional: false,
                fix: {kind: "guide", label: "How, in the guide", href: GUIDE},
            },
        ]);
    });

    it("says so without a reason when the server has none", () => {
        const g = gettingStarted({...fresh(), mqtt: {ok: false}, instances: []});
        expect(step(g, "mqtt").items[0].text).toBe(
            "Studio can't use MQTT through Home Assistant. Add Home Assistant's MQTT integration, on the broker Zigbee2MQTT uses.",
        );
        // nothing can be found without it: only the blueprint is there to do meanwhile
        expect(states(g)).toEqual({mqtt: "todo", zigbee2mqtt: "waiting", "control4-z2m": "waiting", blueprints: "todo", devices: "waiting", first: "waiting"});
    });
});

describe("no Zigbee2MQTT instance", () => {
    it("is the only step to do when the rest is in place, and control4-z2m waits for one", () => {
        const g = gettingStarted({...ready(), instances: []});
        expect(states(g)).toEqual({...ALL_DONE, zigbee2mqtt: "todo", "control4-z2m": "waiting"});
        expect(g).toMatchObject({left: 2, next: "zigbee2mqtt", missing: ["zigbee2mqtt"]});
        expect(step(g, "zigbee2mqtt").items[0]).toMatchObject({optional: false, fix: {kind: "guide"}});
    });

    it("names the instances found", () => {
        expect(step(gettingStarted(ready()), "zigbee2mqtt").summary).toBe("found: zigbee2mqtt");
        const g = gettingStarted({...ready(), instances: ["a", "b", "c", "d"].map((b) => instance(b, "0.5.0"))});
        expect(step(g, "zigbee2mqtt").summary).toBe("4 instances found: a, b, c and 1 more");
    });
});

describe("control4-z2m", () => {
    const only = (facts: StartFacts) => {
        const g = gettingStarted(facts);
        expect(states(g)).toEqual({...ALL_DONE, "control4-z2m": "todo"});
        expect(g.next).toBe("control4-z2m");
        return step(g, "control4-z2m");
    };

    it("is to install on an instance that holds Control4 devices and reports none", () => {
        const s = only({...ready(), instances: [instance("zigbee2mqtt")]});
        expect(s.items).toEqual([
            {
                key: "control4-z2m:zigbee2mqtt",
                optional: false,
                text: "zigbee2mqtt has no control4-z2m yet. 3 Control4 devices on it need it.",
                fix: {kind: "control4-z2m", label: "Install control4-z2m v0.5.0", tag: "v0.5.0", base: "zigbee2mqtt", install: true},
            },
        ]);
    });

    it("can't be installed by Studio where external JS is off: the guide says how to turn it on", () => {
        const s = only({...ready(), instances: [instance("zigbee2mqtt", undefined, {externalJs: false})]});
        expect(s.items[0]).toMatchObject({optional: false, fix: {kind: "guide", href: GUIDE}});
        expect(s.items[0].text).toBe(
            "zigbee2mqtt has no control4-z2m, and its external JS is off, so Studio can't install it. 3 Control4 devices on it need it. Turn on advanced.enable_external_js in its Zigbee2MQTT settings; Studio can install it then.",
        );
    });

    it("is to update where the house has a remote and the release is too old for its menus", () => {
        const s = only({...ready(), instances: [instance("zigbee2mqtt", "0.4.1")]});
        expect(s.summary).toBe("zigbee2mqtt needs attention");
        expect(s.items).toEqual([
            {
                key: "control4-z2m:zigbee2mqtt",
                optional: false,
                text: "zigbee2mqtt runs control4-z2m 0.4.1. The menus on a remote's screen need 0.5.0 or later.",
                fix: {kind: "control4-z2m", label: "Update to v0.5.0", tag: "v0.5.0", base: "zigbee2mqtt", install: false},
            },
        ]);
    });

    it("leaves an older release alone where no remote needs a newer one, and one built from source", () => {
        const noRemote = {...ready(), devices: [device(1), device(2)]};
        expect(states(gettingStarted({...noRemote, instances: [instance("zigbee2mqtt", "0.4.1")]}))).toEqual(ALL_DONE);
        expect(states(gettingStarted({...ready(), instances: [instance("zigbee2mqtt", "dev")]}))).toEqual(ALL_DONE);
        // the remote is on another instance, which is new enough
        const two = {...ready(), instances: [instance("up", "0.4.1"), instance("down", "0.5.0")]};
        two.devices = [device(1, {base: "up"}), device(3, {name: "Remote", remote: true, base: "down"})];
        const g = gettingStarted(two);
        expect(states(g)).toEqual(ALL_DONE);
        expect(step(g, "control4-z2m").summary).toBe("on all 2 instances");
    });

    it("counts a remote whose instance Studio doesn't know against every instance", () => {
        const two = {...ready(), instances: [instance("up", "0.4.1"), instance("down", "0.5.0")]};
        two.devices = [device(1, {base: "up"}), device(3, {name: "Remote", remote: true, base: null})];
        expect(only(two).items.map((x) => x.key)).toEqual(["control4-z2m:up"]);
    });

    it("is to put on again where it reports a problem", () => {
        const s = only({...ready(), instances: [instance("zigbee2mqtt", "0.5.0", {problems: ["converter_missing"]})]});
        expect(s.items[0]).toMatchObject({
            text: "control4-z2m on zigbee2mqtt reports a problem: converter_missing. Put a release on it again.",
            fix: {kind: "control4-z2m", install: false, tag: "v0.5.0"},
        });
    });

    it("points at the Zigbee2MQTT tab when the releases can't be listed, or the newest is too old too", () => {
        const {latest: _, ...unlisted} = {...ready(), instances: [instance("zigbee2mqtt")]};
        expect(only(unlisted).items[0].fix).toEqual({kind: "tab", label: "Open the Zigbee2MQTT tab"});
        const old = {...ready(), instances: [instance("zigbee2mqtt", "0.4.0")], latest: {tag: "v0.4.1", version: "0.4.1"}};
        expect(only(old).items[0].fix).toEqual({kind: "tab", label: "Open the Zigbee2MQTT tab"});
    });

    it("is offered, not asked for, on an instance with no Control4 device Studio knows of, once another has it", () => {
        const facts = {...ready(), instances: [instance("zigbee2mqtt", "0.5.0"), instance("second"), instance("third", undefined, {externalJs: false})]};
        const g = gettingStarted(facts);
        expect(states(g)).toEqual(ALL_DONE);
        expect(g).toMatchObject({left: 0, missing: []});
        const s = step(g, "control4-z2m");
        expect(s.summary).toBe("on 1 of 3 instances");
        expect(s.items).toMatchObject([
            {
                key: "control4-z2m:second",
                optional: true,
                text: "second has no control4-z2m yet. It needs it only if it has Control4 devices: they show here once it does.",
                fix: {kind: "control4-z2m", base: "second", install: true},
            },
            {key: "control4-z2m:third", optional: true, fix: {kind: "guide"}},
        ]);
        // one that holds a Control4 device is asked for, and listed first
        facts.devices[0].base = "third";
        const todo = step(gettingStarted(facts), "control4-z2m");
        expect(todo.state).toBe("todo");
        expect(todo.items.map((x) => [x.key, x.optional])).toEqual([
            ["control4-z2m:third", false],
            ["control4-z2m:second", true],
        ]);
    });

    it("is asked for on every instance while none has it", () => {
        const g = gettingStarted({...fresh(), instances: [instance("a"), instance("b", undefined, {externalJs: false})]});
        expect(step(g, "control4-z2m").items.map((x) => [x.key, x.optional, x.fix?.kind])).toEqual([
            ["control4-z2m:a", false, "control4-z2m"],
            ["control4-z2m:b", false, "guide"],
        ]);
        expect(g.missing).toEqual(["control4-z2m:a", "control4-z2m:b", "blueprint:c4_device"]);
    });
});

describe("the blueprints", () => {
    const only = (blueprints: Partial<StartFacts["blueprints"]>, more: Partial<StartFacts> = {}) => {
        const g = gettingStarted({...ready(), ...more, blueprints: {...ready().blueprints, ...blueprints}});
        expect(states(g)).toEqual({...ALL_DONE, blueprints: "todo"});
        return step(g, "blueprints");
    };

    it("are each to install when Home Assistant has none and the house needs it", () => {
        const s = only({c4_device: MISSING, c4_remote: MISSING, c4_kp_led_notify: MISSING});
        expect(s.summary).toBe("c4_device, c4_remote and c4_kp_led_notify aren't installed");
        expect(s.items).toEqual(
            (["c4_device", "c4_remote", "c4_kp_led_notify"] as const).map((name) => ({
                key: `blueprint:${name}`,
                optional: false,
                text: `Home Assistant doesn't have the ${name} blueprint yet. Every ${name === "c4_device" ? "wall device's automation" : name === "c4_remote" ? "remote's automation" : "LED alert"} is made from it.`,
                fix: {kind: "blueprint", label: `Install ${name}`, blueprint: name, replaces: false},
            })),
        );
    });

    it("say how another copy differs, with Studio's to install in its place", () => {
        const s = only({c4_device: {state: "differs", differs: "lacks 1 input Studio's has and has 1 other default"}});
        expect(s.summary).toBe("c4_device differs from Studio's");
        expect(s.items).toEqual([
            {
                key: "blueprint:c4_device",
                optional: false,
                text: "Home Assistant's c4_device blueprint is not the copy Studio was built with: it lacks 1 input Studio's has and has 1 other default. Studio edits the inputs its own copy has; the automations run on Home Assistant's.",
                fix: {kind: "blueprint", label: "Install Studio's copy", blueprint: "c4_device", replaces: true},
            },
        ]);
    });

    it("leave c4_remote optional until the house has a remote, and c4_kp_led_notify until it has an LED alert", () => {
        const g = gettingStarted({
            ...ready(),
            devices: [device(1)],
            alerts: 0,
            blueprints: {c4_device: SAME, c4_remote: MISSING, c4_kp_led_notify: {state: "differs"}},
        });
        expect(states(g)).toEqual(ALL_DONE);
        expect(step(g, "blueprints").items).toMatchObject([
            {
                key: "blueprint:c4_remote",
                optional: true,
                text: "Home Assistant doesn't have the c4_remote blueprint yet. Only an SR250 or SR260 remote needs it: optional until you have one.",
                fix: {kind: "blueprint", blueprint: "c4_remote", replaces: false},
            },
            {
                key: "blueprint:c4_kp_led_notify",
                optional: true,
                text: "Home Assistant's c4_kp_led_notify blueprint is not the copy Studio was built with. Studio edits the inputs its own copy has; the automations run on Home Assistant's. Nothing uses it yet.",
            },
        ]);
        // with a remote, and an LED alert, each is to do
        expect(only({c4_remote: MISSING}).items[0]).toMatchObject({key: "blueprint:c4_remote", optional: false});
        expect(only({c4_kp_led_notify: {state: "differs"}}).summary).toBe("c4_kp_led_notify differs from Studio's");
    });

    it("leave c4_device optional in a house of remotes only", () => {
        const g = gettingStarted({...ready(), devices: [device(3, {remote: true})], blueprints: {c4_device: MISSING, c4_remote: SAME, c4_kp_led_notify: SAME}});
        expect(step(g, "blueprints")).toMatchObject({state: "done", items: [{key: "blueprint:c4_device", optional: true}]});
    });

    it("don't hold the house up over a copy Studio can't read: it says so, and offers its own", () => {
        const g = gettingStarted({...ready(), blueprints: {...ready().blueprints, c4_device: {state: "unread"}}});
        expect(states(g)).toEqual(ALL_DONE);
        expect(step(g, "blueprints")).toMatchObject({
            summary: "c4_remote and c4_kp_led_notify are Studio's copies",
            items: [
                {
                    key: "blueprint:c4_device",
                    optional: true,
                    text: "Home Assistant has a c4_device blueprint that Studio can't read, so it can't check that it is its own copy.",
                    fix: {kind: "blueprint", replaces: true},
                },
            ],
        });
    });

    it("are read from the blueprint check: missing when Home Assistant knows of none, else one Studio can't read", () => {
        const status = (installed: string | undefined): BlueprintStatus =>
            compareBlueprints("control4/c4_remote.yaml", installed, bundled("c4_remote"), "0.8.0");
        expect(startBlueprint(status(undefined), false)).toEqual({state: "missing"});
        expect(startBlueprint(status(undefined), true)).toEqual({state: "unread"});
        expect(startBlueprint(status(bundled("c4_remote")), true)).toEqual({state: "same"});
        // the same inputs, other rules: nothing to count
        expect(startBlueprint(status(bundled("c4_remote").replace("mode: ", "max: 3\nmode: ")), true).state).toBe("differs");
        const differs = {...status(undefined), readable: true, onlyBundled: ["a"], onlyInstalled: ["b", "c"], changedDefaults: ["d"]};
        expect(startBlueprint(differs, true)).toEqual({
            state: "differs",
            differs: "lacks 1 input Studio's has, has 2 inputs Studio's doesn't and has 1 other default",
        });
        expect(startBlueprint({...differs, onlyInstalled: [], changedDefaults: []}, true)).toEqual({state: "differs", differs: "lacks 1 input Studio's has"});
    });
});

describe("the devices", () => {
    it("wait for control4-z2m while no instance has it: a Control4 device can't show yet", () => {
        expect(step(gettingStarted(fresh()), "devices")).toMatchObject({state: "waiting", summary: "they show once control4-z2m is on their Zigbee2MQTT"});
    });

    it("are to pair when none has reached Home Assistant, and a first one waits for that", () => {
        const g = gettingStarted({...ready(), devices: [], alerts: 0});
        expect(states(g)).toEqual({...ALL_DONE, devices: "todo", first: "waiting"});
        expect(g).toMatchObject({left: 2, next: "devices", missing: ["devices"]});
        expect(step(g, "devices").summary).toBe("none found yet");
    });

    it("say which have no Control4 events entity, and show them in the list", () => {
        const facts = ready();
        facts.devices[1].events = false;
        let g = gettingStarted(facts);
        expect(states(g)).toEqual({...ALL_DONE, devices: "todo"});
        expect(step(g, "devices")).toMatchObject({
            summary: "1 device without its Control4 events entity",
            items: [
                {
                    key: "events",
                    optional: false,
                    text: "Dimmer 2 has no Control4 events entity, so its buttons can't run an automation. Update control4-z2m on its Zigbee2MQTT instance, and check that Zigbee2MQTT's Home Assistant integration is on.",
                    fix: {kind: "show", label: "Show what needs attention", filter: "problems"},
                },
            ],
        });
        facts.devices = [1, 2, 3, 4, 5].map((n) => device(n, {events: false}));
        g = gettingStarted(facts);
        expect(step(g, "devices").items[0].text).toBe(
            "5 devices have no Control4 events entity, so their buttons can't run an automation: Dimmer 1, Dimmer 2, Dimmer 3 and 2 more. Update control4-z2m on their Zigbee2MQTT instance, and check that Zigbee2MQTT's Home Assistant integration is on.",
        );
    });
});

describe("a first device set up", () => {
    it("is to do while none is", () => {
        const facts = ready();
        for (const d of facts.devices) d.setUp = false;
        const g = gettingStarted(facts);
        expect(states(g)).toEqual({...ALL_DONE, first: "todo"});
        expect(g).toMatchObject({left: 1, next: "first", missing: ["first"]});
        expect(step(g, "first").items[0].fix).toBeUndefined();
        const one = gettingStarted({...facts, devices: [device(1, {setUp: false})]});
        expect(step(one, "first").items[0].text).toBe(
            "Your device isn't set up yet. Pick it in the list below, click a button on its drawing, choose what it does, and save.",
        );
    });

    it("is done with one: a house fully set up but for 3 devices has nothing left, and says where they wait", () => {
        const facts = ready();
        facts.devices = [1, 2, 3, 4, 5].map((n) => device(n, {setUp: n > 3}));
        const g = gettingStarted(facts);
        expect(states(g)).toEqual(ALL_DONE);
        expect(g).toMatchObject({left: 0, next: null, missing: []});
        expect(step(g, "first")).toMatchObject({
            summary: "2 of 5 are set up",
            items: [
                {
                    key: "unset",
                    optional: true,
                    text: "3 devices aren't set up yet. They wait under Not set up until you get to them.",
                    fix: {kind: "show", label: "Show them", filter: "unset"},
                },
            ],
        });
        facts.devices[1].setUp = true;
        facts.devices[2].setUp = true;
        expect(step(gettingStarted(facts), "first").items[0]).toMatchObject({
            text: "1 device isn't set up yet. It waits under Not set up until you get to it.",
            fix: {label: "Show it"},
        });
    });
});

describe("a panel folded by hand", () => {
    it("stays folded while nothing else is missing, and as things are fixed", () => {
        const folded = ["control4-z2m:zigbee2mqtt", "blueprint:c4_device"];
        expect(staysFolded(folded, folded)).toBe(true);
        expect(staysFolded(["blueprint:c4_device"], folded)).toBe(true);
    });

    it("opens again when something else goes missing", () => {
        expect(staysFolded(["blueprint:c4_device", "events"], ["blueprint:c4_device"])).toBe(false);
    });

    it("isn't folded until it is, and remembers nothing once all is in place", () => {
        expect(staysFolded(["mqtt"], null)).toBe(false);
        expect(staysFolded([], ["mqtt"])).toBe(false);
    });
});

describe("the demo house", () => {
    /** The demo's store and Zigbee2MQTT side, wired as the server wires them, and its steps now. */
    function house() {
        const store = demoStore(() => demoSnapshot(fixtures), bundled("c4_device"), bundled("c4_remote"), bundled("c4_kp_led_notify"));
        const d = demoZ2m();
        // the demo's broker answers after 0.7 s: the run waits for its answers as the server does, and a little less for quiet
        const z2m = updater(d.mqtt, d.releases, undefined, {quietMs: 800, maxMs: 3_000});
        const steps = async () => {
            const snap = await store.snapshot();
            const checks = await Promise.all(
                (["c4_device", "c4_remote", "c4_kp_led_notify"] as const).map(async (name) => {
                    const at = (await store.blueprintPath(snap, name)) as string;
                    return [name, startBlueprint(compareBlueprints(at, await store.installedBlueprint(at), bundled(name), "0.8.0"), true)] as const;
                }),
            );
            return gettingStarted(startFacts(snap, await z2m.overview(), Object.fromEntries(checks) as StartFacts["blueprints"]));
        };
        /** Waits for the instances to be heard of (the demo's broker answers after a moment). */
        const heard = async () => {
            for (let i = 0; i < 100 && (await z2m.overview()).instances.length < 3; i++) await new Promise((r) => setTimeout(r, 50));
        };
        const finished = async (): Promise<JobView> => {
            for (let i = 0; i < 400; i++) {
                const job = (await z2m.overview()).job;
                if (job?.finishedAt) return job;
                await new Promise((r) => setTimeout(r, 50));
            }
            throw new Error("the run didn't finish");
        };
        return {store, z2m, steps, heard, finished};
    }

    it("has every device on its first Zigbee2MQTT instance, one without its events entity, and some not set up", async () => {
        const devices = startDevices(await house().store.snapshot());
        expect(devices).toHaveLength(49);
        expect(new Set(devices.map((d) => d.base))).toEqual(new Set(["zigbee2mqtt"]));
        expect(devices.filter((d) => !d.events).map((d) => d.name)).toEqual(["Old extension dimmer"]);
        expect(devices.filter((d) => d.remote)).toHaveLength(3);
        expect(devices.filter((d) => !d.setUp)).toHaveLength(11);
    });

    it("shows a mix: MQTT and Zigbee2MQTT in place, an update, a blueprint and an events entity to do, devices set up", async () => {
        const h = house();
        await h.heard();
        const g = await h.steps();
        expect(states(g)).toEqual({mqtt: "done", zigbee2mqtt: "done", "control4-z2m": "todo", blueprints: "todo", devices: "todo", first: "done"});
        expect(g).toMatchObject({left: 3, next: "control4-z2m", missing: ["control4-z2m:zigbee2mqtt", "blueprint:c4_device", "events"]});
        expect(step(g, "zigbee2mqtt").summary).toBe("3 instances found: zigbee2mqtt, zigbee2mqtt_2 and zigbee2mqtt_3");
        expect(step(g, "control4-z2m").items.map((x) => [x.key, x.optional, x.fix])).toEqual([
            ["control4-z2m:zigbee2mqtt", false, {kind: "control4-z2m", label: "Update to v0.5.0", tag: "v0.5.0", base: "zigbee2mqtt", install: false}],
            [
                "control4-z2m:zigbee2mqtt_2",
                true,
                {kind: "control4-z2m", label: "Install control4-z2m v0.5.0", tag: "v0.5.0", base: "zigbee2mqtt_2", install: true},
            ],
            ["control4-z2m:zigbee2mqtt_3", true, {kind: "guide", label: "How, in the guide", href: GUIDE}],
        ]);
        expect(step(g, "blueprints").items).toEqual([
            {
                key: "blueprint:c4_device",
                optional: false,
                text: "Home Assistant's c4_device blueprint is not the copy Studio was built with: it lacks 1 input Studio's has and has 1 other default. Studio edits the inputs its own copy has; the automations run on Home Assistant's.",
                fix: {kind: "blueprint", label: "Install Studio's copy", blueprint: "c4_device", replaces: true},
            },
        ]);
        expect(step(g, "devices").items[0].text).toMatch(/^Old extension dimmer has no Control4 events entity/);
        expect(step(g, "first")).toMatchObject({summary: "38 of 49 are set up", items: [{key: "unset", optional: true}]});
    });

    it("ticks the blueprints once Studio's c4_device is installed", async () => {
        const h = house();
        await h.heard();
        await h.store.installBlueprint?.("control4/c4_device.yaml", bundled("c4_device"));
        const g = await h.steps();
        expect(step(g, "blueprints")).toMatchObject({state: "done", items: []});
        expect(g.missing).toEqual(["control4-z2m:zigbee2mqtt", "events"]);
    });

    it("ticks control4-z2m once the first instance is updated, and the device on it gets its events entity", async () => {
        const h = house();
        await h.heard();
        let told = 0;
        h.store.subscribe?.((e) => {
            if (e.kind === "inventory") told++;
        });
        h.z2m.run("v0.5.0", ["zigbee2mqtt"]);
        const job = await h.finished();
        expect(job.steps.map((s) => [s.base, s.state])).toEqual([["zigbee2mqtt", "done"]]);
        // what the server does when a run's step is done (main.ts)
        h.store.control4Updated("zigbee2mqtt");
        h.store.control4Updated("zigbee2mqtt");
        expect(told).toBe(1);
        const g = await h.steps();
        expect(states(g)).toEqual({...ALL_DONE, blueprints: "todo"});
        expect(step(g, "control4-z2m").summary).toBe("on 1 of 3 instances");
        expect(step(g, "devices").summary).toBe("49 found, each with its Control4 events entity");
        // and with the blueprint, nothing is left: the panel folds away
        await h.store.installBlueprint?.("control4/c4_device.yaml", bundled("c4_device"));
        expect(await h.steps()).toMatchObject({left: 0, next: null, missing: []});
    }, 20_000);

    it("says why when Studio can't listen to MQTT", async () => {
        const d = demoZ2m();
        const deaf = updater({...d.mqtt, subscribe: () => Promise.reject(new Error("Unknown command."))}, d.releases);
        const o = await deaf.overview();
        expect(o).toMatchObject({mqttError: "Unknown command.", instances: []});
        const snap = demoSnapshot(fixtures);
        const g = gettingStarted(startFacts(snap, o, {c4_device: SAME, c4_remote: SAME, c4_kp_led_notify: SAME}));
        expect(states(g)).toMatchObject({mqtt: "todo", zigbee2mqtt: "waiting", "control4-z2m": "waiting", blueprints: "done", first: "done"});
        // a server with no MQTT at all
        expect(startFacts(snap, undefined, {c4_device: SAME, c4_remote: SAME, c4_kp_led_notify: SAME}).mqtt).toEqual({ok: false});
    });
});
