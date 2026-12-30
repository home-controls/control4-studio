// Generate blueprints/c4_device.yaml - one automation per Control4 wall device
// (Zigbee2MQTT edition of control4-zha-quirks tools/gen_c4_device.py).
//
//   node tools/gen-c4-device.mjs [out]      (default: blueprints/c4_device.yaml)
//
// Differences from the ZHA blueprint, everything else is the same logic:
//   - the device is picked from the MQTT integration; its IEEE comes from the
//     HA device identifiers (zigbee2mqtt_0x...), its model from model_id;
//   - button events arrive through the device's Control4 events entity, which
//     the extension publishes (ADR 0005): a run starts on event.received aimed
//     at the device, and waits inside a run listen on the device's own topic,
//     control4/<ieee>/event; both carry the ZHA command names;
//   - LEDs are driven with {"led_status": {...}} on control4/<ieee>/set.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const N = 6;
/** The models whose buttons c4_device drives (Zigbee2MQTT's model_id); the picker offers only these. */
const PICKER_MODELS = [
    "C4-DIM1-Z",
    "C4-FS1-Z",
    "C4-APD120",
    "C4-FPD120",
    "C4-SW120277",
    "C4-KC120277",
    "C4-KD120",
    "C4-KP2-Z",
    "C4-KP3-Z",
    "C4-KP6-Z",
    "C4-4SF120",
    "LOZ-5S1-W",
    "LOZ-5D1-W",
    "C4-V-ROSW120",
];
const PALETTE = ["Off", "White", "Warm White", "Red", "Orange", "Amber", "Yellow", "Lime", "Green", "Teal", "Cyan", "Blue", "Purple", "Magenta", "Pink"];
const DOMAINS = "[light, switch, fan, input_boolean, media_player, humidifier, siren, remote]";
const q = (s) => `"${s}"`;

function colourInput(key, name, def, desc, extra = []) {
    const opts = [...extra, ...PALETTE].map((o) => `                - ${q(o)}`).join("\n");
    const d = desc ? `\n          description: >-\n            ${desc}` : "";
    return `        ${key}:
          name: ${name}${d}
          default: ${q(def)}
          selector:
            select:
              options:
${opts}`;
}

/**
 * What each Button number is beside a keypad's: a paddle's halves, the fan's
 * buttons from the top (FAN_BUTTONS, src/core/constants.ts) and the outlet's two.
 */
const BUTTON_LABELS = {
    1: "Button 1 (top paddle; fan top; outlet 1)",
    2: "Button 2 (bottom paddle; fan high; outlet 2)",
    3: "Button 3 (fan medium high)",
    4: "Button 4 (fan medium low)",
    5: "Button 5 (fan low)",
    6: "Button 6 (fan off)",
};

function buttonSection(n) {
    const label = BUTTON_LABELS[n];
    const b = `b${n}`;
    return `    ${b}_section:
      name: ${label}
      icon: mdi:numeric-${n}-box
      collapsed: ${n === 1 ? "false" : "true"}
      input:
        ${b}_targets:
          name: Targets
          description: What this button controls (lights, switches, fans, ...).
          default: []
          selector:
            entity:
              multiple: true
              domain: ${DOMAINS}
        ${b}_mode:
          name: Tap does
          default: toggle
          selector:
            select:
              options:
                - label: Toggle the targets as one group
                  value: toggle
                - label: Always turn them ON
                  value: "on"
                - label: Always turn them OFF
                  value: "off"
                - label: ON, then each further tap brightens
                  value: brighten
                - label: Dim each tap, then OFF at the floor
                  value: dim
                - label: Room OFF - every button's targets + room extras
                  value: room_off
                - label: Room master - off if anything is on, else all on
                  value: room_master
                - label: Scene - the Tap action's scene.apply; LED lit while it is Active
                  value: scene
        ${b}_hold:
          name: Hold to dim
          description: >-
            Hold ramps the LIGHT targets until release: on a keypad, fan or
            outlet bright -> down, dim -> up; on a paddle the top half
            brightens and the bottom dims. Never on a paddle half that drives
            its own load: a DIM1-Z while "Paddle controls local load" is on,
            an APD120 or SW120277 half, or a KD120 button, unless its button
            behaviour is event_only. A Scene's lit lights each move by the same step.
            Hold style picks how the lights ramp. Targets with a fan and no
            light: the hold steps the fan's speed instead, every Fan hold step -
            a paddle's top up and its bottom down, a keypad button up from off
            or low and down from high; up from off starts at the lowest speed,
            and down stops there, never off.
          default: true
          selector:
            boolean: {}
        ${b}_hold_style:
          name: Hold style
          description: >-
            Stepped: a new brightness every Hold tick, for any light. Smooth:
            Zigbee2MQTT ramps the lights by themselves (brightness_move) until
            release, a Zigbee2MQTT group as one. A light that is not on
            Zigbee2MQTT, a Control4 load, an on/off light or one of several
            lights on one device steps all the same. Pick Stepped for a
            dimmer that rejects brightness_move.
          default: stepped
          selector:
            select:
              options:
                - label: Stepped - a new brightness every Hold tick
                  value: stepped
                - label: Smooth - Zigbee2MQTT ramps the lights until release
                  value: smooth
        ${b}_action:
          name: Tap action (optional)
          description: >-
            If set, a TAP runs this instead of the "Tap does" logic. Scene: one
            scene.apply naming the same lights as Targets.
          default: []
          selector:
            action: {}
        ${b}_double:
          name: Double-tap action
          default: []
          selector:
            action: {}
        ${b}_triple:
          name: Triple-tap action
          default: []
          selector:
            action: {}
        ${b}_quad:
          name: Quadruple-tap action
          default: []
          selector:
            action: {}
        ${b}_room_night:
          name: Room Night Mode
          description: >-
            A tap count that toggles the room's Night Mode instead of running
            its action: the room_night switches (input_booleans with that
            label) in the device's area and in the areas of this button's
            lights go on, or off when they all are; the button's lights go
            off; the LEDs blink three times to confirm - blue into night, green
            back to normal, red when the rooms have no switch.
          default: none
          selector:
            select:
              options:
                - label: "No"
                  value: none
                - label: Double tap
                  value: double
                - label: Triple tap
                  value: triple
                - label: Quadruple tap
                  value: quad
        ${b}_led:
          name: LED colour selects (optional)
          description: >-
            Leave empty: the button's own LED is found from its name (on a
            KC120277 or KD120, from its keycaps, or the first LED slot of its
            pair, or its own slot under button_numbering: slots). Pick colour selects only to light other
            LEDs, such as both slots of a double-height cap - their LED numbers
            then win. On a DIM1-Z, APD120 or SW120277 leave empty: Button 1
            lights the top LED, Button 2 the bottom. An FS1-Z, fan or outlet
            has no LEDs this automation drives.
          default: []
          selector:
            entity:
              multiple: true
              filter:
                - integration: mqtt
                  domain: select
        ${b}_watch:
          name: LED watches (optional)
          description: >-
            Entities the LED shows. Empty = this button's own targets (for the
            Room modes: every button's targets + room extras).
          default: []
          selector:
            entity:
              multiple: true
${colourInput(`${b}_on`, "LED colour when ON", "Green")}
${colourInput(`${b}_off`, "LED colour when OFF", "Off")}
${colourInput(`${b}_night_on`, "Night - LED colour when ON", "(same as day)", undefined, ["(same as day)"])}
${colourInput(`${b}_night_off`, "Night - LED colour when OFF", "(same as day)", undefined, ["(same as day)"])}`;
}

