// What a device's buttons control and whether it is on now (src/model/live-state.ts), what the drawings show for it
// (src/model/preview.ts), and the night colours that follow the day ones (src/model/led-preview.ts).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {readCatalogue} from "../src/model/catalogue";
import {readConfig, setScene} from "../src/model/device-config";
import {type EntityState, ledLook, SAME_AS_DAY} from "../src/model/led-preview";
import {buttonLoad, deviceLoad, loadState, namesText, tapText, usesOwnLoad} from "../src/model/live-state";
import {captionOf, drawnButtons} from "../src/model/preview";
import {PROFILES} from "../src/model/profiles";

const ROOT = path.resolve(__dirname, "..");
const catalogue = readCatalogue(fs.readFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), "utf8"));
const DEVICE = "0123456789abcdef0123456789abcdef";
const nameOf = (e: string) => ({"light.kitchen": "Kitchen", "light.hall": "Hall", "light.porch": "Porch"})[e] ?? e;
const STATES: Record<string, EntityState> = {
    "light.kitchen": {state: "on", attributes: {brightness: 115}},
    "light.hall": {state: "off"},
    "light.porch": {state: "unavailable"},
};

describe("what a button controls, now", () => {
    it("says a single light's state and level", () => {
        expect(loadState(["light.kitchen"], STATES)).toMatchObject({on: 1, total: 1, level: 45, text: "On · 45%"});
        expect(loadState(["light.hall"], STATES)).toMatchObject({on: 0, text: "Off"});
        expect(loadState(["light.porch"], STATES)).toMatchObject({unavailable: 1, text: "Unavailable"});
        expect(loadState(["light.gone"], STATES)?.text).toBe("Unavailable");
    });

    it("counts several, and has nothing to say for none", () => {
        expect(loadState(["light.kitchen", "light.hall"], STATES)?.text).toBe("1 of 2 on");
        expect(loadState(["light.hall", "light.porch"], STATES)?.text).toBe("All off");
        expect(loadState(["light.kitchen", "light.kitchen"], STATES)?.text).toBe("All on");
        expect(loadState([], STATES)).toBeNull();
    });

    it("says which loads “1 of 2 on” means: each one named, with what it is doing", () => {
        expect(loadState(["light.kitchen", "light.hall", "light.porch"], STATES, nameOf)?.parts).toEqual([
            {name: "Kitchen", on: true, text: "On · 45%"},
            {name: "Hall", on: false, text: "Off"},
            {name: "Porch", on: false, text: "Unavailable"},
        ]);
        const outlet = readConfig({c4_device: DEVICE}, catalogue);
        expect(deviceLoad(outlet, STATES, nameOf, [["light.kitchen"], ["light.hall"]])?.parts.map((p) => `${p.name}: ${p.text}`)).toEqual([
            "Kitchen: On · 45%",
            "Hall: Off",
        ]);
    });

    it("reads a Scene's lights, and every button's targets for the Room modes", () => {
        const config = readConfig(
            {c4_device: DEVICE, b1_targets: ["light.kitchen"], b2_targets: ["light.hall"], b3_mode: "room_off", room_extra: ["light.porch"]},
            catalogue,
        );
        expect(buttonLoad(config.buttons[2], config, STATES)).toMatchObject({on: 1, total: 3, unavailable: 1, text: "1 of 3 on"});
        const scene = setScene(config, 4, [
            {entity: "light.hall", state: "on", brightness_pct: 30},
            {entity: "light.kitchen", state: "off"},
        ]);
        expect(buttonLoad(scene.buttons[3], scene, STATES)?.total).toBe(2);
    });

    it("says what a tap does in plain words", () => {
        const config = readConfig(
            {
                c4_device: DEVICE,
                b1_targets: ["light.kitchen"],
                b2_targets: ["light.kitchen", "light.hall", "light.porch"],
                b2_mode: "brighten",
                b3_mode: "room_master",
                b5_action: [{action: "script.turn_on", target: {entity_id: "script.movie"}}],
            },
            catalogue,
        );
        expect(config.buttons.map((b) => tapText(b, nameOf))).toEqual([
            "Toggles Kitchen",
            "Brightens Kitchen + 2 more",
            "Room master: off, or all on",
            "Not set up",
            "Runs its own tap action",
            "Not set up",
        ]);
        expect(namesText(["Kitchen", "Hall"])).toBe("Kitchen and Hall");
    });

    it("says “not set up” only when nothing is set, and that a paddle half without Targets drives only its own load", () => {
        const config = readConfig({c4_device: DEVICE, b1_mode: "on", b1_hold: true, b1_watch: ["light.kitchen"]}, catalogue);
        const [watching, blank] = config.buttons;
        expect(tapText(watching, nameOf, "keypad")).toBe("No Targets");
        expect(tapText(blank, nameOf, "keypad")).toBe("Not set up");
        expect(tapText(watching, nameOf, "paddle")).toBe("Its own load only (no Targets)");
        expect(tapText(blank, nameOf, "paddle")).toBe("Its own load only (no Targets)");
    });

    it("sums up a device for the list, naming its one load", () => {
        const one = readConfig({c4_device: DEVICE, b1_targets: ["light.kitchen"], b2_targets: ["light.kitchen"]}, catalogue);
        expect(deviceLoad(one, STATES, nameOf)).toMatchObject({text: "On · 45%", name: "Kitchen"});
        const two = readConfig({c4_device: DEVICE, b1_targets: ["light.kitchen"], b2_targets: ["light.hall"], b3_mode: "room_off"}, catalogue);
        expect(deviceLoad(two, STATES, nameOf)?.text).toBe("1 of 2 on");
        expect(deviceLoad(readConfig({c4_device: DEVICE}, catalogue), STATES, nameOf)).toBeNull();
    });

    it("counts a paddle half's own load where its setting says it drives it, beside its Targets", () => {
        const paddle = PROFILES["C4-DIM1-Z"];
        const own = [["light.kitchen"], ["light.kitchen"]];
        const config = readConfig({c4_device: DEVICE, b1_targets: ["light.hall"]}, catalogue);
        const drawn = drawnButtons({profile: paddle, labels: paddle.buttons, config, states: STATES, night: false, nameOf, own, paddle: [true, true]});
        expect(drawn.map((x) => [x.does, x.load?.text])).toEqual([
            ["Toggles Hall, and its own load", "1 of 2 on"],
            ["Its own load: Kitchen", "On · 45%"],
        ]);
        expect(deviceLoad(config, STATES, nameOf, own)?.text).toBe("1 of 2 on");
    });

    it("leaves out the own load of a half that doesn't drive it: a pseudo 3-way's far end or a keypad", () => {
        const paddle = PROFILES["C4-DIM1-Z"];
        // local control off: the server resolves no own load; the top half works the hall light another switch drives
        const config = readConfig({c4_device: DEVICE, b1_targets: ["light.hall"]}, catalogue);
        const drawn = drawnButtons({
            profile: paddle,
            labels: paddle.buttons,
            config,
            states: STATES,
            night: false,
            nameOf,
            own: [[], []],
            paddle: [false, false],
        });
        expect(drawn.map((x) => [x.does, x.load?.text ?? null])).toEqual([
            ["Toggles Hall", "Off"],
            ["Not set up", null],
        ]);
        expect(deviceLoad(config, STATES, nameOf, [[], []])).toMatchObject({text: "Off", name: "Hall", total: 1});
    });

    it("with no setting to read, counts the own load only while no button has Targets", () => {
        expect(usesOwnLoad(readConfig({c4_device: DEVICE}, catalogue))).toBe(true);
        expect(usesOwnLoad(readConfig({c4_device: DEVICE, b1_targets: ["light.hall"]}, catalogue))).toBe(false);
        expect(usesOwnLoad(readConfig({c4_device: DEVICE, room_extra: ["light.porch"]}, catalogue))).toBe(false);
        const paddle = PROFILES["C4-DIM1-Z"];
        const blank = readConfig({c4_device: DEVICE}, catalogue);
        const drawn = drawnButtons({
            profile: paddle,
            labels: paddle.buttons,
            config: blank,
            states: STATES,
            night: false,
            nameOf,
            own: [[], []],
            paddle: [null, null],
        });
        expect(drawn[0].does).toBe("Its own load only (no Targets)");
    });
});

