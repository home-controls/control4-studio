/**
 * What the editor knows about each Control4 model c4_device takes: what it is, what each of its buttons is called on
 * the device, and whether c4_device drives its LEDs. The button names follow the blueprint's section names
 * ("Button 1 (top paddle; fan top; outlet 1)") and control4-z2m's button maps (src/core/constants.ts there).
 */

/** How the editor draws a model. */
export type DeviceKind = "paddle" | "keypad" | "fan" | "outlet";

/** One model. */
export interface Profile {
    model: string;
    /** What the model is, in a few words. */
    name: string;
    kind: DeviceKind;
    /** Its buttons' names, Button 1 first; a KC120277's depend on its keycaps (keypadButtons). */
    buttons: string[];
    /** Whether c4_device drives its LEDs. */
    leds: boolean;
}

const PADDLE = ["Top", "Bottom"];

/** Every model c4_device's device picker offers, by model_id. */
export const PROFILES: Readonly<Record<string, Profile>> = {
    "C4-DIM1-Z": {model: "C4-DIM1-Z", name: "In-wall dimmer", kind: "paddle", buttons: PADDLE, leds: true},
    "C4-APD120": {model: "C4-APD120", name: "Adaptive phase dimmer", kind: "paddle", buttons: PADDLE, leds: true},
    "C4-SW120277": {model: "C4-SW120277", name: "Switch", kind: "paddle", buttons: PADDLE, leds: true},
    "C4-FS1-Z": {model: "C4-FS1-Z", name: "Fireplace switch", kind: "paddle", buttons: PADDLE, leds: false},
    "C4-KP3-Z": {model: "C4-KP3-Z", name: "3-button keypad", kind: "keypad", buttons: ["Button 1", "Button 2", "Button 3"], leds: true},
    "C4-KP6-Z": {
        model: "C4-KP6-Z",
        name: "6-button keypad",
        kind: "keypad",
        buttons: ["Button 1", "Button 2", "Button 3", "Button 4", "Button 5", "Button 6"],
        leds: true,
    },
    "C4-KC120277": {model: "C4-KC120277", name: "Configurable keypad", kind: "keypad", buttons: ["Button 1", "Button 2", "Button 3"], leds: true},
    "C4-4SF120": {
        model: "C4-4SF120",
        name: "Fan controller",
        kind: "fan",
        buttons: ["Top", "High", "Medium high", "Medium low", "Low", "Off"],
        leds: false,
    },
    "LOZ-5S1-W": {model: "LOZ-5S1-W", name: "Switched outlet", kind: "outlet", buttons: ["Outlet 1", "Outlet 2"], leds: false},
};

/** The profile of a model_id, or undefined for a model c4_device doesn't take. */
export function profileOf(modelId: string | null | undefined): Profile | undefined {
    return modelId ? PROFILES[modelId] : undefined;
}

/**
 * A keypad's buttons as the editor draws them. A KC120277's keycaps are set by its `button_layout` option in
 * Zigbee2MQTT, which Home Assistant doesn't see; until the editor reads it, a KC120277 shows the buttons its
 * automation uses (at least the three of the default `pairs` numbering).
 */
export function keypadButtons(profile: Profile, usedButtons: number[]): string[] {
    if (profile.model !== "C4-KC120277") return profile.buttons;
    const n = Math.min(6, Math.max(3, ...usedButtons));
    return Array.from({length: n}, (_, i) => `Button ${i + 1}`);
}

/** The LED colours c4_device offers, by the name its inputs use, as the extension sends them (PALETTE_HEX there). */
export const PALETTE: Readonly<Record<string, string>> = {
    Off: "#000000",
    White: "#ffffff",
    "Warm White": "#ff8f3f",
    Red: "#ff0000",
    Orange: "#ff5a00",
    Amber: "#ffbf00",
    Yellow: "#ffff00",
    Lime: "#80ff00",
    Green: "#00ff00",
    Teal: "#00ff80",
    Cyan: "#00ffff",
    Blue: "#0000ff",
    Purple: "#8000ff",
    Magenta: "#ff00ff",
    Pink: "#ff2080",
};