const DESC = `  name: Control4 Device (buttons + LEDs + day/night) - Zigbee2MQTT
  description: >
    ONE automation per Control4 wall device on Zigbee2MQTT (control4-z2m):
    what every button does, what its LED shows, and how the LEDs behave at
    night. Works with the paddles of the C4-DIM1-Z, C4-APD120 and C4-FPD120
    dimmers, the C4-SW120277 switch and the C4-FS1-Z fireplace switch
    (button 1 = top, 2 = bottom), the C4-KC120277 scene controller, the
    C4-KD120 keypad dimmer (and the C4-KD277 and C4-KD240, which report as
    one), the C4-KP2-Z, C4-KP3-Z and C4-KP6-Z keypads, the C4-4SF120 fan controller
    (buttons 1-6 from the top: top, high, medium high, medium low, low,
    off), the LOZ-5S1-W and LOZ-5D1-W outlets (button 1 = outlet 1, 2 =
    outlet 2) and the C4-V-ROSW120 receptacle (its one button is button
    1). An FPD120 is taken as an APD120 throughout: what this says of an
    APD120 holds for it.


    REQUIRED: the control4-z2m extension on every Zigbee2MQTT instance, with
    Zigbee2MQTT's Home Assistant integration on. It gives each Control4
    device a "Control4 events" entity, which this automation hears the
    device's buttons through. When the device has none, a notification says
    so as Home Assistant starts and when automations are reloaded.


    BUTTONS. Per button: targets and a tap mode (toggle / on / off / brighten
    / dim / room off / room master / scene), an optional custom tap action,
    double / triple / quadruple-tap actions, Room Night Mode on one of those
    tap counts instead of its action (see NIGHT), and hold-to-dim (on
    Targets with a fan and no light, a hold steps the fan's speed instead:
    one speed every Fan hold step until the release, up from off at the
    lowest speed, down never past it to off, and no more steps than the fan
    has speeds, in case the release is lost). A group is
    always driven to ONE state or ONE absolute brightness, so a member that
    missed a command is pulled back in line; unavailable / unknown count as
    off. A button that drives its own device's load (a paddle half that
    does, a fan or outlet button) already switches it: leave that load out
    of its Targets and give the button extra loads or multi-tap actions.


    PADDLES. Each paddle half either drives its device's own load or only
    sends its taps. A DIM1-Z's halves follow its "Paddle controls local
    load" switch. An APD120's or SW120277's halves each follow their button
    behaviour select (top_button_behaviour, bottom_button_behaviour):
    event_only drives nothing; load_on, load_off, toggle and momentary drive
    the load (factory: top load_on, bottom load_off). On an APD120 a hold on
    a load_on or load_off half ramps the load itself and a momentary half
    dims while held; the SW120277 is a relay, so nothing ramps. A half that
    drives its load gets no hold-to-dim here. An event_only half is a button
    like a keypad's: Targets, a Scene, hold-to-dim and its LED.


    KEYPAD DIMMER. A C4-KD120's buttons each follow their own button
    behaviour select, one per position from the top
    (button_position_1_behaviour to button_position_7_behaviour), and from
    the factory every button toggles its load. Set a button to event_only
    to have only this automation decide what it does; one that also drives
    the load does both, and gets no hold-to-dim here (a hold dims the load
    itself, each hold the other way to the last).


    OWN LOAD. Optional (Keep its own load on): a DIM1-Z, APD120, SW120277 or
    KD120 whose load only powers smart bulbs (or a fan) keeps that load on. While
    its setting says the paddle doesn't drive the load ("Paddle controls
    local load" off on a DIM1-Z, both halves event_only on an APD120 or
    SW120277, every button event_only on a KD120), the load is turned back
    on (a dimmer's at 100 %) once it has been off 5 s, whatever turned it
    off, and checked again 90 s after Home Assistant starts and when
    automations are reloaded.


    SCENE. A Scene button's Tap action is one scene.apply giving each of its
    lights a state and a brightness (0-255), and Targets lists the same
    lights. A tap applies it, also while it is already Active, and Night Dim
    never changes it. Its LED is ON only while the Scene is Active: every
    target in its state and within 2 points of its brightness (colour is not
    compared), whatever "When an LED watches several entities" says. The
    FAULT colour shows while the Tap action is not one scene.apply or names
    other lights than Targets. A hold moves each lit Scene light by the same
    step, keeping the Scene's spread; its lights that are off stay off. A
    level below a dimmer's lowest level never stays Active.


    HOLD. Hold to dim ramps a button's lights until release, each button in
    its Hold style. Stepped (the default) sets a new brightness every Hold
    tick, on any light. Smooth sends Zigbee2MQTT a level move
    (brightness_move) when the hold starts and a stop on release, so the
    lights ramp by themselves and a Zigbee2MQTT group ramps as one. A light
    group is looked through to its members. A Zigbee2MQTT group's own base
    topic is read from Home Assistant; a bulb's is "Zigbee2MQTT base topic".
    Each lit light moves from its own level and lights that are off stay
    off, but brightening with every one of them off turns them on from the
    bottom. A light that is not on Zigbee2MQTT, a Control4 load, an on/off
    light or one of several lights on one device takes no move: it steps,
    also on a Smooth button. Pick Stepped for a dimmer that rejects
    brightness_move.


    RESPONSE. A Control4 device reports "tapped N times" only after its own
    multi-tap window (~1.6-1.7 s). The extension announces every tap the
    moment it is known to be a tap (a "known" tap): on its release on a
    keypad, KC120277, APD120, SW120277, fan or outlet (~0.1 s), on
    paddle-down on a DIM1-Z or FS1-Z. It also counts
    the taps itself (the "fast" count), one tap window after the last tap.
    Each device has its own tap window, the Zigbee2MQTT device option
    tap_window (0.25-1.5 s, default 0.55 s): widen it for slow tappers.


    Auto: a button with no multi-tap actions acts on every known tap
    (Brighten steps once per tap). On a button with multi-tap actions the
    first known tap commits early when the tap would leave the targets
    brighter (toward ON: On and Brighten, and Toggle and Room master while
    every target is off): it runs at once, and a double / triple /
    quadruple-tap action then runs on top of it on the fast count. A tap
    toward OFF (Off, Dim and Room off, Toggle and Room master while any
    target is on, Scene, and every custom tap action) waits for the fast
    count and runs only if it says single, so a double tap never darkens the room
    first; with no fast count it goes by the device's own count. Fast: the
    single tap on the fast count, never early, for a button whose darker
    double-tap action must not follow a bright flash. Instant acts on every
    known tap even when the button has multi-tap actions. Wait uses the
    device's own count. A button never seen releasing (on any device but a
    DIM1-Z or FS1-Z; the extension keeps the buttons it has seen sending a
    release, through a restart) announces no known taps: that tap is
    handled as Fast. Taps on a button that acts at once less than ~0.3 s
    apart may land as one: each tap decides from the targets' state, which
    the previous tap may not have changed yet.


    LEDS. Each button's LED follows its own targets by default (or the
    entities you name): ON colour and brightness, OFF colour and brightness,
    and a shared FAULT colour when a watched entity is unavailable, unknown or
    deleted. LEDs are driven through the extension's LED status layer
    ({"led_status": ...} on control4/<ieee>/set), which takes any colour at any
    brightness PER LED - so it holds even when the paddle no longer controls
    the load, and notifications put it back when they end. Only LEDs whose
    colour changed are transmitted. Every 30 minutes (or hourly: LED
    re-check) the LEDs are worked out again in case a change was missed; a
    re-check that finds nothing new sends nothing. Optional: the ON
    brightness follows the lights' own brightness, and keypad buttons show a
    pressed colour while a finger is on them (also at night, at the night
    brightness). A DIM1-Z is never sent LED changes while its load fades -
    they wait until it settles. On a DIM1-Z, APD120 or SW120277 Button 1
    lights the top LED and Button 2 the bottom. On an APD120 or SW120277 a
    painted LED shows this automation's colours instead of following the
    load; one whose button has no Targets or watches is never painted, so
    it keeps following the load (a led_status clear gives a painted one
    back to it). An FS1-Z, fan or outlet has no LEDs this automation drives.


    NIGHT. Optional: at night (and, if chosen, once the room lights are off)
    per-button night colours apply at the night brightness. Night is the
    window from Night starts to Night ends, or, when Night follows names an
    entity (a house Night Mode input_boolean or schedule), while that entity
    is on; the LEDs repaint as it turns on and off. A night colour overrides
    the fault colour too, so a fixed night look stays fixed. The night look
    also applies by day while the device's room has its own Night Mode switch
    on (an input_boolean with the label room_night in the device's area);
    fire the event c4_led_refresh when one changes, so the LEDs repaint at
    once. Room Night Mode, a button's tap count chosen for it, toggles those
    switches itself: the ones in the device's area and in the areas of the
    button's lights go on, or off when they all are; the button's lights go
    off, the rooms' devices repaint, and its LEDs blink three times (blue
    into night, green back, red when the rooms have no switch). Optional: a
    keypad's backlight (KC120277, KD120) dims with the night look and comes back
    by day.


    NIGHT DIM. Optional: while a chosen entity is on (e.g. a house Night
    Mode), a tap that turns lights ON brings them on at the night level, not
    their last brightness, and by day at a day level if one is set. Holding
    brightens from there as usual. A DIM1-Z or APD120 whose paddle drives its
    own load (or a KD120 one of whose buttons does) gets the same level as its
    own Default On Brightness (never
    below its Min brightness; 100 % by day without a day level), set as the
    entity or the level changes, on start, on reload and at the LED
    re-check, and put back if it is changed elsewhere.


    Runs in parallel: an LED update never delays or drops a button press, and
    a light change starts one LED run however many buttons list the light. A
    hold is owned by the run its paddle-down started, so repeating hold
    events can never start a second ramp; under Auto, a tap sequence's
    single tap is owned by the run its first known tap started.


    Button events arrive through the device's Control4 events entity, which
    the control4-z2m extension publishes from whichever Zigbee2MQTT instance
    has the device, so the device can be on any coordinator and a tap wakes
    only its own automation.
  domain: automation
  input:
    device_section:
      name: Device
      input:
        c4_device:
          name: Control4 device
          selector:
            device:
              filter:
${PICKER_MODELS.map((m) => `                - integration: mqtt\n                  manufacturer: Control4\n                  model_id: ${m}`).join("\n")}
        room_extra:
          name: Room extras
          description: >-
            Extra entities for the Room OFF / Room master modes, on top of
            every button's targets.
          default: []
          selector:
            entity:
              multiple: true
              domain: ${DOMAINS}
        keep_load_on:
          name: Keep its own load on
          description: >-
            For a DIM1-Z, APD120, FPD120, SW120277 or KD120 whose load only powers
            smart bulbs (or a fan). While its setting says no button drives the
            load ("Paddle controls local load" off on a DIM1-Z, every button
            behaviour event_only on the others), the load is
            turned back on (a dimmer's at 100 %) once it has been off 5 s, and
            checked again 90 s after Home Assistant starts and when automations
            are reloaded. Other models: nothing.
          default: false
          selector:
            boolean: {}
`;

