// c4_device's rules, rendered from the committed blueprint as Home Assistant
// renders them (test/c4-device.ts), and the engine that stands in for HA's.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";
import {readRun} from "../src/model/c4-device-run";
import {KEEPS_OWN_LOAD, SETS_OWN_ON_LEVEL} from "../src/model/profiles";
import {sequences} from "../tools/c4-scenarios.mjs";
import {
    anyAction,
    BACKLIGHT,
    type ButtonNumber,
    boot,
    C4TemplateError,
    c4Device,
    change,
    clock,
    DEFAULT_ON,
    type DeviceSetup,
    deviceCount,
    event,
    fastCount,
    type Happening,
    hold,
    knownTap,
    ledRefresh,
    type OtherDevice,
    ownLoadOf,
    PADDLE_SWITCH,
    press,
    release,
    reload,
    renderTemplate,
    type StateSpec,
    sceneApply,
    z2mBulb,
    z2mGroup,
} from "./c4-device";
import {c4DeviceBlueprint} from "./c4-device/blueprint";
import {FAN_BUTTONS, GESTURES, OUTLET_BUTTONS, PADDLE_BUTTONS} from "./contract";

const FIXTURES = path.resolve(__dirname, "fixtures");

describe("a button's single tap, by Tap response", () => {
    const multi = {targets: ["light.kitchen"], double: anyAction};
    const plain = {targets: ["light.kitchen"]};

    it("Auto: a button with a double-tap action commits its first known tap toward ON early", () => {
        const kp = c4Device({buttons: {2: multi}, states: {"light.kitchen": "off"}});
        expect(kp.on(knownTap(2)).does).toBe("early commit");
    });

    it("Auto: a fast count whose taps were not known runs the tap, as Fast does", () => {
        expect(c4Device({buttons: {2: multi}}).on(fastCount(2, "single", {known: false})).does).toBe("tap");
    });

    it("Auto: a fast count whose taps were known leaves the tap to the early commit, so it never runs twice", () => {
        expect(c4Device({buttons: {2: multi}}).on(fastCount(2)).does).toBe("nothing");
    });

    it("Auto: only the first known tap of a sequence commits early", () => {
        expect(c4Device({buttons: {2: multi}}).on(knownTap(2, 2)).does).toBe("nothing");
    });

    it("Auto: a button with neither targets nor a Tap action has no early commit", () => {
        expect(c4Device({buttons: {2: {double: anyAction}}}).on(knownTap(2)).does).toBe("nothing");
    });

    it("Auto: a button with a Tap action and no targets commits early", () => {
        expect(c4Device({buttons: {2: {action: anyAction, double: anyAction}}}).on(knownTap(2)).does).toBe("early commit");
    });

    it.each([
        ["triple", "triple"],
        ["quadruple", "quad"],
    ])("Auto: a %s-tap action alone makes a button commit early", (_count, input) => {
        expect(c4Device({buttons: {1: {targets: ["light.hall"], [input]: anyAction}}}).on(knownTap(1)).does).toBe("early commit");
    });

    it.each([
        ["Instant", {tap_response: "instant"}, multi],
        ["Auto with no multi-tap actions", {}, plain],
    ])("%s: a fast count whose taps were not known runs the tap, a keypad never seen releasing included", (_name, inputs, button) => {
        expect(c4Device({buttons: {1: button}, inputs}).on(fastCount(1, "single", {known: false})).does).toBe("tap");
    });

    it("Auto: a button with no multi-tap action taps on each known tap, and not again on its fast count", () => {
        const kp = c4Device({buttons: {1: plain}});
        expect([kp.on(knownTap(1)).does, kp.on(knownTap(1, 2)).does, kp.on(fastCount(1)).does]).toEqual(["tap", "tap", "nothing"]);
    });

    it("Instant: each known tap is a tap, multi-tap actions or not", () => {
        const kp = c4Device({buttons: {2: multi}, inputs: {tap_response: "instant"}});
        expect([kp.on(knownTap(2)).does, kp.on(knownTap(2, 2)).does, kp.on(fastCount(2)).does]).toEqual(["tap", "tap", "nothing"]);
    });

    it("Fast: the fast count is the tap, never a known tap", () => {
        const kp = c4Device({buttons: {1: plain}, inputs: {tap_response: "fast"}});
        expect([kp.on(knownTap(1)).does, kp.on(fastCount(1)).does, kp.on(deviceCount(1)).does]).toEqual(["nothing", "tap", "nothing"]);
    });

    it("Wait: the device's own count is the tap", () => {
        const kp = c4Device({buttons: {1: plain}, inputs: {tap_response: "wait"}});
        expect([kp.on(knownTap(1)).does, kp.on(fastCount(1)).does, kp.on(deviceCount(1)).does]).toEqual(["nothing", "nothing", "tap"]);
    });

    it("a press or a release on its own is no tap", () => {
        const kp = c4Device({buttons: {1: {...plain, hold: false}}});
        expect([kp.on(press(1)).does, kp.on(release(1)).does]).toEqual(["nothing", "nothing"]);
    });

    it("a release starts no run at all: c4_device never hears it", () => {
        expect(c4Device({buttons: {1: plain}}).runs(release(1))).toEqual([]);
    });

    it("names the button and the targets of the run that taps", () => {
        const r = c4Device({buttons: {3: {targets: ["light.den", "switch.fan"]}}}).on(knownTap(3));
        expect([r.button, r.targets]).toEqual([3, ["light.den", "switch.fan"]]);
    });
});

describe("multi-tap actions", () => {
    it("run on the fast count, except under Wait, where the device's count runs them", () => {
        const auto = c4Device({buttons: {2: {double: anyAction}}});
        const wait = c4Device({buttons: {2: {double: anyAction}}, inputs: {tap_response: "wait"}});
        expect([auto.on(fastCount(2, "double")).does, auto.on(deviceCount(2, "double")).does]).toEqual(["double", "nothing"]);
        expect([wait.on(fastCount(2, "double")).does, wait.on(deviceCount(2, "double")).does]).toEqual(["nothing", "double"]);
    });

    it("a triple tap runs the triple-tap action", () => {
        expect(c4Device({buttons: {1: {triple: anyAction}}}).on(fastCount(1, "triple")).does).toBe("triple");
    });

    it("a quadruple tap runs the quadruple-tap action, on the fast count or under Wait the device's", () => {
        expect(c4Device({buttons: {1: {quad: anyAction}}}).on(fastCount(1, "quadruple")).does).toBe("quadruple");
        expect(c4Device({buttons: {1: {quad: anyAction}}, inputs: {tap_response: "wait"}}).on(deviceCount(1, "quadruple")).does).toBe("quadruple");
    });
});

describe("hold to dim", () => {
    const lights = {targets: ["light.hall", "switch.fan"]};

    it("a keypad's paddle-down owns the hold that may follow, on a button whose targets have a light", () => {
        expect(c4Device({buttons: {1: lights}}).on(press(1)).does).toBe("hold");
    });

    it("a keypad's hold event starts nothing more: its paddle-down run already owns the hold", () => {
        expect(c4Device({buttons: {1: lights}}).on(hold(1)).does).toBe("nothing");
    });

    it("not with Hold to dim off, nor without a light among the targets", () => {
        expect(c4Device({buttons: {1: {...lights, hold: false}}}).on(press(1)).does).toBe("nothing");
        expect(c4Device({buttons: {1: {targets: ["switch.fan"]}}}).on(press(1)).does).toBe("nothing");
    });

    it.each(["C4-DIM1-Z", "C4-FS1-Z"])("a %s, which sends no paddle-down before a hold, starts on its hold event", (model) => {
        const dev = c4Device({model, buttons: {1: lights}});
        expect([dev.on(press(1)).does, dev.on(hold(1)).does]).toEqual(["nothing", "hold"]);
    });

    it("never on a DIM1-Z while its paddle drives its own load", () => {
        expect(c4Device({model: "C4-DIM1-Z", buttons: {1: lights}, paddleLocal: true}).on(hold(1)).does).toBe("nothing");
        expect(c4Device({model: "C4-DIM1-Z", buttons: {1: lights}, paddleLocal: false}).on(hold(1)).does).toBe("hold");
    });

    describe.each(["C4-APD120", "C4-FPD120", "C4-SW120277"])("on a %s, by its halves' button behaviour", (model) => {
        const both = {1: lights, 2: lights};

        it("never on a half that drives the load: any behaviour but event_only", () => {
            for (const top of ["load_on", "load_off", "toggle", "momentary"])
                expect(c4Device({model, buttons: both, buttonBehaviour: {top}}).on(press(1)).does, top).toBe("nothing");
        });

        it("never on a half with no behaviour select yet: it drives the load, as from the factory", () => {
            expect(c4Device({model, buttons: both}).on(press(1)).does).toBe("nothing");
            expect(c4Device({model, buttons: both, buttonBehaviour: {top: "unavailable"}}).on(press(1)).does).toBe("nothing");
        });

        it("on an event_only half, like a keypad button: paddle-down owns the hold", () => {
            const dev = c4Device({model, buttons: both, buttonBehaviour: {top: "event_only", bottom: "event_only"}});
            expect([dev.on(press(1)).does, dev.on(press(2)).does, dev.on(hold(1)).does]).toEqual(["hold", "hold", "nothing"]);
        });

        it("reads each half's own select: an event_only bottom half holds while the top drives the load", () => {
            const dev = c4Device({model, buttons: both, buttonBehaviour: {top: "load_on", bottom: "event_only"}});
            expect([dev.on(press(1)).does, dev.on(press(2)).does]).toEqual(["nothing", "hold"]);
        });

        it('never reads a "Paddle controls local load" switch', () => {
            expect(c4Device({model, buttons: both, paddleLocal: false}).on(press(1)).does).toBe("nothing");
            expect(c4Device({model, buttons: both, paddleLocal: true, buttonBehaviour: {top: "event_only"}}).on(press(1)).does).toBe("hold");
        });
    });
});

