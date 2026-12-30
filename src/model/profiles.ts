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
    /** Its buttons' names, Button 1 first; a KC120277's or KD120's depend on its keycaps (keypadButtons). */
    buttons: string[];
    /** Whether c4_device drives its LEDs. */
    leds: boolean;
}

const PADDLE = ["Top", "Bottom"];

/**
 * Every model c4_device's device picker offers, by model_id. The FPD120 is taken as the APD120 control4-z2m runs it as;
 * the LOZ-5D1-W as the LOZ-5S1-W, its outlets lights; the V-ROSW120 as an outlet with one button and no LEDs. The KD120
 * (a KD277 and a KD240 report as one) is a KC120277's keypad on an APD120's load.
 */
export const PROFILES: Readonly<Record<string, Profile>> = {
    "C4-DIM1-Z": {model: "C4-DIM1-Z", name: "In-wall dimmer", kind: "paddle", buttons: PADDLE, leds: true},
    "C4-APD120": {model: "C4-APD120", name: "Adaptive phase dimmer", kind: "paddle", buttons: PADDLE, leds: true},
    "C4-FPD120": {model: "C4-FPD120", name: "Forward phase dimmer", kind: "paddle", buttons: PADDLE, leds: true},
    "C4-SW120277": {model: "C4-SW120277", name: "Switch", kind: "paddle", buttons: PADDLE, leds: true},
    "C4-FS1-Z": {model: "C4-FS1-Z", name: "Fireplace switch", kind: "paddle", buttons: PADDLE, leds: false},
    "C4-KP2-Z": {model: "C4-KP2-Z", name: "2-button keypad", kind: "keypad", buttons: ["Button 1", "Button 2"], leds: true},
    "C4-KP3-Z": {model: "C4-KP3-Z", name: "3-button keypad", kind: "keypad", buttons: ["Button 1", "Button 2", "Button 3"], leds: true},
    "C4-KP6-Z": {
        model: "C4-KP6-Z",
        name: "6-button keypad",
        kind: "keypad",
        buttons: ["Button 1", "Button 2", "Button 3", "Button 4", "Button 5", "Button 6"],
        leds: true,
    },
    "C4-KC120277": {model: "C4-KC120277", name: "Configurable keypad", kind: "keypad", buttons: ["Button 1", "Button 2", "Button 3"], leds: true},
    "C4-KD120": {model: "C4-KD120", name: "Keypad dimmer", kind: "keypad", buttons: ["Button 1", "Button 2", "Button 3"], leds: true},
    "C4-4SF120": {
        model: "C4-4SF120",
        name: "Fan controller",
        kind: "fan",
        buttons: ["Top", "High", "Medium high", "Medium low", "Low", "Off"],
        leds: false,
    },
    "LOZ-5S1-W": {model: "LOZ-5S1-W", name: "Switched outlet", kind: "outlet", buttons: ["Outlet 1", "Outlet 2"], leds: false},
    "LOZ-5D1-W": {model: "LOZ-5D1-W", name: "Dimmable outlet", kind: "outlet", buttons: ["Outlet 1", "Outlet 2"], leds: false},
    "C4-V-ROSW120": {model: "C4-V-ROSW120", name: "Switched receptacle", kind: "outlet", buttons: ["Button"], leds: false},
};

/**
 * The models whose own load c4_device's "Keep its own load on" keeps on, for the smart bulbs (or fan) it powers: the
 * dimmers' light and the switch's relay, while no button of the device drives them.
 */
export const KEEPS_OWN_LOAD: ReadonlySet<string> = new Set(["C4-DIM1-Z", "C4-APD120", "C4-FPD120", "C4-SW120277", "C4-KD120"]);

/**
 * The models whose own Default On Brightness c4_device's Night dim sets, while a button drives the load: the dimmers.
 */
export const SETS_OWN_ON_LEVEL: ReadonlySet<string> = new Set(["C4-DIM1-Z", "C4-APD120", "C4-FPD120", "C4-KD120"]);

/**
 * The models whose paddle halves each follow their own button behaviour select (event_only, load_on, load_off, toggle,
 * momentary): the APD120, the FPD120 and the SW120277.
 */
export const HALVES_HAVE_BEHAVIOUR: ReadonlySet<string> = new Set(["C4-APD120", "C4-FPD120", "C4-SW120277"]);

/**
 * The keypads with a load of their own, whose buttons each follow a button behaviour select, one per position from the
 * top (button_position_1_behaviour; factory toggle): the KD120.
 */
export const POSITIONS_HAVE_BEHAVIOUR: ReadonlySet<string> = new Set(["C4-KD120"]);

/**
 * The models whose buttons are a kit of keycaps, set by their `button_layout` and `button_numbering` options in
 * Zigbee2MQTT (keycaps.ts), with a backlight behind the engraving: the KC120277 and the KD120.
 */
export const HAS_KEYCAPS: ReadonlySet<string> = new Set(["C4-KC120277", "C4-KD120"]);

/** The profile of a model_id, or undefined for a model c4_device doesn't take. */
export function profileOf(modelId: string | null | undefined): Profile | undefined {
    return modelId ? PROFILES[modelId] : undefined;
}