describe("the drawing's buttons", () => {
    const config = readConfig({c4_device: DEVICE, b1_targets: ["light.kitchen"], b2_mode: "room_off"}, catalogue);

    it("engrave a keypad's key with the text set in Studio, else with what it does", () => {
        const kp = PROFILES["C4-KP3-Z"];
        const drawn = drawnButtons({profile: kp, labels: kp.buttons, config, states: STATES, night: false, nameOf, engravings: {"1": "Island"}});
        expect(drawn.map((b) => b.caption)).toEqual(["Island", "Room off", ""]);
        expect(drawn[0]).toMatchObject({engraved: true, does: "Toggles Kitchen", load: {text: "On · 45%"}});
        expect(drawn[1].engraved).toBeUndefined();
    });

    it("leave a paddle's halves unengraved: they carry no text", () => {
        const paddle = PROFILES["C4-DIM1-Z"];
        expect(captionOf(paddle, config.buttons[0], "Top", nameOf, "Island")).toBe("Top");
    });
});

describe("the night colours", () => {
    it("show the day colour while they are “same as day”, their default", () => {
        const config = readConfig({c4_device: DEVICE, b1_targets: ["light.kitchen"], b1_on: "Green", night_enabled: true}, catalogue);
        const b = config.buttons[0];
        expect(b.nightOn).toBe(SAME_AS_DAY);
        expect(ledLook(b, config, STATES, true).colour).toBe("Green");
        expect(ledLook({...b, nightOn: "Red"}, config, STATES, true).colour).toBe("Red");
    });
});
