/**
 * A wall device's own settings: the config entities Zigbee2MQTT exposes for it in Home Assistant ("Paddle controls
 * local load", each half's button behaviour, Default On, minimum and maximum brightness, fades and ramps, LED modes and
 * colours, multi-tap timing). They live on the device, not in an automation, so Studio sets each one the moment it
 * changes, through Home Assistant, as its device page does: no Save.
 *
 * They are grouped and ordered from their Zigbee2MQTT property names, so a setting Zigbee2MQTT adds shows up with no
 * change here (under Other when no group's words match it). A few are written by c4_device itself, when one of its
 * inputs says so: those are marked, since a change made here lasts only until the automation writes it again.
 */

/** The entity domains a setting is in, and what sets each. */
export type SettingKind = "switch" | "select" | "number";

export type SettingGroup = "paddle" | "dimming" | "leds" | "timing" | "other";

/** The groups, in the order the page shows them. */
export const SETTING_GROUPS: readonly {key: SettingGroup; name: string}[] = [
    {key: "paddle", name: "Paddle and load"},
    {key: "dimming", name: "Dimming"},
    {key: "leds", name: "LEDs"},
    {key: "timing", name: "Timing"},
    {key: "other", name: "Other"},
];

/** One of a device's own settings, as the page draws it. */
export interface DeviceSetting {
    entity: string;
    /** Its Zigbee2MQTT property (`default_on_brightness`, `top_button_behaviour`), from its unique id; else its object id. */
    key: string;
    kind: SettingKind;
    /** What it is called: Home Assistant's name for it ("Turn-on fade"), without the device's name. */
    name: string;
    group: SettingGroup;
    /** Its state as Home Assistant has it ("on", "load_on", "0.5"); null while it is unavailable or unknown. */
    state: string | null;
    /** A number's range, step and unit. */
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
    /** A select's options. */
    options?: string[];
    /** What in c4_device writes it, in plain words; undefined when nothing does. */
    setBy?: string;
}

/** The words that put a setting in a group, by its key; the first group that matches wins (LEDs before Dimming). */
const GROUP_RULES: readonly [SettingGroup, RegExp][] = [
    ["paddle", /local_control|button_behaviou?r|button_position_\d+_behaviou?r/],
    ["leds", /(^|_)(led|backlight)(_|$)|^button_\d+_(idle|pressed)_colou?r$/],
    ["timing", /multi_?click|multi_?tap|_tap_|click_time|press_time/],
    ["dimming", /brightness|transition|ramp|fade|cold_start|level/],
];

/** The group a setting's key puts it in. */
export function settingGroupOf(key: string): SettingGroup {
    return GROUP_RULES.find(([, re]) => re.test(key))?.[0] ?? "other";
}

/** Each group's settings in the order a person thinks of them; one no pattern matches comes after, by its key. */
const ORDER: Readonly<Record<SettingGroup, readonly RegExp[]>> = {
    paddle: [/local_control/, /^top_/, /^bottom_/, /button_position/],
    dimming: [
        /default_on/,
        /min_brightness/,
        /max_brightness/,
        /^on_transition/,
        /^off_transition/,
        /ramp_up/,
        /ramp_down/,
        /cold_start_level/,
        /cold_start_time/,
    ],
    // the LEDs' shared settings first; then each LED, top before bottom, 1 before 2
    leds: [/^led_brightness/, /^led_transition/, /^backlight_colou?r/, /^backlight_brightness/],
    timing: [],
    other: [],
};

/** An LED's slot (top 0, bottom 1, LED or button n at n + 1) and the part of it (mode, lit colour, idle colour, ...). */
function ledSlot(key: string): [number, number] | undefined {
    const m = /^(?:led|button)_(top|bottom|\d+)_(.+)$/.exec(key);
    if (!m) return undefined;
    const slot = m[1] === "top" ? 0 : m[1] === "bottom" ? 1 : Number(m[1]) + 1;
    const parts = [/mode/, /on_colou?r|idle_colou?r/, /off_colou?r|pressed_colou?r/];
    const part = parts.findIndex((re) => re.test(m[2]));
    return [slot, part === -1 ? parts.length : part];
}