// #52: a hold on a button whose Targets are a fan steps the fan's speed.
describe("a hold on a fan", () => {
    const FAN = "fan.ceiling";
    /** A fan off, or on at a speed (%), with six speeds unless `step` says otherwise. */
    const fan = (speed: "off" | number, step: number | null = 100 / 6): StateSpec => ({
        state: speed === "off" ? "off" : "on",
        attributes: {percentage: speed === "off" ? 0 : speed, ...(step === null ? {} : {percentage_step: step})},
    });
    const dim = (speed: "off" | number, setup: DeviceSetup = {}) =>
        c4Device({model: "C4-DIM1-Z", paddleLocal: false, buttons: {1: {targets: [FAN]}, 2: {targets: [FAN]}}, states: {[FAN]: fan(speed)}, ...setup});
    const up = (fans: string[] = [FAN]) => ({action: "fan.increase_speed", fans});
    const down = (fans: string[] = [FAN]) => ({action: "fan.decrease_speed", fans});

    it("a DIM1-Z's top steps it up one speed every 0.8 s, from its lowest speed when it is off", () => {
        const r = dim("off").on(hold(1));
        expect([r.does, r.button]).toEqual(["fan hold", 1]);
        expect(r.fanHold).toEqual({holds: true, dir: 1, fans: [FAN], startsAt: {[FAN]: 17}, first: up(), steps: 6, tick: 0.8});
    });

    it("its bottom steps it down, but never below its lowest speed, and never turns it on", () => {
        expect(dim(67).on(hold(2)).fanHold).toMatchObject({holds: true, dir: -1, startsAt: {}, first: down()});
        expect(dim(17).on(hold(2)).fanHold).toMatchObject({holds: true, dir: -1, first: null});
        expect(dim("off").on(hold(2)).fanHold).toMatchObject({holds: false});
    });

    it("up at full has nothing to step", () => {
        expect(dim(100).on(hold(1)).fanHold).toMatchObject({holds: true, dir: 1, first: null});
    });

    it("a keypad button steps up from off or low, down from high", () => {
        const kp = (speed: "off" | number) => c4Device({buttons: {1: {targets: [FAN]}}, states: {[FAN]: fan(speed)}}).on(press(1)).fanHold?.dir;
        expect([kp("off"), kp(33), kp(50), kp(67), kp(100)]).toEqual([1, 1, 1, -1, -1]);
    });

    it("takes no more steps than the fan has speeds, at the Fan hold step", () => {
        const three = c4Device({buttons: {1: {targets: [FAN]}}, states: {[FAN]: fan("off", 100 / 3)}, inputs: {fan_hold_tick: 1.2}});
        expect(three.on(press(1)).fanHold).toMatchObject({startsAt: {[FAN]: 33}, steps: 3, tick: 1.2});
    });

    it("steps every fan among Targets together, each from its own lowest speed", () => {
        const two = c4Device({
            buttons: {1: {targets: [FAN, "fan.desk"]}},
            states: {[FAN]: fan("off"), "fan.desk": fan(50, 25)},
        }).on(press(1));
        expect(two.fanHold).toMatchObject({fans: [FAN, "fan.desk"], startsAt: {[FAN]: 17}, first: up([FAN, "fan.desk"]), steps: 6});
    });

    it("leaves a fan with no speeds alone", () => {
        expect(c4Device({buttons: {1: {targets: [FAN]}}, states: {[FAN]: fan("off", null)}}).on(press(1)).fanHold).toMatchObject({holds: false, fans: []});
    });

    it("never with Hold to dim off, nor on a half that drives its own load", () => {
        expect(dim("off", {buttons: {1: {targets: [FAN], hold: false}}}).on(hold(1)).does).toBe("nothing");
        expect(dim("off", {paddleLocal: true}).on(hold(1)).does).toBe("nothing");
    });

    // A wait hears no release that comes while the fan answers a call; Home Assistant's events entity has it.
    it("let go while the fan was turning on, takes no step; let go during a step, takes no other", () => {
        const released = {duringHold: {command: "remote_button_long_release"}};
        expect(dim("off", released).on(hold(1)).fanHold).toMatchObject({startsAt: {[FAN]: 17}, first: null});
        expect(dim(33, released).on(hold(1)).fanHold).toMatchObject({first: up(), overAtOnce: true});
        expect(dim(33).on(hold(1)).fanHold?.overAtOnce).toBeUndefined();
    });

    it("leaves a button with lights among its Targets to ramp the lights, as before", () => {
        const r = c4Device({buttons: {1: {targets: ["light.hall", FAN]}}, states: {[FAN]: fan(50)}}).on(press(1));
        expect([r.does, r.fanHold, r.ramp?.steps]).toEqual(["hold", undefined, {"light.hall": 0}]);
    });
});

// A wait hears no release that comes while the lights answer a step: the hold ran on to full, or to the minimum.
describe("a hold let go while the lights were answering", () => {
    const over = (model: string, duringHold?: DeviceSetup["duringHold"], happening = press(1)) =>
        c4Device({model, buttons: {1: {targets: ["light.hall"]}}, states: {"light.hall": 60}, ...(duringHold ? {duringHold} : {})}).on(happening).ramp
            ?.overAtOnce ?? false;

    it("stops at the step it was at", () => {
        expect(over("C4-KC120277", {command: "remote_button_long_release"})).toBe(true);
        expect(over("C4-DIM1-Z", {command: "remote_button_long_release"}, hold(1))).toBe(true);
        // pressed again already: let go in between
        expect(over("C4-KC120277", {command: "initial_switch_press"})).toBe(true);
    });

    it("goes on while the button is held, whatever another button does", () => {
        expect(over("C4-KC120277")).toBe(false);
        expect(over("C4-DIM1-Z", undefined, hold(1))).toBe(false);
        expect(over("C4-KC120277", {command: "remote_button_long_release", button: "button_5"})).toBe(false);
    });
});

describe("a Smooth hold", () => {
    const BULB = "0x00158d0001a2b3c4";
    const devices: Record<string, OtherDevice> = {
        desk: z2mBulb(BULB, "light.desk"),
        kitchen: z2mGroup("zigbee2mqtt", 3, "light.kitchen_group"),
        // Every kind of character code: two digits (z2m-U_/.B) and three (from 100).
        landing: z2mGroup("z2m-Up_2/a.B", 12, "light.landing_group"),
        closet: {identifiers: [["mqtt", "zigbee2mqtt_0x000fff0000001111"]], manufacturer: "Control4", entities: ["light.closet"]},
        relay: z2mBulb("0x00158d0009999999", "light.relay"),
        dual: z2mBulb("0x00158d0007777777", "light.dual_l1", "light.dual_l2"),
    };
    /** A dimmable light, off or on at a brightness (0-255). */
    const dimmable = (brightness?: number): StateSpec => ({
        state: brightness === undefined ? "off" : "on",
        attributes: {supported_color_modes: ["color_temp", "xy"], ...(brightness === undefined ? {} : {brightness})},
    });
    const world: Record<string, StateSpec> = {
        "light.desk": dimmable(),
        "light.kitchen_group": dimmable(),
        "light.landing_group": dimmable(),
        // A light group (Home Assistant's group integration) around the kitchen's Zigbee2MQTT group.
        "light.kitchen": {state: "off", attributes: {entity_id: ["light.kitchen_group"], supported_color_modes: ["color_temp"]}},
        "light.closet": dimmable(),
        "light.relay": {state: "off", attributes: {supported_color_modes: ["onoff"]}},
        "light.dual_l1": dimmable(),
        "light.dual_l2": dimmable(),
        // Not on Zigbee2MQTT: no device.
        "light.lamp": dimmable(),
    };
    const MOVE = `zigbee2mqtt/${BULB}/set`;
    const STOP = {brightness_move: "stop"};
    /** Button 1 of a keypad with these targets, held: what the hold does once it is known. */
    const held = (targets: string[], {states = {}, inputs = {}, hold_style = "smooth"}: Partial<DeviceSetup> & {hold_style?: string} = {}) =>
        c4Device({buttons: {1: {targets, hold_style}}, devices, states: {...world, ...states}, inputs}).on(press(1)).ramp;

    it("is Stepped unless the button picks Smooth: the lights step, and nothing goes to Zigbee2MQTT", () => {
        expect(c4DeviceBlueprint().inputs.get("b1_hold_style")?.default).toBe("stepped");
        const kp = c4Device({buttons: {1: {targets: ["light.desk"]}}, devices, states: {...world, "light.desk": dimmable(200)}});
        expect(kp.on(press(1)).ramp).toEqual({ramps: true, dir: -1, moves: {}, stops: {}, steps: {"light.desk": 200}});
        expect(held(["light.kitchen"], {hold_style: "stepped"})?.steps).toEqual({"light.kitchen": 0});
    });

    it("let go while its moves were being sent, stops them at once", () => {
        const ramp = (command?: string) =>
            c4Device({
                buttons: {1: {targets: ["light.desk"], hold_style: "smooth"}},
                devices,
                states: world,
                ...(command ? {duringHold: {command}} : {}),
            }).on(press(1)).ramp;
        expect(ramp("remote_button_long_release")).toMatchObject({moves: {[MOVE]: {brightness_move_onoff: 64}}, stops: {[MOVE]: STOP}, overAtOnce: true});
        expect(ramp()?.overAtOnce).toBeUndefined();
    });

    it("sends a bulb its move on the Zigbee2MQTT base topic, and stops it on release", () => {
        expect(held(["light.desk"], {states: {"light.desk": dimmable(200)}})).toEqual({
            ramps: true,
            dir: -1,
            moves: {[MOVE]: {brightness_move: -64}},
            stops: {[MOVE]: STOP},
            steps: {},
        });
        expect(Object.keys(held(["light.desk"], {inputs: {z2m_base_topic: "zigbee2mqtt_upstairs"}})?.moves ?? {})).toEqual([
            `zigbee2mqtt_upstairs/${BULB}/set`,
        ]);
    });

    it("sends a Zigbee2MQTT group its move on the group's own base topic, read from its identifier", () => {
        const ramp = held(["light.kitchen_group", "light.landing_group"], {inputs: {z2m_base_topic: "elsewhere"}});
        expect(Object.keys(ramp?.moves ?? {}).sort()).toEqual(["z2m-Up_2/a.B/12/set", "zigbee2mqtt/3/set"]);
        expect(Object.keys(ramp?.stops ?? {}).sort()).toEqual(["z2m-Up_2/a.B/12/set", "zigbee2mqtt/3/set"]);
    });

    it("looks through a light group to the Zigbee2MQTT group behind it", () => {
        expect(held(["light.kitchen"])).toMatchObject({moves: {"zigbee2mqtt/3/set": {brightness_move_onoff: 64}}, steps: {}});
    });

    it("steps a light that takes no move: not on Zigbee2MQTT, a Control4 load, on/off only, one of several lights on a device", () => {
        const ramp = held(["light.lamp", "light.closet", "light.relay", "light.dual_l1"]);
        expect(ramp?.moves).toEqual({});
        expect(ramp?.steps).toEqual({"light.lamp": 0, "light.closet": 0, "light.relay": 0, "light.dual_l1": 0});
    });

    it("moves some lights and steps the rest on one button, from the group's brightest", () => {
        const ramp = held(["light.kitchen", "light.closet"], {states: {"light.kitchen_group": dimmable(60), "light.closet": dimmable(90)}});
        expect(ramp).toMatchObject({dir: 1, moves: {"zigbee2mqtt/3/set": {brightness_move: 64}}, steps: {"light.closet": 90}});
    });

    it("brightens from off from the bottom, brightens a dim light, and dims a bright one", () => {
        expect(held(["light.desk"])?.moves).toEqual({[MOVE]: {brightness_move_onoff: 64}});
        expect(held(["light.desk"], {states: {"light.desk": dimmable(60)}})?.moves).toEqual({[MOVE]: {brightness_move: 64}});
        expect(held(["light.desk"], {states: {"light.desk": dimmable(128)}})?.moves).toEqual({[MOVE]: {brightness_move: -64}});
    });

    it("leaves a light that is off alone while another target is lit", () => {
        const ramp = held(["light.desk", "light.kitchen_group"], {states: {"light.kitchen_group": dimmable(40)}});
        expect(ramp?.moves).toEqual({[MOVE]: {brightness_move: 64}, "zigbee2mqtt/3/set": {brightness_move: 64}});
    });

    it("moves at the Smooth hold speed, in Zigbee's levels a second", () => {
        expect(held(["light.desk"], {inputs: {hold_rate: 27}})?.moves).toEqual({[MOVE]: {brightness_move_onoff: 69}});
    });

    describe("on a paddle half that is a button", () => {
        const apd = (states: Record<string, StateSpec>) =>
            c4Device({
                model: "C4-APD120",
                buttons: {1: {targets: ["light.desk"], hold_style: "smooth"}, 2: {targets: ["light.desk"], hold_style: "smooth"}},
                buttonBehaviour: {top: "event_only", bottom: "event_only"},
                devices,
                states: {...world, ...states},
            });

        it("brightens from the top half and dims from the bottom, whatever the level", () => {
            const bright = apd({"light.desk": dimmable(220)});
            expect([bright.on(press(1)).ramp?.moves, bright.on(press(2)).ramp?.moves]).toEqual([
                {[MOVE]: {brightness_move: 64}},
                {[MOVE]: {brightness_move: -64}},
            ]);
        });

        it("does nothing on a dim with every light off", () => {
            expect(apd({}).on(press(2)).ramp).toEqual({ramps: false, dir: -1, moves: {}, stops: {}, steps: {}});
        });
    });

    it("moves only a Scene's lit lights, each from its own level, and never turns one on", () => {
        const scene = (states: Record<string, StateSpec>) =>
            c4Device({
                buttons: {
                    1: {
                        mode: "scene",
                        targets: ["light.desk", "light.kitchen_group", "light.closet"],
                        action: sceneApply({"light.desk": 100, "light.kitchen_group": 40, "light.closet": 90}),
                        hold_style: "smooth",
                    },
                },
                devices,
                states: {...world, ...states},
            }).on(press(1)).ramp;
        expect(scene({"light.desk": dimmable(100), "light.closet": dimmable(90)})).toMatchObject({
            moves: {[MOVE]: {brightness_move: 64}},
            steps: {"light.closet": 90},
        });
        expect(scene({})?.ramps).toBe(false);
    });
});