const GLOBALS = `    response_section:
      name: Response speed
      icon: mdi:timer-fast-outline
      collapsed: true
      input:
        tap_response:
          name: Single-tap response
          default: auto
          selector:
            select:
              options:
                - label: Auto - at once; with multi-tap actions, a tap toward OFF waits the tap window
                  value: auto
                - label: Fast - the extension counts the taps, one tap window (~0.55 s) after the last one
                  value: fast
                - label: Instant - single tap at once (multi-taps also run the tap)
                  value: instant
                - label: Wait - the device's own tap count (~1.7 s)
                  value: wait

    dimming_section:
      name: Dimming
      icon: mdi:brightness-6
      collapsed: true
      input:
        hold_step:
          name: Hold step (%)
          description: Stepped hold - the brightness change per Hold tick.
          default: 6
          selector:
            number:
              min: 1
              max: 25
              unit_of_measurement: "%"
        hold_tick:
          name: Hold tick (s)
          description: Stepped hold - how often it steps.
          default: 0.4
          selector:
            number:
              min: 0.1
              max: 2
              step: 0.05
              unit_of_measurement: s
        hold_rate:
          name: Smooth hold speed (%/s)
          description: >-
            How fast a Smooth hold ramps the lights: at 25 %/s from the bottom
            to full takes about 4 s.
          default: 25
          selector:
            number:
              min: 5
              max: 100
              unit_of_measurement: "%/s"
        z2m_base_topic:
          name: Zigbee2MQTT base topic
          description: >-
            Where a Smooth hold sends a bulb its level move (<base
            topic>/<IEEE address>/set): the base topic of the Zigbee2MQTT
            instance that has this device's bulbs. A Zigbee2MQTT group's own
            base topic is read from Home Assistant, so groups need nothing
            here.
          default: zigbee2mqtt
          selector:
            text: {}
        fan_hold_tick:
          name: Fan hold step (s)
          description: >-
            A hold on a button whose Targets are a fan (and no light) steps
            the fan one speed this often until you let go.
          default: 0.8
          selector:
            number:
              min: 0.3
              max: 3
              step: 0.1
              unit_of_measurement: s
        tap_step:
          name: Tap step (%)
          description: Change per tap in the brighten / dim modes.
          default: 10
          selector:
            number:
              min: 1
              max: 50
              unit_of_measurement: "%"
        dim_floor:
          name: Dim floor (%)
          description: A dim tap at or below this turns the targets off.
          default: 10
          selector:
            number:
              min: 1
              max: 50
              unit_of_measurement: "%"
        tap_full:
          name: Tap goes to full
          description: >-
            A tap that turns lights on (Toggle, On, Room master) brings them
            to 100 %, not their last brightness or the Day level. A Toggle tap
            on lights that are on but below 100 % brings them all up to it
            instead of turning them off; the next tap turns them off. While
            Night dim's Dim while this is on is on, its night level takes the
            place of 100 %. Off = as before.
          default: false
          selector:
            boolean: {}

    led_section:
      name: LED feedback
      icon: mdi:led-on
      collapsed: true
      input:
        led_on_brightness:
          name: Brightness when ON (%)
          description: Day brightness of an LED whose entities are on.
          default: 75
          selector:
            number:
              min: 1
              max: 100
              unit_of_measurement: "%"
        led_off_brightness:
          name: Brightness when OFF (%)
          description: Day brightness of an LED whose entities are off.
          default: 15
          selector:
            number:
              min: 1
              max: 100
              unit_of_measurement: "%"
        led_delay:
          name: LED update delay (s)
          description: >-
            How long after a light changes the LEDs are worked out, so a group
            whose members report a moment apart is painted once. Lower = faster
            LEDs; a DIM1-Z still gets nothing until its own fade is over.
          default: 0.3
          selector:
            number:
              min: 0
              max: 3
              step: 0.1
              unit_of_measurement: s
        led_resync:
          name: LED re-check
          description: >-
            Besides every change of what they watch, how often the LEDs are
            worked out again: a backstop for a change Home Assistant missed.
            The extension sends a device only LEDs whose colour changed, so a
            re-check that finds nothing new sends nothing over Zigbee; a frame
            that did not go out it sends again by itself within a minute, and
            a device that powers back up it repaints, so neither waits for this.
          default: "0"
          selector:
            select:
              options:
                - label: Every hour
                  value: "0"
                - label: Every 30 minutes
                  value: "/30"
        led_follow:
          name: ON brightness follows the lights
          description: >-
            An LED whose entities are on shows their brightness (the brightest
            one; switches and other on/off entities count as 100%), never below
            5%. Off - "Brightness when ON" is used.
          default: false
          selector:
            boolean: {}
${colourInput("pressed_colour", "Pressed colour", "(same as the LED)", "Keypads / KC120277: what a button shows while pressed - by day at Brightness when ON, at night at the night brightness (also when its night colour is Off). The DIM1-Z has no pressed colour.", ["(same as the LED)"])}
        led_match:
          name: When an LED watches several entities
          default: any
          selector:
            select:
              options:
                - label: ON if ANY is on
                  value: any
                - label: ON only if ALL are on
                  value: all
${colourInput("fault_colour", "Fault colour", "Red", "Shown when a watched entity is unavailable, unknown or deleted.", ["Treat as off"])}

    night_section:
      name: Day / night
      icon: mdi:weather-night
      collapsed: true
      input:
        night_enabled:
          name: Use a night look
          default: false
          selector:
            boolean: {}
        night_entity:
          name: Night follows
          description: >-
            An on/off entity, e.g. a house Night Mode input_boolean or
            schedule: it is night while it is on, instead of between Night
            starts and Night ends. Empty = the clock.
          default: ""
          selector:
            entity:
              domain: [input_boolean, binary_sensor, schedule]
        night_start:
          name: Night starts
          description: Unless Night follows names an entity.
          default: "21:00:00"
          selector:
            time: {}
        night_end:
          name: Night ends
          description: Unless Night follows names an entity.
          default: "06:00:00"
          selector:
            time: {}
        night_needs_dark:
          name: Only once the room lights are off
          description: >-
            On - at night (by the clock, or while Night follows is on), the
            night look applies only while every room light is off. Off - the
            night alone decides.
          default: true
          selector:
            boolean: {}
        room_lights:
          name: Room lights
          description: Empty = every button's targets.
          default: []
          selector:
            entity:
              multiple: true
              domain: [light, switch]
        night_brightness:
          name: Night brightness (%)
          default: 10
          selector:
            number:
              min: 1
              max: 100
              unit_of_measurement: "%"
        night_backlight:
          name: Dim the backlight at night
          description: >-
            Keypads with a backlight (KC120277, KD120): while the night look applies,
            the backlight behind the button labels goes to the night backlight
            level, and back to the day level otherwise. Off - the backlight is
            left alone.
          default: false
          selector:
            boolean: {}
        night_backlight_level:
          name: Night backlight (%)
          default: 5
          selector:
            number:
              min: 0
              max: 100
              unit_of_measurement: "%"
        day_backlight_level:
          name: Day backlight (%)
          default: 100
          selector:
            number:
              min: 0
              max: 100
              unit_of_measurement: "%"

    night_dim_section:
      name: Night dim
      icon: mdi:lightbulb-night-outline
      collapsed: true
      input:
        night_dim_when:
          name: Dim while this is on
          description: >-
            An on/off entity, e.g. a house Night Mode input_boolean. While it
            is on, a tap that turns this device's lights ON brings them on at
            the night level instead of their last brightness; a hold still
            ramps from there. It covers the paddle's own load too: a DIM1-Z or
            APD120 whose paddle drives its load, or a KD120 with a button that
            does, gets the night level as its own Default On Brightness (never
            below its Min brightness), so it comes on dim, and the Day level
            (or 100 %) by day.
            Empty = never.
          default: ""
          selector:
            entity:
              domain: [input_boolean, binary_sensor, switch, schedule]
        night_dim_level:
          name: Night level (%)
          default: 10
          selector:
            number:
              min: 1
              max: 100
              unit_of_measurement: "%"
        night_dim_level_from:
          name: Night level from (optional)
          description: >-
            An input_number / number whose value (%) replaces the level above,
            so one slider can set every device. While it reads below 1 %, a
            dimmer's own Default On Brightness takes the level above.
          default: ""
          selector:
            entity:
              domain: [input_number, number]
        night_dim_day_level:
          name: Day level (%)
          description: >-
            Outside the night, a tap that turns lights ON brings them on at
            this level, so the first tap of the morning is not stuck at the
            night level the lights remember. 0 = their last brightness. A
            dimmer whose paddle drives its own load gets it as its Default On
            Brightness by day (100 % while 0).
          default: 0
          selector:
            number:
              min: 0
              max: 100
              unit_of_measurement: "%"
`;

// A tap sequence's counts as ZHA command names: the extension's fast count and the device's own.
const FAST_COUNTS = [
    "remote_button_fast_short_press",
    "remote_button_fast_double_press",
    "remote_button_fast_triple_press",
    "remote_button_fast_quadruple_press",
];
const DEVICE_COUNTS = ["remote_button_short_press", "remote_button_double_press", "remote_button_triple_press", "remote_button_quadruple_press"];
// Every command a run can start on (tid below); a tap release is only waited for.
const STARTS = ["initial_switch_press", ...DEVICE_COUNTS, ...FAST_COUNTS, "remote_button_tap_known", "remote_button_long_press", "led_notification_end"];

// The state triggers that repaint the LEDs, in trigger order, right after the
// event trigger: one per entity list. Brightness changes repaint only when the
// ON brightness follows the lights, or for a Scene button's lights (the
// condition drops the rest).
const LED_TRIGGERS = [];
for (let n = 1; n <= N; n++) for (const k of ["targets", "watch"]) LED_TRIGGERS.push({id: "led", input: `b${n}_${k}`});
for (let n = 1; n <= N; n++) for (const k of ["targets", "watch"]) LED_TRIGGERS.push({id: "led_bri", input: `b${n}_${k}`});
LED_TRIGGERS.push({id: "led", input: "room_extra"}, {id: "led", input: "room_lights"});
// trigger.idx of LED_TRIGGERS[0]: the event trigger comes first.
const LED_TRIGGER_IDX = 1;

/** `text`'s lines after the first indented by `n` spaces, to sit inside a YAML block scalar. */
const indented = (text, n) => text.replace(/\n/g, `\n${" ".repeat(n)}`);

/**
 * Jinja that sets keep_off: the device's own load, when Keep its own load on should turn it back on. That is a
 * DIM1-Z's or APD120's light, or an SW120277's switch (never a "Paddle controls local load" switch), that is off while
 * the device's setting says its paddle doesn't drive it: a DIM1-Z's "Paddle controls local load" off, an APD120's or
 * SW120277's two halves both event_only, a KD120's every button position event_only; a setting it doesn't have, or can't read, doesn't say so. `dev` names the
 * device id. The same rule wakes the run (the template trigger) and decides it (the own-load step).
 */
const keepOff = (dev) => String.raw`{% set m = device_attr(${dev}, 'model_id') %}
{% set es = device_entities(${dev}) %}
{% set kind = 'light' if m in ['C4-DIM1-Z', 'C4-APD120', 'C4-FPD120', 'C4-KD120'] else 'switch' if m == 'C4-SW120277' else '' %}
{% set acts = es | select('search', '^select\\..*_button_position_[1-7]_behaviour$') | list %}
{% set free = (acts | count > 0 and acts | reject('is_state', 'event_only') | list | count == 0)
     if m == 'C4-KD120' else
     (es | select('search', '^select\\..*_(top|bottom)_button_behaviour$')
               | select('is_state', 'event_only') | list | count == 2)
     if m in ['C4-APD120', 'C4-FPD120', 'C4-SW120277'] else
     (es | select('search', '^switch\\..*_paddle_local_control$') | select('is_state', 'off') | list | count > 0) %}
{% set keep_off = es | select('match', kind ~ '\\.') | reject('search', '_paddle_local_control')
     | select('is_state', 'off') | list if kind and free else [] %}`;

/**
 * Jinja that sets dob, the dimmer's own Default On Brightness number ('' on a device with none), and on_level, the level
 * Night dim wants it at (none where Night dim leaves it alone). While Dim while this is on is on: Night level from's
 * value while it reads 1 % or more, else the Night level; otherwise the Day level, or 100 % while that is 0. Never
 * below the dimmer's Min brightness. Only with Dim while this is on set, and on a dimmer whose paddle drives its own load: a
 * DIM1-Z while "Paddle controls local load" is on, an APD120 unless both halves are event_only (a half with no select
 * yet drives it, as from the factory), a KD120 unless every button position it has is. `v` names the device and the Night dim inputs as the template sees them. The
 * same rule wakes the run (the template trigger) and decides it (the own-load step).
 */
const onLevel = (v) => String.raw`{% set m = device_attr(${v.dev}, 'model_id') %}
{% set es = device_entities(${v.dev}) %}
{% set dob = es | select('search', '^number\\..*_default_on_brightness$') | first | default('') %}
{% set low = states(es | select('search', '^number\\..*_min_brightness$') | first | default('')) | int(0) %}
{% set acts = es | select('search', '^select\\..*_button_position_[1-7]_behaviour$') | list %}
{% set drives = (acts | count == 0 or acts | reject('is_state', 'event_only') | list | count > 0) if m == 'C4-KD120' else
     (es | select('search', '^select\\..*_(top|bottom)_button_behaviour$')
                 | select('is_state', 'event_only') | list | count < 2) if m in ['C4-APD120', 'C4-FPD120'] else
     (es | select('search', '^switch\\..*_paddle_local_control$') | select('is_state', 'on') | list | count > 0)
     if m == 'C4-DIM1-Z' else false %}
{% set slider = states(${v.from}) | float(0) if ${v.from} not in ['', none] else 0 %}
{% set pct = ((slider if slider >= 1 else ${v.level}) if is_state(${v.when}, 'on')
              else (${v.day} if ${v.day} | int(0) > 0 else 100)) | float(100) %}
{% set on_level = [[pct | round(0) | int, low, 1] | max, 100] | min
     if ${v.when} not in ['', none] and dob != '' and drives else none %}`;