/**
 * A keypad's buttons as the editor draws them. A KC120277's or KD120's keycaps are set by its `button_layout` option
 * in Zigbee2MQTT, which Home Assistant doesn't see; until the editor reads it, it shows the buttons its automation uses (at least the three of the default `pairs` numbering).
 */
export function keypadButtons(profile: Profile, usedButtons: number[]): string[] {
    if (!HAS_KEYCAPS.has(profile.model)) return profile.buttons;
    const n = Math.min(6, Math.max(3, ...usedButtons));
    return Array.from({length: n}, (_, i) => `Button ${i + 1}`);
}

/** A remote c4_remote takes, by the model_id Home Assistant shows. */
export type RemoteModel = "C4-SR250B" | "C4-SR260";

/** One key of a remote. */
export interface RemoteKey {
    /** c4_remote's name for it: its inputs are `<key>_command` and `<key>_action`. */
    key: string;
    /** What the key is called on this remote. */
    label: string;
    /** The remote's own name for it (control4-z2m's button), where it differs from c4_remote's. */
    button?: string;
}

/** A remote c4_remote takes. */
export interface RemoteProfile {
    model: RemoteModel;
    /** What it is, in a few words. */
    name: string;
    kind: "remote";
    /** Its keys, row by row from the top (under the screen), left to right: what the drawing lays out. */
    rows: readonly (readonly RemoteKey[])[];
    /** Whether its text colour can be set: an SR260's can, an SR250's can't. */
    textColour: boolean;
}

const k = (key: string, label: string, button?: string): RemoteKey => (button ? {key, label, button} : {key, label});

/** A remote's rows of keys: an SR260 has I, II and III, and its own names for Reverse, Forward and Mute. */
function remoteRows(sr260: boolean): RemoteKey[][] {
    return [
        [k("room_off", "Room Off"), k("watch", "Watch"), k("control4", "Control4"), k("listen", "Listen"), k("list", "List")],
        ...(sr260 ? [[k("i", "I"), k("ii", "II"), k("iii", "III")]] : []),
        [k("guide", "Guide"), k("page_up", "Page Up"), k("page_down", "Page Down"), k("prev", "Prev")],
        [k("volume_up", "Vol +"), k("up", "Up"), k("channel_up", "Ch +")],
        [k("left", "Left"), k("select", "OK"), k("right", "Right")],
        [k("volume_down", "Vol −"), k("down", "Down"), k("channel_down", "Ch −")],
        [sr260 ? k("mute", "Mute", "volume_mute") : k("mute", "Mute"), k("info", "Info"), k("menu", "Menu"), k("cancel", "Cancel")],
        [
            sr260 ? k("rewind", "Reverse", "reverse") : k("rewind", "Rewind"),
            k("dvr", "DVR"),
            sr260 ? k("fast_forward", "Forward", "forward") : k("fast_forward", "Fast Forward"),
        ],
        [k("skip_back", "Skip Back"), k("play", "Play"), k("skip_forward", "Skip Forward")],
        [k("record", "Record"), k("pause", "Pause"), k("stop", "Stop")],
        [k("red", "Red"), k("green", "Green"), k("yellow", "Yellow"), k("blue", "Blue")],
        [k("digit_1", "1"), k("digit_2", "2"), k("digit_3", "3")],
        [k("digit_4", "4"), k("digit_5", "5"), k("digit_6", "6")],
        [k("digit_7", "7"), k("digit_8", "8"), k("digit_9", "9")],
        [k("star", "*"), k("digit_0", "0"), k("hash", "#")],
    ];
}

/**
 * The remotes c4_remote's picker offers, by model_id. The SR260's rows follow its key codes, which run in reading order
 * (control4-z2m's SR260_BUTTONS, 0x00-0x31); where one row ends and the next starts is inferred, and is checked
 * against a real SR260 when it is drawn. The SR250's layout is taken to be the SR260's without I, II and III: its key
 * codes don't follow its layout, and no SR250 has been checked.
 */
export const REMOTE_PROFILES: Readonly<Record<RemoteModel, RemoteProfile>> = {
    "C4-SR250B": {model: "C4-SR250B", name: "SR250 remote", kind: "remote", rows: remoteRows(false), textColour: false},
    "C4-SR260": {model: "C4-SR260", name: "SR260 remote", kind: "remote", rows: remoteRows(true), textColour: true},
};

/** The profile of a remote's model_id, or undefined for a model c4_remote doesn't take. */
export function remoteProfileOf(modelId: string | null | undefined): RemoteProfile | undefined {
    return modelId && modelId in REMOTE_PROFILES ? REMOTE_PROFILES[modelId as RemoteModel] : undefined;
}

/** A remote's keys, in its rows' order. */
export function remoteKeys(profile: RemoteProfile): RemoteKey[] {
    return profile.rows.flat();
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

/** A drawn LED's colour as hex: a name from the palette, or the hex value an LED alert gives. */
export const ledHex = (colour: string): string => (colour.startsWith("#") ? colour : (PALETTE[colour] ?? "#000000"));