describe("paddles", () => {
    it.each(["C4-APD120", "C4-FPD120", "C4-SW120277"])("a %s's top half is Button 1 and its bottom half Button 2", (model) => {
        const dev = c4Device({model, buttons: {1: {targets: ["light.a"]}, 2: {targets: ["light.b"]}}});
        expect([dev.on(knownTap(1)).targets, dev.on(knownTap(2)).targets]).toEqual([["light.a"], ["light.b"]]);
    });

    it("numbers the halves as the extension names them: top is Button 1, bottom Button 2", () => {
        const apd = c4Device({model: "C4-APD120", buttons: {1: {targets: ["light.a"]}, 2: {targets: ["light.b"]}}});
        const tap = apd.runs(knownTap(1))[0].variables.evt as Record<string, unknown>;
        const halves = [...new Set(Object.values(PADDLE_BUTTONS))];
        expect(halves.map((half) => apd.on(event({...tap, button: half})).button)).toEqual([1, 2]);
    });

    it.each(["C4-APD120", "C4-FPD120", "C4-SW120277", "C4-DIM1-Z", "C4-FS1-Z"])("a %s has no Button 3", (model) => {
        expect(() => c4Device({model, buttons: {3: {targets: ["light.a"]}}})).toThrow(/Button 3/);
        expect(() => c4Device({model}).on(knownTap(3))).toThrow(/Button 3/);
    });
});

// #53: a dimmer or switch whose load only powers smart bulbs (or a fan) keeps that load on.
describe("keep its own load on", () => {
    const LIGHT = ownLoadOf("C4-DIM1-Z");
    const lightOn = (entity: string) => ({action: "light.turn_on", entity_id: [entity], data: {brightness_pct: 100}});
    const switchOn = (entity: string) => ({action: "switch.turn_on", entity_id: [entity]});
    const dim = (setup: DeviceSetup = {}) => c4Device({model: "C4-DIM1-Z", inputs: {keep_load_on: true}, paddleLocal: false, ownLoad: 255, ...setup});

    it("turns a DIM1-Z's load back on at 100 % once it has been off 5 s, while its paddle doesn't drive it", () => {
        const r = dim().on(change(LIGHT, "off"));
        expect([r.does, r.loads]).toEqual(["keep load on", [lightOn(LIGHT)]]);
        expect(r.runs.map((x) => x.after)).toEqual([5]);
    });

    it("never while the paddle drives the load, nor while its setting can't say", () => {
        expect(dim({paddleLocal: true}).runs(change(LIGHT, "off"))).toEqual([]);
        expect(dim({paddleLocal: undefined}).runs(change(LIGHT, "off"))).toEqual([]);
        expect(dim({states: {[PADDLE_SWITCH]: "unavailable"}}).runs(change(LIGHT, "off"))).toEqual([]);
    });

    it("turns it on once the paddle stops driving it, when the load is off by then", () => {
        expect(dim({paddleLocal: true, ownLoad: "off"}).on(change(PADDLE_SWITCH, "off")).loads).toEqual([lightOn(LIGHT)]);
        expect(dim({paddleLocal: true}).runs(change(PADDLE_SWITCH, "off"))).toEqual([]);
    });

    it("leaves a load that goes unavailable alone, and turns it on once it is back and off", () => {
        expect(dim().runs(change(LIGHT, "unavailable"))).toEqual([]);
        expect(dim({ownLoad: "unavailable"}).on(change(LIGHT, "off")).loads).toEqual([lightOn(LIGHT)]);
    });

    it("checks again when Home Assistant starts and when automations are reloaded", () => {
        const off = dim({ownLoad: "off"});
        expect([off.on(boot()).loads, off.on(reload()).loads]).toEqual([[lightOn(LIGHT)], [lightOn(LIGHT)]]);
        expect([dim().on(boot()).loads, dim({paddleLocal: true, ownLoad: "off"}).on(reload()).loads]).toEqual([[], []]);
    });

    it("is off by default: the load is left as it is", () => {
        expect(dim({inputs: {}}).runs(change(LIGHT, "off"))).toEqual([]);
        expect(dim({inputs: {}, ownLoad: "off"}).on(boot()).loads).toEqual([]);
    });

    describe.each(["C4-APD120", "C4-FPD120", "C4-SW120277"])("on a %s", (model) => {
        const load = ownLoadOf(model);
        const on = model === "C4-SW120277" ? switchOn(load) : lightOn(load);
        const dev = (buttonBehaviour: DeviceSetup["buttonBehaviour"], setup: DeviceSetup = {}) =>
            c4Device({model, inputs: {keep_load_on: true}, buttonBehaviour, ownLoad: 255, ...setup});

        it("turns its load on (a dimmer's at 100 %) while both halves are event_only", () => {
            expect(dev({top: "event_only", bottom: "event_only"}).on(change(load, "off")).loads).toEqual([on]);
        });

        it("never while a half drives the load, or has no behaviour select yet", () => {
            expect(dev({top: "event_only", bottom: "load_off"}).runs(change(load, "off"))).toEqual([]);
            expect(dev({top: "event_only"}).runs(change(load, "off"))).toEqual([]);
        });

        it('never takes its "Paddle controls local load" switch for its load, nor reads it', () => {
            const both = {top: "event_only", bottom: "event_only"};
            expect(dev(both, {paddleLocal: true, ownLoad: "off"}).on(boot()).loads).toEqual([on]);
            expect(dev(both, {paddleLocal: true}).runs(change(PADDLE_SWITCH, "off"))).toEqual([]);
        });
    });

    it.each(["C4-FS1-Z", "C4-4SF120", "LOZ-5S1-W", "LOZ-5D1-W", "C4-V-ROSW120"])("a %s never keeps its own load on", (model) => {
        expect(c4Device({model, inputs: {keep_load_on: true}, paddleLocal: false, ownLoad: "off"}).on(boot()).loads).toEqual([]);
    });

    it("keeps on the load of each model Studio offers it for, and of no other", () => {
        const models = c4DeviceBlueprint().inputs.get("c4_device")?.models ?? [];
        // Every model with its paddle free, were it one, and its own load off, were it to have one.
        const free = {paddleLocal: false, buttonBehaviour: {top: "event_only", bottom: "event_only"}, positionBehaviour: {1: "event_only"}};
        const keeps = models.filter((model) => {
            const own = ["C4-KP2-Z", "C4-KP3-Z", "C4-KP6-Z", "C4-KC120277"].includes(model) ? {} : {ownLoad: "off" as const};
            return c4Device({model, inputs: {keep_load_on: true}, ...free, ...own}).on(boot()).loads.length > 0;
        });
        expect(keeps.sort()).toEqual([...KEEPS_OWN_LOAD].sort());
    });
});

// #55: Night dim also sets the dimmer's own Default On Brightness, for a paddle that drives its own load.
describe("Night dim sets a dimmer's own on-level", () => {
    const NIGHT = "input_boolean.night_mode";
    const SLIDER = "input_number.night_level_den";
    const at = (value: number) => [{entity_id: DEFAULT_ON, value}];
    const dim = ({night = "off", inputs = {}, states = {}, ...setup}: DeviceSetup & {night?: string} = {}) =>
        c4Device({
            model: "C4-DIM1-Z",
            paddleLocal: true,
            defaultOnBrightness: night === "on" ? 10 : 100,
            minBrightness: 0,
            ...setup,
            inputs: {night_dim_when: NIGHT, night_dim_level: 10, ...inputs},
            states: {[NIGHT]: night, ...states},
        });

    it("sets it to the night level as Dim while this is on turns on, and back to 100 % as it turns off", () => {
        const r = dim().on(change(NIGHT, "on"));
        expect([r.does, r.numbers]).toEqual(["set on-level", at(10)]);
        expect(dim({night: "on"}).on(change(NIGHT, "off")).numbers).toEqual(at(100));
    });

    it("by day, sets it to the Day level when one is set", () => {
        expect(dim({night: "on", inputs: {night_dim_day_level: 60}}).on(change(NIGHT, "off")).numbers).toEqual(at(60));
    });

    it("takes the night level from Night level from, and the Night level while that reads below 1 % or nothing", () => {
        const slider = (value: string) => dim({night: "on", inputs: {night_dim_level_from: SLIDER}, states: {[SLIDER]: "10.0"}}).on(change(SLIDER, value));
        expect([slider("25.0").numbers, slider("0.0").numbers, slider("unavailable").numbers]).toEqual([at(25), [], []]);
        expect(dim({night: "on", defaultOnBrightness: 30, inputs: {night_dim_level_from: SLIDER}, states: {[SLIDER]: "0.0"}}).on(reload()).numbers).toEqual(
            at(10),
        );
    });

    it("never below the dimmer's own minimum brightness", () => {
        expect(dim({minBrightness: 20}).on(change(NIGHT, "on")).numbers).toEqual(at(20));
    });

    it("only while the paddle drives its own load", () => {
        expect(dim({paddleLocal: false}).runs(change(NIGHT, "on"))).toEqual([]);
        expect(dim({paddleLocal: undefined}).runs(change(NIGHT, "on"))).toEqual([]);
        const apd = (buttonBehaviour: DeviceSetup["buttonBehaviour"]) => dim({model: "C4-APD120", paddleLocal: undefined, buttonBehaviour});
        expect(apd({top: "event_only", bottom: "event_only"}).runs(change(NIGHT, "on"))).toEqual([]);
        expect(apd({top: "load_on", bottom: "event_only"}).on(change(NIGHT, "on")).numbers).toEqual(at(10));
        expect(apd(undefined).on(change(NIGHT, "on")).numbers).toEqual(at(10));
    });

    it("never while Dim while this is on is empty, nor on a device with no Default On Brightness", () => {
        expect(dim({inputs: {night_dim_when: ""}, night: "on"}).on(reload()).numbers).toEqual([]);
        expect(c4Device({inputs: {night_dim_when: NIGHT}, states: {[NIGHT]: "off"}}).runs(change(NIGHT, "on"))).toEqual([]);
    });

    it("sets one that is off on start, on reload and at the hourly LED re-check, and leaves one that is right", () => {
        const wrong = dim({night: "on", defaultOnBrightness: 100});
        expect([wrong.on(boot()).numbers, wrong.on(reload()).numbers]).toEqual([at(10), at(10)]);
        expect(wrong.runs(clock("13:00:00")).flatMap((r) => r.numbers ?? [])).toEqual(at(10));
        expect([dim({night: "on"}).on(reload()).numbers, dim().on(boot()).numbers]).toEqual([[], []]);
    });

    it("puts back a level changed by hand, and starts no run once the dimmer reports the one it wants", () => {
        expect(dim({night: "on"}).on(change(DEFAULT_ON, "50.0")).numbers).toEqual(at(10));
        expect(dim({night: "on", defaultOnBrightness: 50}).runs(change(DEFAULT_ON, "10.0"))).toEqual([]);
    });

    it("sets the on-level of each model Studio says it does, and of no other", () => {
        const models = c4DeviceBlueprint().inputs.get("c4_device")?.models ?? [];
        const sets = models.filter((model) => dim({model, night: "on", defaultOnBrightness: 100}).on(reload()).numbers.length > 0);
        expect(sets.sort()).toEqual([...SETS_OWN_ON_LEVEL].sort());
    });

    it("leaves one that is unavailable alone, and sets it once it is back", () => {
        expect(dim({night: "on", defaultOnBrightness: "unavailable"}).on(reload()).numbers).toEqual([]);
        expect(dim({night: "on", defaultOnBrightness: "unavailable"}).on(change(DEFAULT_ON, "100.0")).numbers).toEqual(at(10));
    });
});