const TRIGGER_ON_LEVEL = {dev: "device_input", when: "dim_when_input", level: "dim_level_input", from: "dim_level_from_input", day: "dim_day_input"};
const RUN_ON_LEVEL = {dev: "dev", when: "dim_when", level: "dim_level", from: "dim_level_from", day: "dim_day"};
/** The dimmer's Default On Brightness isn't yet the level Night dim wants (after onLevel). */
const ON_LEVEL_OFF = "on_level is not none and has_value(dob) and states(dob) | float(-1) | round(0) != on_level | float";

let TRIGGERS = String.raw`# What the template triggers read besides the world: a trigger's template sees no other input.
trigger_variables:
  device_input: !input c4_device
  keep_on_input: !input keep_load_on
  night_entity_input: !input night_entity
  dim_when_input: !input night_dim_when
  dim_level_input: !input night_dim_level
  dim_level_from_input: !input night_dim_level_from
  dim_day_input: !input night_dim_day_level
trigger:
  # This device's Control4 events, from its Control4 events entity (ADR 0005).
  - trigger: event.received
    target:
      device_id: !input c4_device
    options:
      event_type:
${STARTS.map((c) => `        - ${c}\n`).join("")}    id: event
`;
for (const t of LED_TRIGGERS) {
    TRIGGERS += `  - platform: state
    entity_id: !input ${t.input}
    ${t.id === "led" ? "to: ~" : "attribute: brightness"}
    id: ${t.id}
`;
}
TRIGGERS += `  - platform: time
    at: !input night_start
    id: led
  - platform: time
    at: !input night_end
    id: led
  # Night follows an entity: repaint as it turns on, and as it turns off (a
  # state trigger can't name an entity that may be left empty).
  - platform: template
    value_template: "{{ night_entity_input not in ['', none] and is_state(night_entity_input, 'on') }}"
    id: led
  - platform: template
    value_template: "{{ night_entity_input not in ['', none] and is_state(night_entity_input, 'off') }}"
    id: led
  - platform: homeassistant
    event: start
    id: boot
  # Saving / reloading automations - paint the LEDs at once, not at the
  # next re-check.
  - platform: event
    event_type: automation_reloaded
    id: reload
  # A room's Night Mode switch changed (fired by the house's Night Mode
  # automation) - repaint now.
  - platform: event
    event_type: c4_led_refresh
    id: led
  # The LED re-check: "0" (on the hour, the default) or "/30" (every 30 minutes).
  - platform: time_pattern
    minutes: !input led_resync
    id: led
  # Keep its own load on: the load has been off 5 s while its paddle doesn't
  # drive it (also once the paddle stops driving a load that is off).
  - platform: template
    value_template: >-
      ${indented(keepOff("device_input"), 6)}
      {{ keep_on_input and keep_off | count > 0 }}
    for:
      seconds: 5
    id: keep_on
  # Night dim: the dimmer's own Default On Brightness isn't the level Night dim
  # wants (Dim while this is on or a level changed, or someone set it).
  - platform: template
    value_template: >-
      ${indented(onLevel(TRIGGER_ON_LEVEL), 6)}
      {{ ${ON_LEVEL_OFF} }}
    id: on_level
`;

const LED_TRIGGER_VARS = LED_TRIGGERS.map((t) => `    - id: ${t.id}\n      entities: !input ${t.input}\n`).join("");

let BTN_VARS = "";
for (let n = 1; n <= N; n++) {
    BTN_VARS += `    - targets: !input b${n}_targets
      mode: !input b${n}_mode
      hold: !input b${n}_hold
      hold_style: !input b${n}_hold_style
      action: !input b${n}_action
      double: !input b${n}_double
      triple: !input b${n}_triple
      quad: !input b${n}_quad
      room_night: !input b${n}_room_night
      led: !input b${n}_led
      watch: !input b${n}_watch
      "on": !input b${n}_on
      "off": !input b${n}_off
      night_on: !input b${n}_night_on
      night_off: !input b${n}_night_off
`;
}

const VARIABLES =
    String.raw`variables:
  dev: !input c4_device
  # Zigbee2MQTT names the HA device zigbee2mqtt_<ieee>; commands go to control4/<ieee>/set,
  # which the instance that has the device serves.
  ieee: >-
    {{ (device_attr(dev, 'identifiers') | map('last') | select('search', '^zigbee2mqtt_0x')
        | first | default('')) | replace('zigbee2mqtt_', '') }}
  set_topic: "control4/{{ ieee }}/set"
  model: "{{ device_attr(dev, 'model_id') or '' }}"
  # A DIM1-Z or FS1-Z sends no paddle-down before a hold: its hold event starts the hold run.
  hold_on_event: "{{ model in ['C4-DIM1-Z', 'C4-FS1-Z'] }}"
  # A paddle's halves are Button 1 (top) and Button 2 (bottom): a hold on the top brightens.
  is_paddle: "{{ model in ['C4-DIM1-Z', 'C4-APD120', 'C4-FPD120', 'C4-SW120277', 'C4-FS1-Z'] }}"
  # How many of its buttons have an LED the extension can find by the button's name
  # (on a paddle, Button 1 the top LED and Button 2 the bottom).
  led_buttons: "{{ {'C4-DIM1-Z': 2, 'C4-APD120': 2, 'C4-FPD120': 2, 'C4-SW120277': 2, 'C4-KP2-Z': 2, 'C4-KP3-Z': 3, 'C4-KP6-Z': 6, 'C4-KC120277': 6, 'C4-KD120': 6}.get(model, 0) }}"
  # A model with none (FS1-Z, fan, outlet) takes no led_status: this automation never paints it.
  paints_leds: "{{ led_buttons | int > 0 }}"
  response: !input tap_response
  hold_step: !input hold_step
  hold_tick: !input hold_tick
  hold_rate: !input hold_rate
  fan_tick: !input fan_hold_tick
  z2m_base: !input z2m_base_topic
  tap_step: !input tap_step
  dim_floor: !input dim_floor
  room_extra: !input room_extra
  follow: !input led_follow
  led_delay: !input led_delay
  dim_when: !input night_dim_when
  dim_level: !input night_dim_level
  dim_level_from: !input night_dim_level_from
  dim_day: !input night_dim_day_level
  tap_full: !input tap_full
  # The level a tap brings lights on at, in %: the night level while Night dim
  # is on; by day 100, which Tap goes to full uses (without it, the Day level).
  full_pct: >-
    {%- if dim_when not in ['', none] and is_state(dim_when, 'on') -%}
    {{ (states(dim_level_from) | float(dim_level)
        if dim_level_from not in ['', none] else dim_level) | int(10) }}
    {%- else -%}100{%- endif -%}
  keep_on: !input keep_load_on
  buttons:
` +
    BTN_VARS +
    String.raw`  # Every button's targets + extras: what the Room modes act on.
  room_all: >-
    {{ (buttons | map(attribute='targets') | sum(start=[]) + room_extra)
       | unique | list }}
  # The Scene buttons' lights: a brightness change alone can make a Scene Active or not.
  scene_lights: >-
    {{ buttons | selectattr('mode', 'eq', 'scene') | map(attribute='targets')
       | sum(start=[]) | unique | list }}
  # Each LED state trigger's id and entities, in trigger order from trigger.idx ${LED_TRIGGER_IDX}.
  led_triggers:
` +
    LED_TRIGGER_VARS +
    String.raw`  # A light that several buttons list fires one trigger per list on each change: only
  # the first trigger of its kind that lists it paints, so a change starts one LED run.
  # A brightness change that came with an on/off change leaves it to that change's run.
  led_first: >-
    {% if trigger.platform != 'state' or trigger.id not in ['led', 'led_bri'] %}{{ true }}
    {%- elif trigger.id == 'led_bri'
          and (trigger.from_state.state if trigger.from_state else none)
              != (trigger.to_state.state if trigger.to_state else none) %}{{ false }}
    {%- else %}
      {%- set f = namespace(i=-1) %}
      {%- for t in led_triggers %}
        {%- if f.i < 0 and t.id == trigger.id and trigger.entity_id in t.entities %}{% set f.i = loop.index0 %}{% endif %}
      {%- endfor %}
      {{- f.i + ${LED_TRIGGER_IDX} == trigger.idx | int(-1) }}
    {%- endif %}
  # --- this device's event (button events only) ---
  evt: "{{ trigger.to_state.attributes if trigger.id == 'event' else {} }}"
  mine: "{{ trigger.id == 'event' }}"
  # The ZHA command names -> the trigger ids the ZHA blueprint used.
  tid: >-
    {% set m = {'initial_switch_press': 'press', 'remote_button_short_release': 'release',
                'remote_button_short_press': 'tap', 'remote_button_double_press': 'double',
                'remote_button_triple_press': 'triple', 'remote_button_quadruple_press': 'quad',
                'remote_button_fast_short_press': 'fast_tap', 'remote_button_fast_double_press': 'fast_double',
                'remote_button_fast_triple_press': 'fast_triple', 'remote_button_fast_quadruple_press': 'fast_quad',
                'remote_button_tap_known': 'known', 'remote_button_long_press': 'hold',
                'led_notification_end': 'led'} %}
    {{ m.get(evt.get('command'), 'other') if mine else trigger.id }}
  # The Button number of the button the event names, less one: a paddle's top half is
  # Button 1 and its bottom half Button 2; a fan's buttons are 1-6 from the top (top,
  # high, medium_high, medium_low, low, off); an outlet's are outlet_1 and outlet_2; the
  # rest are button_N.
  bi: >-
    {% set b = evt.get('button', '') %}
    {% set named = {'top': 1, 'bottom': 2, 'high': 2, 'medium_high': 3, 'medium_low': 4, 'low': 5, 'off': 6,
                    'outlet_1': 1, 'outlet_2': 2} %}
    {{ ((named.get(b) or (b | regex_findall('^button_([0-9]+)$') | first | default(0) | int)) - 1)
       if mine else -1 }}
  btn: "{{ buttons[bi] if 0 <= bi < (buttons | count) else none }}"
  # The button drives its device's own load, which a hold then ramps itself: a DIM1-Z's
  # halves while "Paddle controls local load" is on; an APD120 or SW120277 half unless
  # its button behaviour select reads event_only (one it does not have yet counts as its
  # factory load_on / load_off). A KD120's selects go by position from the top, which the
  # event's button_id says whatever its buttons' numbers are (factory: toggle).
  drives_load: >-
    {% if model in ['C4-APD120', 'C4-FPD120', 'C4-SW120277'] %}
      {% set half = {0: 'top', 1: 'bottom'}.get(bi | int(-1), '') %}
      {{ half != '' and device_entities(dev) | select('search', '^select\\..*_' ~ half ~ '_button_behaviour$')
         | select('is_state', 'event_only') | list | count == 0 }}
    {%- elif model == 'C4-KD120' %}
      {% set at = evt.get('button_id') %}
      {{ mine and (at is not number
         or device_entities(dev) | select('search', '^select\\..*_button_position_' ~ (at + 1) ~ '_behaviour$')
            | select('is_state', 'event_only') | list | count == 0) }}
    {%- else %}
      {{ device_entities(dev) | select('search', '^switch\\..*_paddle_local_control$')
         | select('is_state', 'on') | list | count > 0 }}
    {%- endif %}
  # A button with multi-taps: a multi-tap action, or a tap count it gives Room Night Mode.
  multi: >-
    {{ btn is not none and ((btn.double | count + btn.triple | count + btn.quad | count) > 0
                            or btn.room_night not in ['none', '', none]) }}
  # Acting at once: every known tap (a keypad's release, a DIM1-Z's paddle-down).
  acts_at_once: "{{ response == 'instant' or (response == 'auto' and not multi) }}"
  # Early commit: the run of a sequence's first known tap decides its single tap.
  commits_early: "{{ response == 'auto' and multi }}"
  # Which event counts as THE single tap, so a tap never runs twice: the device
  # count (wait), the fast count, or each known tap (instant). A fast count whose
  # taps were not known (a keypad never seen releasing) runs the tap as Fast does;
  # one whose taps were known leaves an early-commit button's tap to that run.
  is_tap: >-
    {{ btn is not none
       and (tid == 'tap' if response == 'wait'
            else (tid == 'known' or (tid == 'fast_tap' and evt.get('known_taps') != true))
                 if acts_at_once
            else (tid == 'fast_tap' and evt.get('known_taps') != true) if commits_early
            else tid == 'fast_tap') }}
  # Multi-taps: the device's count on Wait, otherwise the fast count.
  gesture: >-
    {% if response == 'wait' %}{{ tid if tid in ['double', 'triple', 'quad'] else '' }}
    {%- else %}{{ tid[5:] if tid in ['fast_double', 'fast_triple', 'fast_quad'] else '' }}{% endif %}
  # The tap count this button gives Room Night Mode: that instead of its action.
  night_tap: "{{ btn is not none and gesture != '' and btn.room_night == gesture }}"
  tgt: >-
    {{ [] if btn is none else
       (room_all if btn.mode in ['room_off', 'room_master'] else btn.targets) }}
  tgt_lights: "{{ tgt | select('match', '^light\\.') | list }}"
  tgt_fans: "{{ tgt | select('match', '^fan\\.') | list }}"
  # A hold starts with paddle-down on a button that has hold-to-dim here and does
  # not drive its own load; a DIM1-Z or FS1-Z sends no paddle-down for a hold, so
  # its hold event starts it.
  hold_candidate: >-
    {{ (tid == 'hold' if hold_on_event else tid == 'press') and not drives_load
       and btn is not none and btn.hold and tgt_lights | count > 0 }}
  # Targets with a fan and no light: the hold steps the fan's speed instead.
  fan_hold: >-
    {{ (tid == 'hold' if hold_on_event else tid == 'press') and not drives_load
       and btn is not none and btn.hold and tgt_lights | count == 0 and tgt_fans | count > 0 }}
  # The run a sequence's first known tap starts owns its single tap, as a
  # paddle-down run owns a hold (ADR 0002).
  early: >-
    {{ commits_early and tid == 'known' and evt.get('tap_index') | int(0) == 1
       and (btn.action | count > 0 or tgt | count > 0) }}

# Drop every run that has nothing to do before it starts.
condition:
  - >-
    {{ tid in ['boot', 'reload'] or (tid == 'led' and led_first) or (tid == 'keep_on' and keep_on)
       or (tid == 'on_level' and dim_when not in ['', none])
       or (tid == 'led_bri' and (follow or trigger.entity_id in scene_lights) and led_first)
       or is_tap or early or hold_candidate or fan_hold
       or (btn is not none and gesture in ['double', 'triple', 'quad']) }}

mode: parallel
max: 30
max_exceeded: silent
`;