/** Settings in the page's order: by group, then as ORDER puts them, then each LED's together, then by key. */
export function sortSettings<T extends Pick<DeviceSetting, "key" | "group">>(list: readonly T[]): T[] {
    const groupIndex = (s: T) => SETTING_GROUPS.findIndex((g) => g.key === s.group);
    const rank = (s: T) => {
        const order = ORDER[s.group];
        const i = order.findIndex((re) => re.test(s.key));
        return i === -1 ? order.length : i;
    };
    const slot = (s: T) => ledSlot(s.key) ?? [-1, -1];
    return [...list].sort(
        (a, b) =>
            groupIndex(a) - groupIndex(b) ||
            rank(a) - rank(b) ||
            slot(a)[0] - slot(b)[0] ||
            slot(a)[1] - slot(b)[1] ||
            a.key.localeCompare(b.key, "en", {numeric: true}),
    );
}

/**
 * The settings c4_device writes itself, and the input that has it do so: while that input is on in the device's
 * automation, a change made here lasts only until the automation writes it again. A c4_device input that comes to
 * write another setting adds a line here.
 */
export const WRITTEN_BY_C4_DEVICE: readonly {key: RegExp; writes: (settings: Readonly<Record<string, unknown>>) => boolean; note: string}[] = [
    {
        key: /(^|_)backlight_brightness$/,
        writes: (s) => s.night_backlight === true,
        note: "Its automation sets the backlight by day and at night (Dim the backlight at night, in Automation settings).",
    },
    {
        key: /(^|_)default_on_brightness$/,
        writes: (s) => typeof s.night_dim_when === "string" && s.night_dim_when !== "",
        note: "Its automation sets it from Night dim while the paddle switches its load: the night level at night, the Day level (or 100 %) by day (Night dim, in Automation settings).",
    },
];

/** What in c4_device writes a setting, from its automation's settings; undefined when nothing does. */
export function writtenBy(key: string, settings: Readonly<Record<string, unknown>>): string | undefined {
    return WRITTEN_BY_C4_DEVICE.find((w) => w.key.test(key) && w.writes(settings))?.note;
}

/** What a few settings do, where their name doesn't say; shown as the row's help. */
const HELP: readonly [RegExp, string][] = [
    [
        /paddle_local_control/,
        "On: the paddle switches the dimmer's own load. Off: it only reports taps, for an automation to act on (a 3-way's far end, or smart bulbs kept powered).",
    ],
    [
        /button_behaviou?r/,
        "What this half does to the load itself. Event only: it only reports taps, for an automation to act on; the others switch the load as well.",
    ],
    [/default_on/, "The level the load comes on at from the paddle."],
    [/cold_start/, "A boost some lamps need to start: the level, and how long it is held, when the load comes on from off."],
    [/ramp_(up|down)/, "How long a held paddle takes to dim the load all the way up or down."],
    [/multi_?click_time/, "How long the device waits for the next tap before it reports a double, triple or quadruple tap."],
    [
        /^(led|button)_.+_mode$/,
        "Follow load: the LED shows its on or off colour as the load is. Programmed: the colour it was last told. Push release: lit while pressed. c4_device's LED colours show over any of them.",
    ],
];

/** What a setting does, where its name doesn't say; undefined for most. */
export function settingHelp(key: string): string | undefined {
    return HELP.find(([re]) => re.test(key))?.[1];
}

/** An option as a person reads it: `event_only` -> "Event only", `warm_white` -> "Warm white". */
export function optionLabel(option: string): string {
    const words = option.replace(/_/g, " ").trim();
    return words ? words[0].toUpperCase() + words.slice(1) : option;
}

/** The Home Assistant service that sets a setting to `value`: select.select_option, number.set_value, switch.turn_on / off. */
export function settingService(
    entity: string,
    value: boolean | number | string,
): {domain: SettingKind; service: string; data: Record<string, unknown>} | undefined {
    const domain = entity.split(".")[0];
    if (domain === "switch" && typeof value === "boolean") return {domain, service: value ? "turn_on" : "turn_off", data: {}};
    if (domain === "select" && typeof value === "string") return {domain, service: "select_option", data: {option: value}};
    if (domain === "number" && typeof value === "number") return {domain, service: "set_value", data: {value}};
    return undefined;
}

/** Whether a state is the value a setting was set to ("on" for true, "0.5" for 0.5, the option itself). */
export function isSetTo(kind: SettingKind, value: boolean | number | string, state: string | null | undefined): boolean {
    if (state === null || state === undefined) return false;
    if (kind === "switch") return state === (value ? "on" : "off");
    if (kind === "number") return Number(state) === value;
    return state === value;
}