// #56: Room Night Mode is c4_device's own tap choice, not a script call.
describe("Room Night Mode as a tap choice", () => {
    const A = "input_boolean.night_mode_room_a";
    const B = "input_boolean.night_mode_room_b";
    const registry = {
        [A]: {area_id: "room_a", labels: ["room_night"]},
        [B]: {area_id: "room_b", labels: ["room_night"]},
        "light.lamp_b": {area_id: "room_b"},
    };
    const button = {targets: ["light.hall", "light.lamp_b"], room_night: "triple", triple: anyAction};
    const kp = ({buttons = {3: button}, states = {}, ...setup}: DeviceSetup = {}) =>
        c4Device({area: "room_a", registry, buttons, states: {"light.hall": 200, "light.lamp_b": 100, [A]: "off", [B]: "off", ...states}, ...setup});

    it("toggles the rooms' Night Mode on the chosen tap count, instead of its action: into night, blue", () => {
        const r = kp().on(fastCount(3, "triple"));
        expect([r.does, r.button]).toEqual(["room night", 3]);
        expect(r.roomNight).toEqual({switches: [A, B], to: "on", lightsOff: ["light.hall", "light.lamp_b"], blink: "blue", refresh: true});
    });

    it("back to normal, green, when every one of those switches is on already", () => {
        expect(kp({states: {[A]: "on", [B]: "on"}}).on(fastCount(3, "triple")).roomNight).toMatchObject({switches: [A, B], to: "off", blink: "green"});
        expect(kp({states: {[A]: "on"}}).on(fastCount(3, "triple")).roomNight).toMatchObject({to: "on", blink: "blue"});
    });

    it("takes the switches of the device's own area and of the button's lights' areas: input_booleans labelled room_night", () => {
        const others = {
            ...registry,
            "input_boolean.night_mode_room_c": {area_id: "room_c", labels: ["room_night"]},
            "input_boolean.guest_mode_room_a": {area_id: "room_a", labels: ["other"]},
            "switch.night_room_a": {area_id: "room_a", labels: ["room_night"]},
        };
        expect(kp({registry: others}).on(fastCount(3, "triple")).roomNight?.switches).toEqual([A, B]);
        expect(kp({buttons: {3: {...button, targets: ["light.hall"]}}}).on(fastCount(3, "triple")).roomNight?.switches).toEqual([A]);
        expect(kp({area: undefined}).on(fastCount(3, "triple")).roomNight?.switches).toEqual([B]);
    });

    it("blinks red and toggles nothing when the rooms have no switch, and still turns the lights off", () => {
        expect(kp({registry: {}}).on(fastCount(3, "triple")).roomNight).toEqual({
            switches: [],
            to: null,
            lightsOff: ["light.hall", "light.lamp_b"],
            blink: "red",
            refresh: false,
        });
    });

    it("turns off only the button's lights that are on: no switch, fan or light already off", () => {
        const mixed = {3: {...button, targets: ["light.hall", "light.lamp_b", "switch.fan"]}};
        expect(kp({buttons: mixed, states: {"light.lamp_b": "off", "switch.fan": "on"}}).on(fastCount(3, "triple")).roomNight?.lightsOff).toEqual([
            "light.hall",
        ]);
        expect(kp({states: {"light.hall": "off", "light.lamp_b": "off"}}).on(fastCount(3, "triple")).roomNight?.lightsOff).toEqual([]);
    });

    it("leaves the other tap counts and buttons to their actions, and is off by default", () => {
        const dev = kp({buttons: {3: {...button, double: anyAction}, 2: {triple: anyAction}}});
        expect([dev.on(fastCount(3, "double")).does, dev.on(fastCount(2, "triple")).does]).toEqual(["double", "triple"]);
        expect(kp({buttons: {3: {targets: button.targets, triple: anyAction}}}).on(fastCount(3, "triple")).does).toBe("triple");
    });

    it.each([
        ["double", "double"],
        ["quad", "quadruple"],
    ] as const)("works on a %s tap as well", (choice, count) => {
        expect(kp({buttons: {3: {...button, room_night: choice}}}).on(fastCount(3, count)).does).toBe("room night");
    });

    it("makes a button with no other multi-tap action wait for the count, as one with an action does, so a triple tap is no three taps", () => {
        const only = kp({buttons: {3: {targets: button.targets, room_night: "triple"}}});
        expect([only.on(knownTap(3)).does, only.on(knownTap(3, 2)).does, only.on(fastCount(3, "triple")).does]).toEqual([
            "early commit",
            "nothing",
            "room night",
        ]);
    });

    it("goes by the device's own count under Wait", () => {
        const wait = kp({inputs: {tap_response: "wait"}});
        expect([wait.on(fastCount(3, "triple")).does, wait.on(deviceCount(3, "triple")).does]).toEqual(["nothing", "room night"]);
    });

    it.each(["C4-FS1-Z", "C4-4SF120", "LOZ-5S1-W", "LOZ-5D1-W", "C4-V-ROSW120"])(
        "on a %s, which has no LEDs c4_device paints, does the rest without a blink",
        (model) => {
            const r = kp({model, buttons: {1: button}}).on(fastCount(1, "triple"));
            expect(r.roomNight).toMatchObject({switches: [A, B], to: "on", blink: null});
        },
    );
});

describe("the fan and the outlet", () => {
    const sixButtons = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [n, {targets: [`light.l${n}`]}]));

    it("numbers the fan's buttons 1-6 from the top, as the extension names them", () => {
        const fan = c4Device({model: "C4-4SF120", buttons: sixButtons});
        const tap = fan.runs(knownTap(1))[0].variables.evt as Record<string, unknown>;
        const wires = Object.keys(FAN_BUTTONS)
            .map(Number)
            .sort((a, b) => a - b);
        expect(wires.map((w) => fan.on(event({...tap, button: FAN_BUTTONS[w], button_id: w})).button)).toEqual([1, 2, 3, 4, 5, 6]);
        expect([1, 2, 3, 4, 5, 6].map((n) => fan.on(knownTap(n as ButtonNumber)).targets)).toEqual([1, 2, 3, 4, 5, 6].map((n) => [`light.l${n}`]));
    });

    it("numbers the outlet's buttons 1 and 2, as the extension names them, and it has no Button 3", () => {
        const outlet = c4Device({model: "LOZ-5S1-W", buttons: {1: {targets: ["light.a"]}, 2: {targets: ["light.b"]}}});
        const tap = outlet.runs(knownTap(1))[0].variables.evt as Record<string, unknown>;
        expect(Object.entries(OUTLET_BUTTONS).map(([w, name]) => outlet.on(event({...tap, button: name, button_id: Number(w)})).button)).toEqual([1, 2]);
        expect(() => outlet.on(knownTap(3))).toThrow(/LOZ-5S1-W has no Button 3/);
    });

    it("numbers the dimmable outlet's buttons as the switched outlet's", () => {
        const outlet = c4Device({model: "LOZ-5D1-W", buttons: {1: {targets: ["light.a"]}, 2: {targets: ["light.b"]}}});
        expect([outlet.on(knownTap(1)).targets, outlet.on(knownTap(2)).targets]).toEqual([["light.a"], ["light.b"]]);
        expect(() => outlet.on(knownTap(3))).toThrow(/LOZ-5D1-W has no Button 3/);
    });

    it("takes the receptacle's one button, button_1, as Button 1, and it has no Button 2", () => {
        const receptacle = c4Device({model: "C4-V-ROSW120", buttons: {1: {targets: ["light.a"]}}});
        const tap = receptacle.runs(knownTap(1))[0].variables.evt as Record<string, unknown>;
        expect([tap.button, receptacle.on(knownTap(1)).targets]).toEqual(["button_1", ["light.a"]]);
        expect(() => receptacle.on(knownTap(2))).toThrow(/C4-V-ROSW120 has no Button 2/);
    });

    it.each(["C4-4SF120", "LOZ-5S1-W", "LOZ-5D1-W", "C4-V-ROSW120"])("a %s button holds as a keypad's does: its paddle-down owns the hold", (model) => {
        const dev = c4Device({model, buttons: {1: {targets: ["light.hall"]}}});
        expect(dev.play("hold", 1).map((r) => r.does)).toEqual(["hold", "nothing", "nothing"]);
    });
});

describe("the Room modes", () => {
    const room = (mode: string) => ({buttons: {1: {mode, targets: ["light.a"]}, 2: {targets: ["light.b", "light.a"]}}, inputs: {room_extra: ["switch.c"]}});

    it.each(["room_off", "room_master"])("%s acts on every button's targets and the room extras", (mode) => {
        expect(c4Device(room(mode)).on(knownTap(1)).targets.sort()).toEqual(["light.a", "light.b", "switch.c"]);
    });

    it.each(["room_off", "room_master"])("%s's LED shows the whole room: lit while anything in it is on", (mode) => {
        expect(
            c4Device({...room(mode), states: {"switch.c": "on"}})
                .on(boot())
                .led("button_1")?.color,
        ).toBe("Green");
        expect(c4Device(room(mode)).on(boot()).led("button_1")?.color).toBe("Off");
    });
});