/**
 * Room Night Mode, on the tap count a button gives it (before the multi-tap actions, which it replaces): the room
 * switches of the device's area and of the button's lights' areas toggle, the button's lights go off, the rooms'
 * devices repaint (c4_led_refresh) and this device blinks to confirm (an led_effect request to the extension).
 */
const ROOM_NIGHT_BRANCH = String.raw`              # ---- ROOM NIGHT MODE: the tap count this button gives it ----
              - conditions: "{{ night_tap }}"
                sequence:
                  - variables:
                      # The rooms: the device's own area and the areas of the button's lights.
                      night_areas: >-
                        {{ ([device_attr(dev, 'area_id')] + tgt_lights | map('area_id') | list)
                           | reject('none') | unique | list }}
                      # Their own Night Mode switches: input_booleans labelled room_night.
                      night_switches: >-
                        {% set ns = namespace(l=[]) %}
                        {% for s in label_entities('room_night') | select('match', 'input_boolean\\.') %}
                          {% if area_id(s) in night_areas %}{% set ns.l = ns.l + [s] %}{% endif %}
                        {% endfor %}
                        {{ ns.l | sort }}
                      # All in Night Mode already: back to normal; otherwise into it.
                      night_undo: "{{ night_switches | count > 0 and night_switches | reject('is_state', 'on') | list | count == 0 }}"
                      lights_on: "{{ tgt_lights | select('is_state', 'on') | list }}"
                  - if: "{{ lights_on | count > 0 }}"
                    then:
                      - action: light.turn_off
                        continue_on_error: true
                        target:
                          entity_id: "{{ lights_on }}"
                  - if: "{{ night_switches | count > 0 }}"
                    then:
                      - action: "input_boolean.turn_{{ 'off' if night_undo else 'on' }}"
                        target:
                          entity_id: "{{ night_switches }}"
                      # The rooms' devices repaint their LEDs, with the night look or without it.
                      - event: c4_led_refresh
                        event_data:
                          entity_id: "{{ night_switches }}"
                          state: "{{ 'off' if night_undo else 'on' }}"
                  # Confirm with three blinks: blue into night, green back to normal, red with no switch.
                  - if: "{{ paints_leds and ieee != '' }}"
                    then:
                      - action: mqtt.publish
                        data:
                          topic: control4/request/led_effect
                          payload: >-
                            {{ {'devices': [ieee], 'effect': 'blink',
                                'color': ('green' if night_undo else 'blue') if night_switches | count > 0 else 'red',
                                'count': 3, 'speed': 250, 'brightness': 30, 'priority': 30} | to_json }}
`;

function gestureBranches() {
    let out = "";
    for (let n = 1; n <= N; n++) {
        out += `              - conditions: "{{ (is_tap or early) and bi == ${n - 1} and btn.action | count > 0 }}"
                sequence: !input b${n}_action
`;
    }
    out += ROOM_NIGHT_BRANCH;
    for (const g of ["double", "triple", "quad"]) {
        for (let n = 1; n <= N; n++) {
            out += `              - conditions: "{{ gesture == '${g}' and bi == ${n - 1} }}"
                sequence: !input b${n}_${g}
`;
        }
    }
    return out;
}

/**
 * A wait_for_trigger entry: an event with one ZHA command name on this
 * device's own topic (an event.received trigger can't be templated to one
 * button); with `ownButton`, only from the button that started the run.
 */
const waitFor = (command, indent, ownButton = false) => {
    const p = " ".repeat(indent);
    return `${p}- platform: mqtt
${p}  topic: "control4/{{ ieee }}/event"
${p}  value_template: "${ownButton ? "{{ value_json.button }}|" : ""}{{ value_json.command }}"
${p}  payload: ${ownButton ? `"{{ evt.button }}|${command}"` : command}
`;
};

/**
 * Whether the held button has been let go, asked of the device's Control4 events entity: a button sends nothing between
 * its hold and its release, so any later event of its own says so. A wait only hears a release that comes while it
 * waits; one that comes while a light or fan answers a call would be missed, and the hold would run on to its end.
 */
const LET_GO = "(state_attr(trigger.entity_id, 'button') == evt.get('button') and state_attr(trigger.entity_id, 'command') != 'remote_button_long_press')";

// How long a tap toward OFF waits for its sequence's count: a backstop only,
// the device's own count comes about a second after the last tap.
const COUNT_TIMEOUT = 6;
// A fast count comes at most one tap window after the last press (the widest
// is MAX_TAP_WINDOW_MS, src/core/constants.ts), so after the device count.
const FAST_AFTER_DEVICE = 1.5;
const jinjaList = (xs) => `[${xs.map((x) => `'${x}'`).join(", ")}]`;
/**
 * The printable ASCII characters, codes 32-126 in order, for reading a Zigbee2MQTT base topic back from its
 * character codes (Jinja has no chr()). ', \ and ` are never in a topic: each is ?, so the Jinja string needs no escape.
 */
const PRINTABLE = Array.from({length: 95}, (_, i) => String.fromCharCode(32 + i))
    .map((c) => ("'\\`".includes(c) ? "?" : c))
    .join("");

/**
 * The steps that say when this automation can't hear its device (ADR 0005):
 * a notification while the device has no Control4 events entity, dismissed
 * once it has one.
 */
const noEventsCheck = (indent) =>
    String.raw`- variables:
    note_id: "c4_device_no_events_{{ ieee }}"
    hears: >-
      {% set ns = namespace(n=0) %}
      {% for e in device_entities(dev) if e.startswith('event.')
         and 'remote_button_short_press' in (state_attr(e, 'event_types') or []) %}
        {% set ns.n = ns.n + 1 %}
      {% endfor %}
      {{ ns.n > 0 }}
- if: "{{ hears }}"
  then:
    - action: persistent_notification.dismiss
      data:
        notification_id: "{{ note_id }}"
  else:
    - action: persistent_notification.create
      data:
        notification_id: "{{ note_id }}"
        title: "Control4: {{ device_attr(dev, 'name_by_user') or device_attr(dev, 'name') }} hears no buttons"
        message: >-
          This device has no Control4 events entity, so its
          c4_device automation hears none of its buttons.
          Update the control4-z2m extension on the Zigbee2MQTT
          instance that has the device, and keep Zigbee2MQTT's
          Home Assistant integration on there.
`.replace(/^(?=.)/gm, " ".repeat(indent));

/**
 * The fan hold, on Targets with a fan and no light: once the hold is known, one speed a step until the release
 * (fan.increase_speed / fan.decrease_speed, every Fan hold step), up from off at the lowest speed, down never past it,
 * and no more steps than the fan has speeds, in case the release is lost.
 */
const FAN_HOLD_BRANCH =
    String.raw`              # ---- FAN HOLD: Targets with a fan and no light - the hold steps the fan's speed ----
              - conditions: "{{ fan_hold }}"
                sequence:
                  # A paddle-down is a hold once its hold event beats the tap release.
                  - wait_for_trigger:
` +
    waitFor("remote_button_long_press", 22) +
    waitFor("remote_button_short_release", 22) +
    String.raw`                    timeout: "{{ 0 if hold_on_event else 0.9 }}"
                  - if:
                      - >-
                        {{ hold_on_event or (wait.trigger is not none
                           and wait.trigger.payload_json.command == 'remote_button_long_press') }}
                    then:
                      - variables:
                          # The fans that have speeds, each with the size of one speed (%).
                          fan_steps: >-
                            {% set ns = namespace(d={}) %}
                            {% for f in tgt_fans %}
                              {% set s = state_attr(f, 'percentage_step') | float(0) %}
                              {% if s > 0 %}{% set ns.d = dict(ns.d, **{f: s}) %}{% endif %}
                            {% endfor %}
                            {{ ns.d }}
                          # The fastest of them that are on (%).
                          fan_top: >-
                            {{ fan_steps | list | select('is_state', 'on') | map('state_attr', 'percentage')
                               | map('float', 0) | list | max | default(0) }}
                          # A paddle's top steps up and its bottom down; a keypad button steps
                          # up from off or low, down from high.
                          fan_dir: "{{ (1 if bi == 0 else -1) if is_paddle else (-1 if fan_top | float > 50 else 1) }}"
                          # At most as many steps as the fan with the most speeds has, in case
                          # the release is lost.
                          fan_max: >-
                            {% set ns = namespace(n=1) %}
                            {% for s in fan_steps.values() %}{% set ns.n = [ns.n, (100 / s) | round(0) | int] | max %}{% endfor %}
                            {{ ns.n }}
                      # Stepping down with every fan off: down never turns a fan on.
                      - condition: "{{ fan_steps | count > 0 and (fan_dir | int > 0 or fan_top | float > 0) }}"
                      # Up with a fan off: it starts at its lowest speed.
                      - if: "{{ fan_dir | int > 0 and fan_steps | list | reject('is_state', 'on') | list | count > 0 }}"
                        then:
                          - repeat:
                              for_each: "{{ fan_steps | list | reject('is_state', 'on') | list }}"
                              sequence:
                                - action: fan.turn_on
                                  target:
                                    entity_id: "{{ repeat.item }}"
                                  data:
                                    percentage: "{{ [fan_steps[repeat.item] | round(0) | int, 1] | max }}"
                          - wait_for_trigger:
` +
    waitFor("remote_button_long_release", 30) +
    String.raw`                            timeout: "{{ fan_tick }}"
                      # Let go already: no step. (Here and not above: a condition that isn't
                      # met ends only the block it is in.)
                      - condition: "{{ not ${LET_GO} }}"
                      - repeat:
                          sequence:
                            # This step's fans: up, those below full; down, those above their
                            # lowest speed.
                            - variables:
                                fan_next: >-
                                  {% set ns = namespace(l=[]) %}
                                  {% for f, s in fan_steps.items() if is_state(f, 'on') %}
                                    {% set p = state_attr(f, 'percentage') | float(0) %}
                                    {% if (fan_dir | int > 0 and p < 100) or (fan_dir | int < 0 and p > s + 1) %}
                                      {% set ns.l = ns.l + [f] %}
                                    {% endif %}
                                  {% endfor %}
                                  {{ ns.l }}
                            - if: "{{ fan_next | count > 0 }}"
                              then:
                                - action: "fan.{{ 'increase' if fan_dir | int > 0 else 'decrease' }}_speed"
                                  target:
                                    entity_id: "{{ fan_next }}"
                            - wait_for_trigger:
` +
    waitFor("remote_button_long_release", 32) +
    String.raw`                              timeout: "{{ fan_tick }}"
                          until:
                            # The release, heard or missed during the step's call; or nothing
                            # left to step; or as many steps as speeds.
                            - "{{ wait.trigger is not none or ${LET_GO} or fan_next | count == 0 or repeat.index >= fan_max | int }}"
`;