describe("the LEDs", () => {
    const hall = {targets: ["light.hall"]};
    const kitchen = {targets: ["light.kitchen"]};

    it("one change starts a run for each trigger list that names the entity, and only the first one paints", () => {
        const kp = c4Device({buttons: {1: hall, 2: {targets: ["light.porch"], watch: ["light.hall"]}}});
        const runs = kp.runs(change("light.hall", 200));
        expect(runs.map((r) => [r.trigger, r.passes])).toEqual([
            ["led", true],
            ["led", false],
            ["led_bri", false],
            ["led_bri", false],
        ]);
    });

    it("a change of state alone fires no brightness trigger", () => {
        const kp = c4Device({buttons: {1: {targets: ["switch.fan"]}}});
        expect(kp.runs(change("switch.fan", "on")).map((r) => r.trigger)).toEqual(["led"]);
    });

    it("a brightness change that came with an on/off change leaves the painting to that change's run, follow or not", () => {
        const kp = c4Device({buttons: {1: hall}, inputs: {led_follow: true}});
        expect(kp.runs(change("light.hall", 200)).map((r) => [r.trigger, r.passes])).toEqual([
            ["led", true],
            ["led_bri", false],
        ]);
    });

    it("a brightness change alone repaints only while the LED follows the lights", () => {
        const states = {"light.hall": 100};
        expect(c4Device({buttons: {1: hall}, states}).on(change("light.hall", 200)).does).toBe("nothing");
        expect(
            c4Device({buttons: {1: hall}, states, inputs: {led_follow: true}})
                .on(change("light.hall", 200))
                .led("button_1"),
        ).toEqual({color: "Green", brightness: 78});
    });

    it("a lit button shows its ON colour at the ON brightness, an unlit one its OFF colour at the OFF brightness", () => {
        const kp = c4Device({buttons: {1: hall, 2: kitchen}, states: {"light.kitchen": "off"}});
        expect(kp.on(change("light.hall", 200)).leds).toEqual([
            {buttons: "button_1", color: "Green", brightness: 75},
            {buttons: "button_2", color: "Off", brightness: 15},
        ]);
    });

    it("buttons that look the same share one call, and led() finds a button's look", () => {
        const kp = c4Device({buttons: {1: hall, 2: kitchen, 3: {targets: ["light.den"], on: "Blue"}}, states: {"light.den": 255}});
        const r = kp.on(change("light.hall", 200));
        expect(r.leds).toContainEqual({buttons: "button_1", color: "Green", brightness: 75});
        expect([r.led("button_3"), r.led("button_2")]).toEqual([
            {color: "Blue", brightness: 75},
            {color: "Off", brightness: 15},
        ]);
        const shared = c4Device({buttons: {1: hall, 3: {targets: ["light.den"]}}, states: {"light.den": 255}}).on(change("light.hall", 200));
        expect(shared.leds).toEqual([{buttons: "button_1,button_3", color: "Green", brightness: 75}]);
        expect(shared.led("button_3")).toEqual({color: "Green", brightness: 75});
    });

    it("picked colour selects name the LEDs they set, over the button's name", () => {
        const kp = c4Device({
            model: "C4-KC120277",
            buttons: {3: {targets: ["light.hall"], led: ["select.test_keypad_led_5_on_color", "select.test_keypad_led_6_on_color"]}},
        });
        expect(kp.on(change("light.hall", 200)).leds).toEqual([{buttons: "5,6", color: "Green", brightness: 75}]);
    });

    it.each(["C4-KP6-Z", "C4-KC120277"])("a %s names the LEDs of all six buttons", (model) => {
        const six = c4Device({model, buttons: {6: hall}});
        expect(six.on(change("light.hall", 200)).leds).toEqual([{buttons: "button_6", color: "Green", brightness: 75}]);
    });

    it("a button past the LEDs its model names, with no colour select, gets no call", () => {
        const kp = c4Device({buttons: {1: hall, 4: {targets: ["light.hall"]}}});
        expect(kp.on(change("light.hall", 200)).leds).toEqual([{buttons: "button_1", color: "Green", brightness: 75}]);
    });

    it("a DIM1-Z's paddle LEDs are button_1 (top) and button_2 (bottom)", () => {
        const dim = c4Device({model: "C4-DIM1-Z", buttons: {1: hall, 2: kitchen}});
        expect(dim.on(change("light.hall", 200)).leds).toEqual([
            {buttons: "button_1", color: "Green", brightness: 75},
            {buttons: "button_2", color: "Off", brightness: 15},
        ]);
    });

    it("a KP2-Z, a keypad and no paddle, paints both its LEDs: button_1 (top) and button_2 (bottom)", () => {
        const kp2 = c4Device({model: "C4-KP2-Z", buttons: {1: hall, 2: kitchen}});
        expect(kp2.on(change("light.hall", 200)).leds).toEqual([
            {buttons: "button_1", color: "Green", brightness: 75},
            {buttons: "button_2", color: "Off", brightness: 15},
        ]);
        expect(kp2.on(boot()).leds).toEqual([{buttons: "button_1,button_2", color: "Off", brightness: 15}]);
    });

    it.each(["C4-APD120", "C4-FPD120", "C4-SW120277"])("a %s's paddle LEDs are button_1 (top) and button_2 (bottom), as a DIM1-Z's", (model) => {
        const dev = c4Device({model, buttons: {1: hall, 2: kitchen}});
        expect(dev.on(change("light.hall", 200)).leds).toEqual([
            {buttons: "button_1", color: "Green", brightness: 75},
            {buttons: "button_2", color: "Off", brightness: 15},
        ]);
    });

    it.each(["C4-APD120", "C4-FPD120", "C4-SW120277"])(
        "a %s half with no targets or watches is never painted, so its LED keeps following the load",
        (model) => {
            const dev = c4Device({model, buttons: {2: kitchen}, buttonBehaviour: {top: "load_on", bottom: "event_only"}});
            expect(dev.on(boot()).leds).toEqual([{buttons: "button_2", color: "Off", brightness: 15}]);
        },
    );

    it.each(["C4-FS1-Z", "C4-4SF120", "LOZ-5S1-W", "LOZ-5D1-W", "C4-V-ROSW120"])(
        "a %s gets no LED calls, colour selects or not: it has no LEDs c4_device drives",
        (model) => {
            const led = ["select.test_keypad_led_1_on_color"];
            expect(c4Device({model, buttons: {1: {...hall, led}}}).on(change("light.hall", 200)).leds).toEqual([]);
        },
    );

    it("led_match all: lit only while every watched entity is on", () => {
        const both = {buttons: {1: {targets: ["light.hall", "light.kitchen"]}}, states: {"light.kitchen": "off"}};
        expect(c4Device(both).on(change("light.hall", 200)).led("button_1")?.color).toBe("Green");
        expect(
            c4Device({...both, inputs: {led_match: "all"}})
                .on(change("light.hall", 200))
                .led("button_1")?.color,
        ).toBe("Off");
    });

    it("follow: the ON brightness is the brightest lit light's, in percent, and never under 5", () => {
        const follow = {inputs: {led_follow: true}, buttons: {1: {targets: ["light.hall", "light.lamp"]}}};
        expect(
            c4Device({...follow, states: {"light.lamp": 100}})
                .on(change("light.hall", 200))
                .led("button_1"),
        ).toEqual({color: "Green", brightness: 78});
        expect(c4Device(follow).on(change("light.hall", 5)).led("button_1")).toEqual({color: "Green", brightness: 5});
        expect(c4Device(follow).on(change("light.hall", "on")).led("button_1")).toEqual({color: "Green", brightness: 100});
    });

    it("a watched entity unavailable shows the Fault colour at the ON brightness, unless Fault is treated as off", () => {
        const fan = {buttons: {1: {targets: ["light.hall", "switch.fan"]}}, states: {"switch.fan": "unavailable"}};
        expect(c4Device(fan).on(change("light.hall", 200)).led("button_1")).toEqual({color: "Red", brightness: 75});
        expect(
            c4Device({...fan, inputs: {fault_colour: "Treat as off"}})
                .on(change("light.hall", 200))
                .led("button_1"),
        ).toEqual({color: "Green", brightness: 75});
    });

    it("so does a watched entity Home Assistant does not have", () => {
        const gone = {buttons: {1: {targets: ["light.hall", "switch.fan"]}}, states: {"switch.fan": null}};
        expect(c4Device(gone).on(change("light.hall", 200)).led("button_1")).toEqual({color: "Red", brightness: 75});
    });

    it("at night, a button's night colour at the night brightness; by day, or with Night needs dark and a room light on, its day colour", () => {
        const night = {buttons: {1: {...hall, night_on: "Blue"}}, inputs: {night_enabled: true, night_needs_dark: false}};
        expect(
            c4Device({...night, time: "22:30:00"})
                .on(change("light.hall", 200))
                .led("button_1"),
        ).toEqual({color: "Blue", brightness: 10});
        expect(
            c4Device({...night, time: "12:00:00"})
                .on(change("light.hall", 200))
                .led("button_1"),
        ).toEqual({color: "Green", brightness: 75});
        // The hourly LED re-check at night.
        expect(
            c4Device({...night, states: {"light.hall": 200}})
                .on(clock("23:00:00"))
                .led("button_1"),
        ).toEqual({color: "Blue", brightness: 10});
        const dark = {...night, inputs: {night_enabled: true}, time: "22:30:00"};
        expect(c4Device(dark).on(change("light.hall", 200)).led("button_1")).toEqual({color: "Green", brightness: 75});
    });

    describe("a room's own Night Mode switch", () => {
        const SWITCH = "input_boolean.room_a_night_mode";
        const room = (on: string, {area = "room_a", labels = ["room_night"], switchArea = "room_a", night_enabled = true} = {}) => ({
            buttons: {1: {...hall, night_on: "Blue"}},
            inputs: {night_enabled, night_needs_dark: false},
            states: {"light.hall": 200, [SWITCH]: on},
            area,
            registry: {[SWITCH]: {area_id: switchArea, labels}},
            time: "12:00:00",
        });

        it("brings the night look by day while it is on, in the device's area", () => {
            expect(c4Device(room("on")).on(reload()).led("button_1")).toEqual({color: "Blue", brightness: 10});
            expect(c4Device(room("off")).on(reload()).led("button_1")).toEqual({color: "Green", brightness: 75});
        });

        it("counts only an input_boolean labelled room_night in the device's own area, and only with Night on", () => {
            expect(
                c4Device(room("on", {switchArea: "room_b"}))
                    .on(reload())
                    .led("button_1")?.color,
            ).toBe("Green");
            expect(
                c4Device(room("on", {labels: ["other"]}))
                    .on(reload())
                    .led("button_1")?.color,
            ).toBe("Green");
            expect(
                c4Device({...room("on"), area: undefined})
                    .on(reload())
                    .led("button_1")?.color,
            ).toBe("Green");
            expect(
                c4Device(room("on", {night_enabled: false}))
                    .on(reload())
                    .led("button_1")?.color,
            ).toBe("Green");
            const notBoolean = {...room("on"), registry: {"switch.room_a_night": {area_id: "room_a", labels: ["room_night"]}}};
            expect(
                c4Device({...notBoolean, states: {...notBoolean.states, "switch.room_a_night": "on"}})
                    .on(reload())
                    .led("button_1")?.color,
            ).toBe("Green");
        });

        it("repaints at once on the event c4_led_refresh", () => {
            const r = c4Device(room("on")).on(ledRefresh());
            expect(r.does).toBe("leds");
            expect(r.led("button_1")).toEqual({color: "Blue", brightness: 10});
        });
    });

    // #54: the night look follows a house Night Mode instead of its own clock.
    describe("Night follows an entity", () => {
        const NIGHT = "input_boolean.night_mode";
        const night = (on: string, {inputs = {}, states = {}, time = "12:00:00"}: Partial<DeviceSetup> = {}) => ({
            buttons: {1: {...hall, night_on: "Blue", night_off: "Purple"}},
            inputs: {night_enabled: true, night_needs_dark: false, night_entity: NIGHT, ...inputs},
            states: {"light.hall": 200, [NIGHT]: on, ...states},
            time,
        });
        const colour = (setup: DeviceSetup) => c4Device(setup).on(reload()).led("button_1")?.color;

        it("is night while the entity is on, whatever the clock says", () => {
            expect(c4Device(night("on")).on(reload()).led("button_1")).toEqual({color: "Blue", brightness: 10});
            expect([colour(night("off", {time: "22:30:00"})), colour(night("unavailable", {time: "22:30:00"}))]).toEqual(["Green", "Green"]);
        });

        it.each(["schedule.night_mode_hours", "binary_sensor.dark_outside"])("takes a %s as well", (entity) => {
            expect(colour({...night("off", {inputs: {night_entity: entity}}), states: {"light.hall": 200, [entity]: "on"}})).toBe("Blue");
        });

        it("repaints as the entity turns on, and as it turns off", () => {
            const on = c4Device(night("off")).on(change(NIGHT, "on"));
            expect([on.does, on.led("button_1")]).toEqual(["leds", {color: "Blue", brightness: 10}]);
            expect(c4Device(night("on")).on(change(NIGHT, "off")).led("button_1")?.color).toBe("Green");
        });

        it("starts no run while it is unavailable, and repaints once it is back", () => {
            expect(c4Device(night("on")).runs(change(NIGHT, "unavailable"))).toEqual([]);
            expect(c4Device(night("unavailable")).on(change(NIGHT, "on")).led("button_1")?.color).toBe("Blue");
        });

        it("still takes the room's own Night Mode switch, and Only once the room lights are off", () => {
            const SWITCH = "input_boolean.room_a_night_mode";
            const room = {area: "room_a", registry: {[SWITCH]: {area_id: "room_a", labels: ["room_night"]}}};
            expect(colour({...night("off", {states: {[SWITCH]: "on"}}), ...room})).toBe("Blue");
            expect(colour(night("on", {inputs: {night_needs_dark: true}}))).toBe("Green");
            expect(colour(night("on", {inputs: {night_needs_dark: true}, states: {"light.hall": "off"}}))).toBe("Purple");
        });

        it("dims a keypad's backlight with it", () => {
            const kc = {...night("on", {inputs: {night_backlight: true}}), model: "C4-KC120277", backlight: 100};
            expect(c4Device(kc).on(reload()).numbers).toEqual([{entity_id: BACKLIGHT, value: 5}]);
        });

        it("leaves the night to the clock while it names no entity", () => {
            for (const night_entity of ["", null])
                expect([colour(night("on", {inputs: {night_entity}})), colour(night("on", {inputs: {night_entity}, time: "22:30:00"}))]).toEqual([
                    "Green",
                    "Blue",
                ]);
            expect(c4Device(night("off", {inputs: {night_entity: ""}})).runs(change(NIGHT, "on"))).toEqual([]);
        });
    });

    describe("a keypad's backlight", () => {
        const kc = (backlight: number | string | undefined, inputs: Record<string, unknown> = {}, time = "22:30:00") => ({
            model: "C4-KC120277",
            buttons: {1: hall},
            inputs: {night_enabled: true, night_needs_dark: false, night_backlight: true, ...inputs},
            states: {"light.hall": 200},
            ...(backlight === undefined ? {} : {backlight}),
            time,
        });

        it("goes to the night level with the night look and back to the day level by day", () => {
            expect(c4Device(kc(100)).on(reload()).numbers).toEqual([{entity_id: BACKLIGHT, value: 5}]);
            expect(c4Device(kc(5, {}, "12:00:00")).on(reload()).numbers).toEqual([{entity_id: BACKLIGHT, value: 100}]);
            expect(c4Device(kc(100, {night_backlight_level: 20, day_backlight_level: 60})).on(reload()).numbers).toEqual([{entity_id: BACKLIGHT, value: 20}]);
        });

        it("is written only when it changes, and left alone when off, missing or unavailable", () => {
            expect(c4Device(kc(5)).on(reload()).numbers).toEqual([]);
            expect(c4Device(kc("5.0")).on(reload()).numbers).toEqual([]);
            expect(c4Device(kc(100, {night_backlight: false})).on(reload()).numbers).toEqual([]);
            expect(c4Device(kc(undefined)).on(reload()).numbers).toEqual([]);
            expect(c4Device(kc("unavailable")).on(reload()).numbers).toEqual([]);
        });
    });

    it("the night starts at Night start and ends at Night end, past midnight or not", () => {
        const night = (inputs: Record<string, unknown> = {}) => ({
            buttons: {1: {...hall, night_on: "Blue"}},
            inputs: {night_enabled: true, night_needs_dark: false, ...inputs},
            states: {"light.hall": 200},
        });
        // A reload paints at whatever time it is.
        const at = (time: string, inputs?: Record<string, unknown>) =>
            c4Device({...night(inputs), time})
                .on(reload())
                .led("button_1")?.color;
        expect([at("20:59:59"), at("21:00:00"), at("05:59:59"), at("06:00:00")]).toEqual(["Green", "Blue", "Blue", "Green"]);
        const small = {night_start: "01:00:00", night_end: "05:00:00"};
        expect([at("00:59:59", small), at("01:00:00", small), at("03:00:00", small), at("04:59:59", small), at("05:00:00", small)]).toEqual([
            "Green",
            "Blue",
            "Blue",
            "Blue",
            "Green",
        ]);
        // A window that ends when it starts is empty: never night.
        const none = {night_start: "05:00:00", night_end: "05:00:00"};
        expect([at("04:59:59", none), at("05:00:00", none), at("17:00:00", none)]).toEqual(["Green", "Green", "Green"]);
        // Their time selector also takes a time written without its zeros, as the time it is (cv.time reads 9:3 as 09:03:00).
        const day = {night_start: "9:3", night_end: "17:00"};
        expect([at("09:02:59", day), at("09:03:00", day), at("16:59:59", day), at("17:00:00", day)]).toEqual(["Green", "Blue", "Blue", "Green"]);
        const overnight = {night_start: "21:00", night_end: "5:00"};
        expect([at("20:59:59", overnight), at("21:00:00", overnight), at("04:59:59", overnight), at("05:00:00", overnight)]).toEqual([
            "Green",
            "Blue",
            "Blue",
            "Green",
        ]);
    });

    it("refuses a Night start or Night end in a form of time it does not model, whatever the happening", () => {
        // Home Assistant takes 2_1:00 (Python's int() reads 2_1 as 21); the engine's int does not, so the harness refuses it by name.
        for (const night_start of ["2_1:00", "﻿21:00", "21:00:00:00", 2100]) {
            expect(() => c4Device({buttons: {1: hall}, inputs: {night_enabled: true, night_start}}), String(night_start)).toThrow(
                /night_start .* is no time of day this harness models/,
            );
        }
        expect(() => c4Device({buttons: {1: hall}, inputs: {night_end: "6"}})).toThrow(/night_end .* is no time of day this harness models/);
    });

    it("tells day from night after the LED delay: 90 s on boot, the LED delay otherwise", () => {
        const night = (inputs: Record<string, unknown> = {}) => ({
            buttons: {1: {...hall, night_on: "Blue"}},
            inputs: {night_enabled: true, night_needs_dark: false, ...inputs},
            states: {"light.hall": 200},
        });
        const colour = (time: string, h: Happening, inputs?: Record<string, unknown>) =>
            c4Device({...night(inputs), time})
                .on(h)
                .led("button_1")?.color;
        expect([colour("20:59:00", boot()), colour("20:58:29", boot()), colour("05:59:00", boot())]).toEqual(["Blue", "Green", "Green"]);
        // The delay runs past midnight into the next day's 00:00:30.
        expect(colour("23:59:00", boot(), {night_start: "00:00:00", night_end: "05:00:00"})).toBe("Blue");
        const on = change("light.hall", 200, "off");
        expect([colour("20:59:58", on, {led_delay: 3}), colour("20:59:58", on, {led_delay: 1}), colour("20:59:59", on)]).toEqual(["Blue", "Green", "Green"]);
    });

    it("fires a Night start written H:MM, as Home Assistant reads it", () => {
        expect(c4Device({buttons: {1: hall}, inputs: {night_enabled: true, night_start: "9:03"}}).runs(clock("09:03:00"))).toHaveLength(1);
    });

    it("fires a Night start or Night end written as HH:MM at that minute, as Home Assistant's time trigger does", () => {
        const kp = c4Device({
            buttons: {1: {...hall, night_on: "Blue"}},
            inputs: {night_enabled: true, night_needs_dark: false, night_start: "21:03"},
            states: {"light.hall": 200},
        });
        expect(kp.runs(clock("21:03:00")).flatMap((r) => r.leds)).toContainEqual({buttons: "button_1", color: "Blue", brightness: 10});
    });

    it("a pressed colour goes with every call, at the ON brightness (the night brightness at night)", () => {
        const kp = c4Device({buttons: {1: hall}, inputs: {pressed_colour: "White"}});
        expect(kp.on(change("light.hall", 200)).leds).toEqual([
            {buttons: "button_1", color: "Green", brightness: 75, pressed_color: "White", pressed_brightness: 75},
        ]);
        const night = c4Device({buttons: {1: hall}, inputs: {pressed_colour: "White", night_enabled: true, night_needs_dark: false}, time: "22:30:00"});
        expect(night.on(change("light.hall", 200)).led("button_1")).toMatchObject({pressed_color: "White", pressed_brightness: 10});
    });

    describe("a Scene button (ADR 0003)", () => {
        const scene = (level: number | "off" = 128) => ({buttons: {1: {mode: "scene", targets: ["light.den"], action: sceneApply({"light.den": level})}}});

        it("is lit while its Scene is Active: every target at its level, to within 2 points", () => {
            const look = (den: StateSpec) =>
                c4Device({...scene(), states: {"light.den": den}})
                    .on(boot())
                    .led("button_1")?.color;
            // 2 points of 100 are 5.1 of 255: 5 off is Active, 6 off is not.
            expect([look(128), look(133), look(123), look(134), look(122), look("off"), look("on")]).toEqual([
                "Green",
                "Green",
                "Green",
                "Off",
                "Off",
                "Off",
                "Off",
            ]);
        });

        it("is lit by its Scene alone, whatever When an LED watches several entities says", () => {
            const two = {buttons: {1: {mode: "scene", targets: ["light.den", "light.hall"], action: sceneApply({"light.den": 128, "light.hall": "off"})}}};
            expect(
                c4Device({...two, inputs: {led_match: "all"}, states: {"light.den": 128}})
                    .on(boot())
                    .led("button_1")?.color,
            ).toBe("Green");
            expect(
                c4Device({...two, states: {"light.den": 128, "light.hall": 200}})
                    .on(boot())
                    .led("button_1")?.color,
            ).toBe("Off");
        });

        it("with watches, shows them like any other button, not its Scene", () => {
            const watched = {buttons: {1: {...scene().buttons[1], watch: ["switch.fan"]}}};
            expect(
                c4Device({...watched, states: {"light.den": 128, "switch.fan": "off"}})
                    .on(boot())
                    .led("button_1")?.color,
            ).toBe("Off");
            expect(
                c4Device({...watched, states: {"light.den": 50, "switch.fan": "on"}})
                    .on(boot())
                    .led("button_1")?.color,
            ).toBe("Green");
        });

        it("is Active to within 5.1 of 255, a brightness_pct level included", () => {
            // 50.160784 % is 127.91: 133 is 5.09 off. 50.152941 % is 127.89: 133 is 5.11 off.
            const pct = (p: number) => ({
                buttons: {
                    1: {
                        mode: "scene",
                        targets: ["light.den"],
                        action: [{action: "scene.apply", data: {entities: {"light.den": {state: "on", brightness_pct: p}}}}],
                    },
                },
            });
            const look = (p: number) =>
                c4Device({...pct(p), states: {"light.den": 133}})
                    .on(boot())
                    .led("button_1")?.color;
            expect([look(50.160784), look(50.152941)]).toEqual(["Green", "Off"]);
        });

        it("an off level is Active while its light is off", () => {
            expect(
                c4Device({...scene("off"), states: {"light.den": "off"}})
                    .on(boot())
                    .led("button_1")?.color,
            ).toBe("Green");
        });

        it("may be written with the older service: key", () => {
            const service = {
                buttons: {
                    1: {
                        mode: "scene",
                        targets: ["light.den"],
                        action: [{service: "scene.apply", data: {entities: {"light.den": {state: "on", brightness: 128}}}}],
                    },
                },
            };
            expect(
                c4Device({...service, states: {"light.den": 128}})
                    .on(boot())
                    .led("button_1"),
            ).toEqual({color: "Green", brightness: 75});
        });

        it("shows the Fault colour while the Scene and Targets name different lights", () => {
            const other = {buttons: {1: {mode: "scene", targets: ["light.den"], action: sceneApply({"light.hall": 128})}}, states: {"light.den": 128}};
            expect(c4Device(other).on(boot()).led("button_1")).toEqual({color: "Red", brightness: 75});
        });

        it("repaints on its light's brightness alone, follow or not", () => {
            expect(
                c4Device({...scene(), states: {"light.den": 100}})
                    .on(change("light.den", 128))
                    .led("button_1")?.color,
            ).toBe("Green");
        });

        it("at night, a night colour wins over the Fault colour", () => {
            const other = {
                buttons: {1: {mode: "scene", targets: ["light.den"], action: sceneApply({"light.hall": 128}), night_off: "Purple"}},
                inputs: {night_enabled: true, night_needs_dark: false},
                time: "23:00:00",
            };
            expect(c4Device(other).on(boot()).led("button_1")).toEqual({color: "Purple", brightness: 10});
        });
    });
});