const ACTIONS =
    String.raw`action:
  - choose:
      # ============================ BUTTONS ============================
      - conditions: "{{ tid not in ['led', 'boot', 'reload', 'led_bri', 'keep_on', 'on_level'] }}"
        sequence:
          # ---- EARLY COMMIT: this run owns its tap sequence's single tap (ADR 0002) ----
          # Toward ON, the tap runs now and the sequence's fast_single is ignored.
          # Toward OFF, it runs only if this button's fast count says single, so
          # a double tap never darkens the targets first.
          - if: "{{ early }}"
            then:
              - variables:
                  # Direction, from the targets' state now. A custom tap action's
                  # effect can't be known: it counts as toward OFF. With Tap goes to
                  # full, a Toggle short of full goes up: toward ON.
                  toward_on: >-
                    {{ btn.action | count == 0
                       and (btn.mode in ['on', 'brighten']
                            or (btn.mode in ['toggle', 'room_master']
                                and expand(tgt) | rejectattr('state', 'in', ['off', 'unavailable', 'unknown'])
                                    | list | count == 0)
                            or (tap_full and btn.mode == 'toggle'
                                and (expand(tgt_lights) | selectattr('state', 'eq', 'on')
                                     | map(attribute='attributes.brightness') | reject('none')
                                     | list | min | default(255)) | int(255)
                                    < (full_pct | float * 2.55) | round(0) | int - 3)) }}
              - if: "{{ not toward_on }}"
                then:
                  # The fast count; the device's own count when it comes first (a
                  # tap window wider than the device's); a hold ends the sequence.
                  - wait_for_trigger:
` +
    [...FAST_COUNTS, ...DEVICE_COUNTS, "remote_button_long_press"].map((c) => waitFor(c, 22, true)).join("") +
    String.raw`                    timeout: ${COUNT_TIMEOUT}
                  - variables:
                      first_count: "{{ wait.trigger.payload_json.command if wait.trigger is not none else '' }}"
                  # After the device's count, the fast count still decides if it comes.
                  - wait_for_trigger:
` +
    [...FAST_COUNTS, "remote_button_long_press"].map((c) => waitFor(c, 22, true)).join("") +
    String.raw`                    timeout: "{{ ${FAST_AFTER_DEVICE} if first_count in ${jinjaList(DEVICE_COUNTS)} else 0 }}"
                  - if: >-
                      {{ (wait.trigger.payload_json.command if wait.trigger is not none else first_count)
                         not in ['remote_button_fast_short_press', 'remote_button_short_press'] }}
                    then:
                      - stop: Not a single tap
          - choose:
` +
    gestureBranches() +
    String.raw`              # ---- HOLD: this run owns the whole ramp (a paddle-down, or a DIM1-Z's or FS1-Z's hold) ----
              - conditions: "{{ hold_candidate }}"
                sequence:
                  # A paddle-down is a hold once its hold event beats the tap release.
                  - wait_for_trigger:
` +
    waitFor("remote_button_long_press", 22) +
    waitFor("remote_button_short_release", 22) +
    String.raw`                    timeout: "{{ 0 if hold_on_event else 0.9 }}"
                  - if:
                      - >-
                        {{ hold_on_event or (wait.trigger is not none
                           and wait.trigger.payload_json.command == 'remote_button_long_press') }}
                    then:
                      - variables:
                          base: >-
                            {{ (expand(tgt_lights) | selectattr('state', 'eq', 'on')
                                | map(attribute='attributes.brightness') | reject('none')
                                | list | max | default(0)) | int(0) }}
                          dir: >-
                            {{ (1 if bi == 0 else -1) if is_paddle
                               else (-1 if base | int(0) > 127 else 1) }}
                          step: "{{ (hold_step | float * 2.55) | round(0) | int }}"
                          # Smooth: each light that takes a Zigbee2MQTT level move, with the
                          # topic its move goes to. A light group is looked through; a light
                          # moves when it is on Zigbee2MQTT, is not a Control4 device's, can
                          # dim, and is its device's only light. A Scene moves its lit lights.
                          move_to: >-
                            {% set ascii = '${PRINTABLE}' %}
                            {% set topic_base = z2m_base | trim or 'zigbee2mqtt' %}
                            {% set ns = namespace(d={}) %}
                            {% if btn.hold_style == 'smooth' %}
                              {% for s in expand(tgt_lights) if s.entity_id.startswith('light.')
                                 and (btn.mode != 'scene' or s.state == 'on') %}
                                {% set d = device_id(s.entity_id) %}
                                {% if d and device_attr(d, 'manufacturer') != 'Control4'
                                      and (state_attr(s.entity_id, 'supported_color_modes') or [])
                                          | reject('eq', 'onoff') | list | count > 0
                                      and device_entities(d) | select('match', 'light\\.') | list | count == 1 %}
                                  {% set ids = device_attr(d, 'identifiers') | map('last') | list %}
                                  {% set bulb = ids | select('match', 'zigbee2mqtt_0x[0-9a-fA-F]+$') | first | default('') %}
                                  {% set grp = ids | select('match', 'zigbee2mqtt_[0-9]+_[0-9]+$') | first | default('') %}
                                  {% if bulb %}
                                    {% set ns.d = dict(ns.d, **{s.entity_id: topic_base ~ '/' ~ bulb | replace('zigbee2mqtt_', '') ~ '/set'}) %}
                                  {% elif grp %}
                                    {# A group's identifier holds its base topic as character codes, joined: 3 digits from 100, else 2. #}
                                    {% set code = grp.split('_')[1] %}
                                    {% set c = namespace(i=0, t='') %}
                                    {% for _ in range(code | length) %}
                                      {% if c.i < code | length %}
                                        {% set w = 3 if code[c.i] == '1' else 2 %}
                                        {% set c.t = c.t ~ ascii[(code[c.i:c.i + w] | int) - 32] %}
                                        {% set c.i = c.i + w %}
                                      {% endif %}
                                    {% endfor %}
                                    {% set ns.d = dict(ns.d, **{s.entity_id: c.t ~ '/' ~ grp.split('_')[2] ~ '/set'}) %}
                                  {% endif %}
                                {% endif %}
                              {% endfor %}
                            {% endif %}
                            {{ ns.d }}
                          # The lights that step: a Stepped button's light targets; a Smooth
                          # button's lights (looked through) that take no move.
                          held: >-
                            {{ tgt_lights if btn.hold_style != 'smooth' else
                               expand(tgt_lights) | map(attribute='entity_id') | select('match', 'light\\.')
                               | reject('in', move_to | list) | list }}
                          # zigbee2mqtt lights get no fade time: Tuya dimmers
                          # (Moes etc.) reject the whole set with a transition.
                          step_lights: >-
                            {{ held | select('in', integration_entities('mqtt'))
                               | list }}
                          fade_lights: >-
                            {{ held | reject('in', integration_entities('mqtt'))
                               | list }}
                          # Where each light ramps from: the whole group from its brightest,
                          # so one level pulls a straggler in line; a Scene's lit lights each
                          # from their own level, keeping its spread (the off ones stay off).
                          ramp_from: >-
                            {% set ns = namespace(d={}) %}
                            {% for e in held %}
                              {% if btn.mode != 'scene' %}
                                {% set ns.d = dict(ns.d, **{e: base | int(0)}) %}
                              {% elif is_state(e, 'on') %}
                                {% set ns.d = dict(ns.d, **{e: state_attr(e, 'brightness') | int(0)}) %}
                              {% endif %}
                            {% endfor %}
                            {{ ns.d }}
                      # Smooth: the level move, in Zigbee's 0-254 a second, negative to dim.
                      # Brightening with every moved light off turns them on from the bottom.
                      - variables:
                          move_rate: "{{ ((hold_rate | float * 2.55) | round(0) | int) * (dir | int) }}"
                          move_key: >-
                            {{ 'brightness_move_onoff' if dir | int > 0 and btn.mode != 'scene'
                               and move_to | list | select('is_state', 'on') | list | count == 0
                               else 'brightness_move' }}
                          # A lost release: every move has reached its end by then.
                          move_secs: "{{ 255 / ([move_rate | int | abs, 1] | max) + 1 }}"
                      # Dimming lights that are all off would turn them on at the floor.
                      - condition: >-
                          {{ (ramp_from | count > 0 or move_to | count > 0)
                             and (dir | int > 0 or base | int(0) > 0) }}
                      - repeat:
                          for_each: "{{ move_to.values() | unique | list }}"
                          sequence:
                            - action: mqtt.publish
                              continue_on_error: true
                              data:
                                topic: "{{ repeat.item }}"
                                payload: "{{ {move_key: move_rate | int} | to_json }}"
                      - if: "{{ ramp_from | count > 0 }}"
                        then:
                          - repeat:
                              sequence:
                                # One ABSOLUTE level per light per tick, one call per level.
                                - variables:
                                    moves: >-
                                      {% set ns = namespace(g={}) %}
                                      {% for e, f in ramp_from.items() %}
                                        {% set l = [[f | int + (dir | int) * (step | int) * repeat.index,
                                                     3] | max, 255] | min %}
                                        {% set k = l ~ '|' ~ (e in fade_lights) %}
                                        {% set ns.g = dict(ns.g, **{k: ns.g.get(k, []) + [e]}) %}
                                      {% endfor %}
                                      {% set out = namespace(l=[]) %}
                                      {% for k, es in ns.g.items() %}
                                        {% set p = k.split('|') %}
                                        {% set out.l = out.l + [{'lights': es, 'brightness': p[0] | int, 'fade': p[1] == 'True'}] %}
                                      {% endfor %}
                                      {{ out.l }}
                                - repeat:
                                    for_each: "{{ moves }}"
                                    sequence:
                                      - if: "{{ repeat.item.fade }}"
                                        then:
                                          - action: light.turn_on
                                            target:
                                              entity_id: "{{ repeat.item.lights }}"
                                            data:
                                              brightness: "{{ repeat.item.brightness }}"
                                              transition: "{{ hold_tick }}"
                                        else:
                                          - action: light.turn_on
                                            target:
                                              entity_id: "{{ repeat.item.lights }}"
                                            data:
                                              brightness: "{{ repeat.item.brightness }}"
                                - wait_for_trigger:
` +
    waitFor("remote_button_long_release", 36) +
    String.raw`                                  timeout: "{{ hold_tick }}"
                              until:
                                # Stop on the release, heard or missed while the lights answered
                                # this step. The backstop when the release frame is lost:
                                # full / minimum brightness for every stepped light, or with
                                # moves running, once every move has reached its end.
                                - >-
                                  {% set starts = ramp_from.values() | list %}
                                  {% set raw = (starts | min if dir | int > 0 else starts | max) | int
                                     + (dir | int) * (step | int) * repeat.index %}
                                  {{ wait.trigger is not none
                                     or ${LET_GO}
                                     or (move_to | count == 0 and (raw <= 3 or raw >= 255 or repeat.index >= 60))
                                     or (move_to | count > 0 and repeat.index * (hold_tick | float) >= move_secs | float) }}
                        else:
                          # Smooth only: the lights ramp by themselves until the release,
                          # unless it came while the moves were sent.
                          - if: "{{ not ${LET_GO} }}"
                            then:
                              - wait_for_trigger:
` +
    waitFor("remote_button_long_release", 34) +
    String.raw`                                timeout: "{{ move_secs }}"
                      # Smooth: the lights stop where they are.
                      - repeat:
                          for_each: "{{ move_to.values() | unique | list }}"
                          sequence:
                            - action: mqtt.publish
                              continue_on_error: true
                              data:
                                topic: "{{ repeat.item }}"
                                payload: "{{ {'brightness_move': 'stop'} | to_json }}"
` +
    FAN_HOLD_BRANCH +
    String.raw`              # ---- TAP: this button's mode, driving the group as one ----
              # (A Scene's tap is its Tap action, above: without one it does nothing.)
              - conditions: "{{ (is_tap or early) and tgt | count > 0 and btn.mode != 'scene' }}"
                sequence:
                  - variables:
                      any_on: >-
                        {{ expand(tgt) | rejectattr('state', 'in', ['off', 'unavailable', 'unknown'])
                           | list | count > 0 }}
                      lit: >-
                        {{ expand(tgt_lights) | selectattr('state', 'eq', 'on')
                           | map(attribute='entity_id') | list }}
                      cur: >-
                        {{ (expand(tgt_lights) | selectattr('state', 'eq', 'on')
                            | map(attribute='attributes.brightness') | reject('none')
                            | list | max | default(0)) | int(0) }}
                      step: "{{ (tap_step | float * 2.55) | round(0) | int }}"
                      # Tap goes to full: a Toggle whose dimmest lit light is short of
                      # the full level (3 points' slack) brings the lights up, not off.
                      short_of_full: >-
                        {{ tap_full and btn.mode == 'toggle'
                           and (expand(tgt_lights) | selectattr('state', 'eq', 'on')
                                | map(attribute='attributes.brightness') | reject('none')
                                | list | min | default(255)) | int(255)
                               < (full_pct | float * 2.55) | round(0) | int - 3 }}
                  - choose:
                      - conditions: "{{ btn.mode == 'brighten' and lit | count > 0 }}"
                        sequence:
                          - action: light.turn_on
                            target:
                              entity_id: "{{ tgt_lights }}"
                            data:
                              brightness: "{{ [cur | int + step | int, 255] | min }}"
                      - conditions: >-
                          {{ btn.mode == 'dim' and lit | count > 0
                             and cur | int > (dim_floor | float * 2.55) }}
                        sequence:
                          - action: light.turn_on
                            target:
                              entity_id: "{{ tgt_lights }}"
                            data:
                              brightness: "{{ [cur | int - step | int, 3] | max }}"
                    default:
                      - variables:
                          want: >-
                            {%- if btn.mode in ['on', 'brighten'] -%}on
                            {%- elif btn.mode in ['off', 'dim', 'room_off'] -%}off
                            {%- elif short_of_full -%}on
                            {%- else -%}{{ 'off' if any_on else 'on' }}{%- endif -%}
                          # Night dim: lights come on at the night level (by day at the
                          # day level, if set, or 100 with Tap goes to full); 0 = their
                          # last brightness. The rest just on.
                          on_pct: >-
                            {%- if want != 'on' or tgt_lights | count == 0 -%}0
                            {%- elif tap_full or (dim_when not in ['', none] and is_state(dim_when, 'on')) -%}{{ full_pct }}
                            {%- else -%}{{ dim_day | int(0) }}{%- endif -%}
                      - if: "{{ on_pct | int(0) > 0 }}"
                        then:
                          - action: light.turn_on
                            target:
                              entity_id: "{{ tgt_lights }}"
                            data:
                              brightness_pct: "{{ on_pct }}"
                          - if: "{{ tgt | reject('in', tgt_lights) | list | count > 0 }}"
                            then:
                              - action: homeassistant.turn_on
                                target:
                                  entity_id: "{{ tgt | reject('in', tgt_lights) | list }}"
                        else:
                          - action: "homeassistant.turn_{{ want }}"
                            target:
                              entity_id: "{{ tgt }}"

      # ========================= LED FEEDBACK =========================
      - conditions: "{{ tid in ['led', 'boot', 'reload', 'led_bri'] and ieee != '' and paints_leds }}"
        sequence:
          # Settle: a group moves several entities inside a few hundred ms and
          # each is its own trigger. Every run decides from the state AFTER the
          # delay, so parallel runs agree and their writes are identical.
          - delay:
              seconds: "{{ 90 if tid == 'boot' else led_delay | float(0.3) }}"
          # This automation hears the device's buttons through its Control4
          # events entity (ADR 0005); say so when the device has none, e.g. its
          # Zigbee2MQTT instance runs an older extension.
          - if: "{{ tid in ['boot', 'reload'] }}"
            then:
${noEventsCheck(14)}          - variables:
              night_on_cfg: !input night_enabled
              night_brightness: !input night_brightness
              n_entity: !input night_entity
              n_start: !input night_start
              n_end: !input night_end
              needs_dark: !input night_needs_dark
              rl_in: !input room_lights
              rl: "{{ rl_in if rl_in | count > 0 else room_all }}"
              in_window: >-
                {% set t = now().strftime('%H:%M:%S') %}
                {# A time selector also takes 9:03: pad each part of both, so they compare with t as text. #}
                {% set w = namespace(l=[]) %}
                {% for v in [n_start, n_end] %}
                  {% set p = (v | string).split(':') + ['0'] %}
                  {% set w.l = w.l + [('0' ~ (p[0] | int(0)))[-2:] ~ ':' ~ ('0' ~ (p[1] | int(0)))[-2:] ~ ':' ~ ('0' ~ (p[2] | int(0)))[-2:]] %}
                {% endfor %}
                {% set s = w.l[0] %}{% set e = w.l[1] %}
                {{ (s <= t < e) if s <= e else (t >= s or t < e) }}
              # Night: while Night follows' entity is on, when it names one; else the window.
              night_time: "{{ is_state(n_entity, 'on') if n_entity not in ['', none] else in_window }}"
              rl_on: >-
                {% set c = namespace(n=0) %}
                {% for e in rl %}{% if is_state(e, 'on') %}{% set c.n = c.n + 1 %}{% endif %}{% endfor %}
                {{ c.n > 0 }}
              # The device's room in its own Night Mode (label room_night, same area).
              room_night: >-
                {% set a = device_attr(dev, 'area_id') %}
                {{ a is not none and label_entities('room_night') | select('match', 'input_boolean\\.')
                   | select('is_state', 'on') | map('area_id') | select('eq', a) | list | count > 0 }}
              is_night: "{{ night_on_cfg and (night_time or room_night) and not (needs_dark and rl_on) }}"
              fault_c: !input fault_colour
              match: !input led_match
              on_states: >-
                {{ ['on', 'open', 'opening', 'closing', 'unlocked', 'unlocking',
                    'playing', 'buffering', 'home', 'heat', 'cool', 'heat_cool',
                    'auto', 'dry', 'fan_only', 'armed_home', 'armed_away',
                    'armed_night', 'armed_vacation', 'armed_custom_bypass',
                    'triggered', 'pending', 'arming', 'cleaning', 'active'] }}
              on_bri: !input led_on_brightness
              off_bri: !input led_off_brightness
              press_c: !input pressed_colour
              # One led_status call per (colour, brightness, pressed), naming the LEDs
              # it applies to: the N in each picked colour select (led_N_... /
              # button_N_...); with none picked, the button's name (button_N), which
              # the extension maps to that button's LED for the model and its numbering.
              calls: >-
                {% set ns = namespace(groups={}) %}
                {% for b in buttons %}
                  {% set i = loop.index0 %}
                  {% set nums = namespace(l=[]) %}
                  {% for e in b.led %}
                    {% set m = e | regex_findall('(?:button|led)_([0-9]+)_') %}
                    {% if m %}{% set nums.l = nums.l + [m[0]] %}{% endif %}
                  {% endfor %}
                  {% if nums.l | count == 0 and i < led_buttons %}{% set nums.l = ['button_' ~ (i + 1)] %}{% endif %}
                  {% set w = b.watch if b.watch | count > 0 else
                       (room_all if b.mode in ['room_off', 'room_master'] else b.targets) %}
                  {# A Scene button's LED shows whether its Scene is Active, unless it has watches. #}
                  {% set scene = b.mode == 'scene' and b.watch | count == 0 %}
                  {% if nums.l | count > 0 and (w | count > 0 or scene) %}
                    {% set sts = w | map('states') | list %}
                    {% set faulted = sts | select('in', ['unavailable', 'unknown']) | list | count > 0 %}
                    {% if scene %}
                      {# The Scene: the entities of a Tap action that is one scene.apply. #}
                      {% set a = b.action[0] if b.action | count == 1 and b.action[0] is mapping else {} %}
                      {% set sc = ((a.get('data') or {}).get('entities') or {})
                         if a.get('action', a.get('service')) == 'scene.apply' else {} %}
                      {% set sc = sc if sc is mapping else {} %}
                      {# A Fault while it is no Scene, or names other lights than Targets. #}
                      {% set s = namespace(bad=sc | count == 0 or (sc | list | sort) != (w | unique | sort | list), ok=true) %}
                      {% for e, spec in sc.items() %}
                        {% set d = spec if spec is mapping else {'state': spec} %}
                        {# YAML reads an unquoted on / off as a boolean, as scene.apply allows. #}
                        {% set st = d.get('state') %}
                        {% set st = 'on' if st is sameas true else 'off' if st is sameas false else st %}
                        {% if st is none %}{% set s.bad = true %}{% endif %}
                        {% set lvl = d.get('brightness') if d.get('brightness') is not none
                           else (d.get('brightness_pct') | float * 2.55) if d.get('brightness_pct') is not none
                           else none %}
                        {% set v = state_attr(e, 'brightness') %}
                        {# Active: every target in its state, a light within 2 points (5.1 of 255) of its level. #}
                        {% if states(e) != st | string
                              or (lvl is not none and st == 'on' and e.startswith('light.')
                                  and (v is none or (v | float - lvl | float) | abs > 5.1)) %}
                          {% set s.ok = false %}
                        {% endif %}
                      {% endfor %}
                      {% set faulted = faulted or s.bad %}
                      {% set lit = s.ok and not s.bad %}
                    {% else %}
                      {% set c = namespace(n=0) %}
                      {% for st in sts %}
                        {% if st in on_states or (st | is_number and st | float > 0) %}{% set c.n = c.n + 1 %}{% endif %}
                      {% endfor %}
                      {% set lit = (c.n > 0) if match == 'any' else (c.n == sts | count) %}
                    {% endif %}
                    {% set nightc = b.night_on if lit else b.night_off %}
                    {# A night colour, once set, wins over everything - fault included. #}
                    {% if is_night and nightc != '(same as day)' %}
                      {% set want = [nightc, night_brightness | int] %}
                    {% elif faulted and fault_c != 'Treat as off' %}
                      {% set want = [fault_c, on_bri | int] %}
                    {% elif lit %}
                      {% set bri = on_bri | int %}
                      {% if follow %}
                        {% set lv = namespace(l=[]) %}
                        {% for e in w | select('is_state', 'on') %}
                          {% set v = state_attr(e, 'brightness') %}
                          {% set lv.l = lv.l + [100 if v is none else ((v | float(255)) / 2.55) | round(0) | int] %}
                        {% endfor %}
                        {% set bri = [lv.l | max | default(100), 5] | max %}
                      {% endif %}
                      {% set want = [b['on'], bri] %}
                    {% else %}
                      {% set want = [b['off'], off_bri | int] %}
                    {% endif %}
                    {% set pc = '' if press_c == '(same as the LED)' else press_c %}
                    {% set pb = (night_brightness if is_night else on_bri) | int %}
                    {% set key = want[0] ~ '|' ~ want[1] ~ '|' ~ pc ~ '|' ~ (pb if pc else 0) %}
                    {% set ns.groups = dict(ns.groups, **{key: (ns.groups.get(key, []) + nums.l) | unique | list}) %}
                  {% endif %}
                {% endfor %}
                {% set out = namespace(l=[]) %}
                {% for key, nums in ns.groups.items() %}
                  {% set parts = key.split('|') %}
                  {% set call = {'buttons': nums | sort | join(','), 'color': parts[0], 'brightness': parts[1] | int} %}
                  {% if parts[2] %}
                    {% set call = dict(call, pressed_color=parts[2], pressed_brightness=parts[3] | int) %}
                  {% endif %}
                  {% set out.l = out.l + [call] %}
                {% endfor %}
                {{ out.l }}
          - repeat:
              for_each: "{{ calls }}"
              sequence:
                - action: mqtt.publish
                  data:
                    topic: "{{ set_topic }}"
                    payload: "{{ {'led_status': repeat.item} | to_json }}"
                  continue_on_error: true
          # The backlight follows the night look too, when chosen (only writes a change).
          - variables:
              bl_on: !input night_backlight
              bl_night: !input night_backlight_level
              bl_day: !input day_backlight_level
              bl_entity: >-
                {{ device_entities(dev) | select('search', '^number\\..*_backlight_brightness$') | first | default('') }}
              bl_want: "{{ (bl_night if is_night else bl_day) | int }}"
          - if: >-
              {{ bl_on and bl_entity != '' and has_value(bl_entity)
                 and states(bl_entity) | float(-1) | round(0) != bl_want | float }}
            then:
              - action: number.set_value
                continue_on_error: true
                target:
                  entity_id: "{{ bl_entity }}"
                data:
                  value: "{{ bl_want }}"

      # An FS1-Z, fan or outlet gets no LED feedback (it has no LEDs this
      # automation drives), but the same check that this automation hears it.
      - conditions: "{{ tid in ['boot', 'reload'] and ieee != '' and not paints_leds }}"
        sequence:
          - delay:
              seconds: "{{ 90 if tid == 'boot' else 0 }}"
${noEventsCheck(10)}
  # ========================= ITS OWN LOAD =========================
  # Keep its own load on: once the load has been off 5 s, and on a start or a
  # reload after the LED feedback above (which waits 90 s after a start).
  - if: "{{ tid in ['keep_on', 'boot', 'reload'] and keep_on }}"
    then:
      - variables:
          keep_off: >-
            ${indented(keepOff("dev"), 12)}
            {{ keep_off }}
      - if: "{{ keep_off | count > 0 }}"
        then:
          - if: "{{ model == 'C4-SW120277' }}"
            then:
              - action: switch.turn_on
                target:
                  entity_id: "{{ keep_off }}"
            else:
              - action: light.turn_on
                target:
                  entity_id: "{{ keep_off }}"
                data:
                  brightness_pct: 100
  # Night dim: the dimmer's own Default On Brightness at the level Night dim
  # wants, while its paddle drives its load: on a change, a start, a reload and
  # the LED re-check. Each write waits for the dimmer to report it; a level that
  # changed meanwhile is written again (three tries).
  - if: >-
      {{ dim_when not in ['', none]
         and (tid in ['on_level', 'boot', 'reload'] or trigger.platform == 'time_pattern') }}
    then:
      - repeat:
          while:
            - >-
              ${indented(onLevel(RUN_ON_LEVEL), 14)}
              {{ repeat.index <= 3 and ${ON_LEVEL_OFF} }}
          sequence:
            - variables:
                own_level: >-
                  ${indented(onLevel(RUN_ON_LEVEL), 18)}
                  {{ {'entity': dob, 'level': on_level} }}
            - if: "{{ own_level.level is not none }}"
              then:
                - action: number.set_value
                  continue_on_error: true
                  target:
                    entity_id: "{{ own_level.entity }}"
                  data:
                    value: "{{ own_level.level }}"
                - wait_template: "{{ states(own_level.entity) | float(-1) | round(0) == own_level.level | float }}"
                  timeout: 5
`;

const doc = `blueprint:\n${DESC}${Array.from({length: N}, (_, i) => buttonSection(i + 1)).join("\n")}\n\n${GLOBALS}\n${VARIABLES}\n${TRIGGERS}\n${ACTIONS}`;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] ?? path.join(root, "blueprints", "c4_device.yaml");
fs.mkdirSync(path.dirname(out), {recursive: true});
fs.writeFileSync(out, doc, "utf8");
console.log(`wrote ${out} ${doc.split("\n").length} lines`);