describe("the events a model sends", () => {
    it("are only those the contract fixture records for its model: an FS1-Z sends no release", () => {
        const fs1 = c4Device({model: "C4-FS1-Z", buttons: {1: {targets: ["light.fire"]}}});
        expect(() => fs1.on(release(1))).toThrow(/no release for a C4-FS1-Z/);
        expect(() => fs1.play("unknownTap", 1)).toThrow(/no unknownTap sequence for a C4-FS1-Z/);
    });

    it("an event its entity does not declare starts no run, as Home Assistant drops it", () => {
        const fs1 = c4Device({model: "C4-FS1-Z", buttons: {1: {targets: ["light.fire"]}}, eventsEntity: [GESTURES.single]});
        expect(fs1.runs(knownTap(1))).toEqual([]);
        expect(fs1.on(deviceCount(1)).does).toBe("nothing");
    });

    it("a DIM1-Z's hold is its paddle held: the fixture has none, so it is made from its press", () => {
        expect(c4Device({model: "C4-DIM1-Z", buttons: {1: {targets: ["light.hall"]}}}).on(hold(1)).does).toBe("hold");
    });

    it("refuses a model that is not a Control4 wall device", () => {
        expect(() => c4Device({model: "C4-NOPE"})).toThrow(/C4-NOPE/);
    });

    it("taps a button whose own actions publish over MQTT: an input never makes an option the LED feedback", () => {
        const elsewhere = [{action: "mqtt.publish", data: {topic: "zigbee2mqtt/other/set", payload: "{}"}}];
        expect(c4Device({buttons: {1: {targets: ["light.hall"], action: elsewhere}}}).on(knownTap(1))).toMatchObject({does: "tap", leds: []});
        expect(c4Device({buttons: {1: {targets: ["light.hall"]}, 2: {double: elsewhere}}}).on(knownTap(1)).does).toBe("tap");
    });

    it("refuses a model the converter defines but c4_device's device selector does not offer", () => {
        for (const model of ["C4-SR260", "C4-SR250B", "C4-Z2IO-ZP"]) expect(() => c4Device({model}), model).toThrow(`'${model}'`);
    });

    it("refuses another spelling of a model: Zigbee2MQTT reports the model itself as the model_id", () => {
        for (const model of ["C4-DIM1-Z-W", "DIMZ-1B1", "c4-kp3-z", "C4-KP3-Z-xyz", " C4-KP3-Z"]) expect(() => c4Device({model}), model).toThrow(`'${model}'`);
    });
});

// #51: a model whose declared events can't run a tap under the default response once
// passed, because nothing played that model's own events.
describe("every model the picker offers, played its own events from the contract fixture", () => {
    const PICKER = c4DeviceBlueprint().inputs.get("c4_device")?.models ?? [];
    /** What a sequence's events make c4_device do, leaving out the events that do nothing. */
    const doing = (rs: {does: string}[]) => rs.map((r) => r.does).filter((d) => d !== "nothing");
    const plain = {targets: ["light.hall"], hold: false};

    it("is every model c4_device names", () => {
        expect(PICKER).toHaveLength(14);
    });

    it.each(PICKER.flatMap((model) => ["auto", "fast", "instant", "wait"].map((response) => [model, response])))(
        "a %s's single tap runs its tap once under %s",
        (model, response) => {
            expect(doing(c4Device({model, buttons: {1: plain}, inputs: {tap_response: response}}).play("tap", 1))).toEqual(["tap"]);
        },
    );

    it.each(PICKER)("a %s's double tap, under the default response, commits its first tap toward ON early and runs the double-tap action", (model) => {
        expect(doing(c4Device({model, buttons: {1: {...plain, double: anyAction}}}).play("double", 1))).toEqual(["early commit", "double"]);
    });

    it.each(PICKER.filter((model) => sequences({model, ieee: "0x0", name: "x"}, 1).hold.length))(
        "a %s's hold starts one hold-to-dim, on a button that does not drive its own load",
        (model) => {
            const dev = c4Device({
                model,
                buttons: {1: {targets: ["light.hall"]}},
                buttonBehaviour: ["C4-APD120", "C4-FPD120", "C4-SW120277"].includes(model) ? {top: "event_only"} : undefined,
                positionBehaviour: model === "C4-KD120" ? {1: "event_only"} : undefined,
            });
            expect(doing(dev.play("hold", 1))).toEqual(["hold"]);
        },
    );
});

describe("a KD120 keypad dimmer", () => {
    const model = "C4-KD120";
    const lights = {targets: ["light.hall"]};
    /** A paddle-down as control4-z2m sends it: the button by the numbering in use, and its wire (its position less one). */
    const press = (button: number, position: number) =>
        event({
            model,
            action: `button_${button}_press`,
            button: `button_${button}`,
            gesture: "press",
            command: "initial_switch_press",
            button_id: position - 1,
        });
    const kd = (positionBehaviour: DeviceSetup["positionBehaviour"], setup: DeviceSetup = {}) =>
        c4Device({model, buttons: {1: lights, 2: lights, 4: lights}, positionBehaviour, ...setup});

    it("holds to dim on a button whose position only sends its taps, and never on one that drives the load", () => {
        expect(kd({1: "event_only"}).on(press(1, 1)).does).toBe("hold");
        for (const behaviour of ["toggle", "load_on", "load_off", "momentary"]) expect(kd({1: behaviour}).on(press(1, 1)).does, behaviour).toBe("nothing");
    });

    it("takes a position with no select yet, or a press that doesn't say its position, as driving the load: the factory's toggle", () => {
        expect(kd({}).on(press(1, 1)).does).toBe("nothing");
        expect(kd({1: "event_only"}).on(event({model, button: "button_1", gesture: "press", command: "initial_switch_press"})).does).toBe("nothing");
    });

    it("reads the select of the position pressed, whatever its Button number is", () => {
        // a triple-height button at 1 over single ones at 4, 5 and 6: only position 4 is a keypad's button
        const at = {1: "toggle", 4: "event_only", 5: "toggle", 6: "toggle"};
        // fitted: position 4 is Button 2; slots: Button 4; pairs: Button 2
        for (const button of [2, 4]) expect(kd(at).on(press(button, 4)).does, `Button ${button}`).toBe("hold");
        // fitted: position 1 is Button 1; pairs: position 5 is Button 3
        expect(kd(at).on(press(1, 1)).does).toBe("nothing");
        expect(kd(at, {buttons: {3: lights}}).on(press(3, 5)).does).toBe("nothing");
    });

    it("keeps its own load on only while every button only sends its taps", () => {
        const keep = (positionBehaviour: DeviceSetup["positionBehaviour"]) =>
            c4Device({model, inputs: {keep_load_on: true}, positionBehaviour, ownLoad: "off"}).on(boot()).loads;
        expect(keep({1: "event_only", 4: "event_only"})).toHaveLength(1);
        expect(keep({1: "event_only", 4: "toggle"})).toEqual([]);
        expect(keep({1: "event_only", 4: "unavailable"})).toEqual([]);
        expect(keep({})).toEqual([]);
    });

    it("gets the night level as its own on-level while any button drives the load", () => {
        const numbers = (positionBehaviour: DeviceSetup["positionBehaviour"]) =>
            c4Device({
                model,
                positionBehaviour,
                defaultOnBrightness: 100,
                minBrightness: 0,
                inputs: {night_dim_when: "input_boolean.night_mode", night_dim_level: 10},
                states: {"input_boolean.night_mode": "on"},
            }).on(reload()).numbers;
        expect(numbers({1: "toggle", 4: "event_only"})).toEqual([{entity_id: DEFAULT_ON, value: 10}]);
        expect(numbers({})).toEqual([{entity_id: DEFAULT_ON, value: 10}]);
        expect(numbers({1: "event_only", 4: "event_only"})).toEqual([]);
    });

    it("paints its buttons' LEDs by name, as a KC120277's", () => {
        const paints = (m: string) => c4Device({model: m, buttons: {1: lights, 2: {targets: ["light.kitchen"]}}}).on(change("light.hall", 200)).leds;
        expect(paints(model)).toEqual(paints("C4-KC120277"));
        expect(paints(model).length).toBeGreaterThan(0);
    });
});

describe("hearing the device (ADR 0005)", () => {
    it("on boot or reload, says whether the device has a Control4 events entity", () => {
        expect([c4Device().on(boot()).hears, c4Device().on(reload()).hears, c4Device({eventsEntity: false}).on(reload()).hears]).toEqual([true, true, false]);
    });

    it("hears it only by an events entity that has the single-tap command among its event types", () => {
        expect(c4Device({eventsEntity: ["remote_button_long_press"]}).on(boot()).hears).toBe(false);
        expect(c4Device({eventsEntity: ["remote_button_short_press"]}).on(boot()).hears).toBe(true);
    });

    it.each(["C4-FS1-Z", "C4-4SF120", "LOZ-5S1-W", "LOZ-5D1-W", "C4-V-ROSW120"])("a %s is checked too, though it has no LEDs to paint", (model) => {
        const r = c4Device({model, buttons: {1: {targets: ["light.hall"]}}}).on(boot());
        expect([r.hears, r.leds]).toEqual([true, []]);
        expect(c4Device({model, eventsEntity: false}).on(reload()).hears).toBe(false);
    });

    it("a device with no events entity starts no run on its button events", () => {
        expect(c4Device({eventsEntity: false, buttons: {1: {targets: ["light.hall"]}}}).runs(knownTap(1))).toEqual([]);
    });

    it("the clock starts the runs Home Assistant's time triggers would: at Night start, its own and the LED re-check", () => {
        const kp = c4Device({buttons: {1: {targets: ["light.hall"]}}});
        expect(kp.runs(clock("21:00:00")).map((r) => [r.trigger, r.passes])).toEqual([
            ["led", true],
            ["led", true],
        ]);
        // The LED re-check: every hour by default, or every 30 minutes.
        const at = (time: string, k = kp) => k.runs(clock(time)).length;
        expect([at("13:00:00"), at("13:00:01"), at("12:30:00"), at("12:05:00"), at("21:02:00")]).toEqual([1, 0, 0, 0, 0]);
        const halfHourly = c4Device({buttons: {1: {targets: ["light.hall"]}}, inputs: {led_resync: "/30"}});
        expect([at("12:30:00", halfHourly), at("13:00:00", halfHourly), at("12:05:00", halfHourly)]).toEqual([1, 1, 0]);
    });

    it("an LED run that is no boot or reload says nothing about it", () => {
        const reaction = c4Device({buttons: {1: {targets: ["light.hall"]}}}).on(clock("13:00:00"));
        expect(reaction.runs).toHaveLength(1);
        expect(reaction.hears).toBeUndefined();
    });
});

describe("a template that fails", () => {
    it("fails the happening loudly, as Home Assistant aborts the run", () => {
        const kp = c4Device({inputs: {led_on_brightness: "bright"}, buttons: {1: {targets: ["light.hall"]}}});
        expect(() => kp.on(change("light.hall", 200))).toThrow(C4TemplateError);
        expect(() => kp.on(change("light.hall", 200))).toThrow(/led step calls: .*'bright'/);
    });
});

describe("Home Assistant's typing of rendered variables", () => {
    const btnAction = (action: unknown[]) =>
        (c4Device({buttons: {1: {targets: ["light.hall"], action}}}).runs(knownTap(1))[0].variables.btn as {action: unknown}).action;

    it("gives back a Tap action's text as written, quotes and backslashes included", () => {
        const action = [{action: "notify.notify", data: {message: `it's a "quoted" \\ path`}}];
        expect(btnAction(action)).toEqual(action);
    });

    it("gives back line breaks, tabs and other control characters in a Tap action's text", () => {
        const action = [{action: "notify.notify", data: {message: "line 1\r\nline 2\tend\u0007"}}];
        expect(btnAction(action)).toEqual(action);
    });

    it("leaves text with no template in it as it is: not typed, not trimmed", () => {
        const action = [{action: "light.turn_on", data: {brightness: "50", flash: "True", name: "  padded  "}}];
        expect(btnAction(action)).toEqual(action);
    });
});

describe("a run read in the domain's words (src/model/c4-device-run.ts)", () => {
    it("refuses a passing run whose variables say two things at once, or nothing", () => {
        expect(() => readRun({tid: "known", bi: 0, is_tap: true, early: true}, true)).toThrow(/tap and early commit/);
        expect(() => readRun({tid: "known", bi: 0}, true)).toThrow(/nothing to do/);
    });

    it("reads a run whose condition failed as doing nothing, whatever its variables say", () => {
        expect(readRun({tid: "known", bi: 0, is_tap: true, early: true}, false)).toMatchObject({does: "nothing", button: 1});
    });
});

describe("a device set up", () => {
    it("refuses an input the blueprint does not declare", () => {
        expect(() => c4Device({inputs: {tap_responce: "fast"}})).toThrow(/tap_responce/);
        expect(() => c4Device({buttons: {1: {target: ["light.a"]} as never}})).toThrow(/b1_target/);
    });

    it("refuses to pick the device: it is always the one set up", () => {
        expect(() => c4Device({inputs: {c4_device: "another"}})).toThrow(/c4_device/);
    });

    it("refuses a button input given both under buttons and by its blueprint name", () => {
        expect(() => c4Device({buttons: {1: {targets: ["light.a"]}}, inputs: {b1_targets: ["light.b"]}})).toThrow(/b1_targets/);
    });

    it("refuses a time that is not HH:MM:SS, as now() would never show it", () => {
        expect(() => c4Device({time: "7:30:00"})).toThrow(/7:30:00/);
        expect(() => c4Device().on(clock("25:00:00"))).toThrow(/25:00:00/);
    });
});

describe("the template engine standing in for Home Assistant's", () => {
    it("renders every Jinja construct c4_device relies on as HA 2026.10.4 rendered it", () => {
        // tools/ha-validate-blueprints.mjs renders the same template on a live HA, by hand. The Smooth
        // hold's fields (from z2m-Up_1/a.B, its base topic read back from character codes) were added
        // later, as HA 2026.11.3 rendered them.
        const probe = fs.readFileSync(path.join(FIXTURES, "jinja-conformance.jinja"), "utf8");
        const ha = fs.readFileSync(path.join(FIXTURES, "jinja-conformance.expected"), "utf8");
        expect(renderTemplate(probe).trim()).toBe(ha.trim());
    });

    it("reads a number as Python's int and float do: ASCII and Unicode spaces around it, not U+001C-U+001F or a byte order mark", () => {
        // As HA 2026.10.4 rendered the same values: [0, 0, 0, 5, 5, 0, 2.5, 0, 2.5, 7].
        const v = ["5\u001f", "\u001c5", "5﻿", "5\u0085", " 5\t", "5.5\u001f", "2.5\u0085", "2.5﻿", "2.5　", "7 "];
        const filters = ["int", "int", "int", "int", "int", "int", "float", "float", "float", "int"];
        const source = `[${filters.map((f, i) => `v[${i}] | ${f}(0)`).join(", ")}]`;
        expect(renderTemplate(`{{ ${source} }}`, {v})).toBe("[0, 0, 0, 5, 5, 0, 2.5, 0, 2.5, 7]");
    });
});

// Tap goes to full: a tap brings lights to 100 %, and a Toggle short of it goes up before it goes off.
describe("Tap goes to full", () => {
    const A = "light.den_a";
    const B = "light.den_b";
    const SW = "switch.den_lamp";
    const NIGHT = "input_boolean.night_mode";
    const kp = (
        states: Record<string, StateSpec>,
        {mode = "toggle", full = true, inputs = {}, double}: {mode?: string; full?: boolean; inputs?: Record<string, unknown>; double?: unknown[]} = {},
    ) =>
        c4Device({
            buttons: {1: {targets: [A, B], mode, ...(double ? {double} : {})}},
            inputs: {...(full ? {tap_full: true} : {}), ...inputs},
            states,
        });
    const tapOf = (k: ReturnType<typeof kp>) => {
        const r = k.on(knownTap(1));
        expect(r.does).toBe("tap");
        return r.tap;
    };
    const up = (pct: number, entities = [A, B]) => [{action: "light.turn_on", entities, data: {brightness_pct: pct}}];
    const off = [{action: "homeassistant.turn_off", entities: [A, B], data: {}}];

    it("is off by default: a Toggle tap on dimmed lights turns them off, and from off they come on at their last brightness", () => {
        expect(tapOf(kp({[A]: 128, [B]: "off"}, {full: false}))).toEqual(off);
        expect(tapOf(kp({[A]: "off", [B]: "off"}, {full: false}))).toEqual([{action: "homeassistant.turn_on", entities: [A, B], data: {}}]);
    });

    it("from off, a Toggle tap brings every light on at 100 %", () => {
        expect(tapOf(kp({[A]: "off", [B]: "off"}))).toEqual(up(100));
    });

    it("a Toggle tap on a light that is on but below 100 % brings them all up to it, not off", () => {
        expect(tapOf(kp({[A]: 128, [B]: "off"}))).toEqual(up(100));
        expect(tapOf(kp({[A]: 255, [B]: 40}))).toEqual(up(100));
    });

    it("at 100 % the tap turns them off; a light within 3 points of full counts as full", () => {
        expect(tapOf(kp({[A]: 255, [B]: 255}))).toEqual(off);
        expect(tapOf(kp({[A]: 252, [B]: "off"}))).toEqual(off);
        expect(tapOf(kp({[A]: 251, [B]: "off"}))).toEqual(up(100));
    });

    it("an on/off light, with no brightness, counts as full", () => {
        expect(tapOf(kp({[A]: {state: "on"}, [B]: "off"}))).toEqual(off);
    });

    it("turns a switch among the targets on with the lights", () => {
        const k = c4Device({buttons: {1: {targets: [A, SW]}}, inputs: {tap_full: true}, states: {[A]: 100, [SW]: "off"}});
        expect(k.on(knownTap(1)).tap).toEqual([...up(100, [A]), {action: "homeassistant.turn_on", entities: [SW], data: {}}]);
    });

    it("Room master comes on at 100 %, and still turns the room off while anything is on", () => {
        expect(tapOf(kp({[A]: "off", [B]: "off"}, {mode: "room_master"}))).toEqual(up(100));
        expect(tapOf(kp({[A]: 128, [B]: "off"}, {mode: "room_master"}))).toEqual(off);
    });

    it("On brings them to 100 % on every tap; Off and Room off are as before", () => {
        expect(tapOf(kp({[A]: 128, [B]: "off"}, {mode: "on"}))).toEqual(up(100));
        expect(tapOf(kp({[A]: 128, [B]: "off"}, {mode: "off"}))).toEqual(off);
    });

    it("takes the place of the Day level", () => {
        expect(tapOf(kp({[A]: "off", [B]: "off"}, {inputs: {night_dim_day_level: 60}}))).toEqual(up(100));
        expect(tapOf(kp({[A]: "off", [B]: "off"}, {full: false, inputs: {night_dim_day_level: 60}}))).toEqual(up(60));
    });

    it("while Night dim is on, the night level stands for full", () => {
        const night = {night_dim_when: NIGHT, night_dim_level: 10};
        expect(tapOf(kp({[A]: "off", [B]: "off", [NIGHT]: "on"}, {inputs: night}))).toEqual(up(10));
        expect(tapOf(kp({[A]: 13, [B]: "off", [NIGHT]: "on"}, {inputs: night}))).toEqual(up(10));
        expect(tapOf(kp({[A]: 26, [B]: "off", [NIGHT]: "on"}, {inputs: night}))).toEqual(off);
    });

    it("an early commit on a Toggle short of full is toward ON, so it runs at once; at full it waits, as before", () => {
        const early = (states: Record<string, StateSpec>, full = true) => {
            const r = kp(states, {full, double: anyAction}).on(knownTap(1));
            expect(r.does).toBe("early commit");
            return r.towardOn;
        };
        expect(early({[A]: 128, [B]: "off"})).toBe(true);
        expect(early({[A]: 255, [B]: "off"})).toBe(false);
        expect(early({[A]: 128, [B]: "off"}, false)).toBe(false);
        expect(early({[A]: "off", [B]: "off"})).toBe(true);
    });
});
