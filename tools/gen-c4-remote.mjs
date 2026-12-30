// Generate blueprints/c4_remote.yaml - one automation per Control4 SR250 / SR260 remote.
//
//   node tools/gen-c4-remote.mjs [out]      (default: blueprints/c4_remote.yaml)
//
// docs/plans/remotes.md is the design. Built so far: the remote, its player and every key (#28), and the screen (#30);
// menus follow (#29). The automation runs in parallel mode: a press, and each repeat of a held key, is a run of its own
// that sends one command or runs one action and ends. A screen run works out the whole screen and sends what differs;
// only the run after a menu pick waits, to put the app back on line 2.
//
// Every key has a command and an action. The action, when set, runs instead of the command, once per press. A blank
// command is the preset's; `none` sends nothing. The volume keys go to the volume player when they have no command, and
// Play, Pause, Stop and the skips go to the media player when Transport says so. Only the navigation and volume keys
// (REPEATS) repeat while held.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

/** The remotes the picker offers, by the model_id Zigbee2MQTT gives Home Assistant (control4-z2m's contract). */
const MODELS = ["C4-SR250B", "C4-SR260"];

/** A key's name on a remote, where c4_remote's name for it differs (the SR260 names these three its own way). */
const RENAMED = {reverse: "rewind", forward: "fast_forward", volume_mute: "mute"};

/** The keys, in the sections the form shows them in: [c4_remote's name, what the key is called]. */
const SECTIONS = [
    {
        id: "navigation",
        name: "Arrows, Select and menus",
        icon: "mdi:arrow-all",
        keys: [
            ["up", "Up"],
            ["down", "Down"],
            ["left", "Left"],
            ["right", "Right"],
            ["select", "Select (OK)"],
            ["cancel", "Cancel (back)"],
            ["menu", "Menu"],
            ["control4", "Control4 (home)"],
            ["info", "Info"],
            ["guide", "Guide"],
        ],
    },
    {
        id: "transport",
        name: "Play, pause and skip",
        icon: "mdi:play-pause",
        keys: [
            ["play", "Play"],
            ["pause", "Pause"],
            ["stop", "Stop"],
            ["skip_back", "Skip back"],
            ["skip_forward", "Skip forward"],
            ["rewind", "Rewind (the SR260's Reverse)"],
            ["fast_forward", "Fast forward (the SR260's Forward)"],
            ["record", "Record"],
            ["dvr", "DVR"],
            ["prev", "Prev"],
        ],
    },
    {
        id: "volume",
        name: "Volume, channel and page",
        icon: "mdi:volume-high",
        keys: [
            ["volume_up", "Volume up"],
            ["volume_down", "Volume down"],
            ["mute", "Mute"],
            ["channel_up", "Channel up"],
            ["channel_down", "Channel down"],
            ["page_up", "Page up"],
            ["page_down", "Page down"],
        ],
    },
    {
        id: "colours",
        name: "Colour keys",
        icon: "mdi:palette",
        keys: [
            ["red", "Red"],
            ["green", "Green"],
            ["yellow", "Yellow"],
            ["blue", "Blue"],
        ],
    },
    {
        id: "digits",
        name: "Number pad",
        icon: "mdi:dialpad",
        keys: [...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => [`digit_${n}`, String(n)]), ["star", "*"], ["hash", "#"]],
    },
    {
        id: "activity",
        name: "Room off, Watch, Listen, List, I, II, III",
        icon: "mdi:remote-tv",
        keys: [
            ["room_off", "Room off"],
            ["watch", "Watch"],
            ["listen", "Listen"],
            ["list", "List"],
            ["i", "I (SR260)"],
            ["ii", "II (SR260)"],
            ["iii", "III (SR260)"],
        ],
    },
];
const KEYS = SECTIONS.flatMap((s) => s.keys.map(([key]) => key));

/** The keys that repeat while held: a held 5 types one 5, a held Play doesn't toggle on and off. */
const REPEATS = ["up", "down", "left", "right", "volume_up", "volume_down", "channel_up", "channel_down", "page_up", "page_down", "rewind", "fast_forward"];

/** The keys that go to the media player when Transport says so, and the media_player action each runs. */
const TRANSPORT = {play: "media_play", pause: "media_pause", stop: "media_stop", skip_back: "media_previous_track", skip_forward: "media_next_track"};

/** The keys that go to the volume player when they have no command of their own. */
const VOLUME = {volume_up: "Volume up", volume_down: "Volume down", mute: "Mute"};

const digits = (f) => Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => [`digit_${n}`, f(n)]));

/**
 * Each preset's command for a key, as its integration's remote.send_command spells it
 * (docs/guides/sr260-media-player.md, "Command strings"). A key a preset leaves out sends nothing.
 */
const PRESETS = {
    apple_tv: {
        label: "Apple TV (apple_tv)",
        short: "Apple TV",
        commands: {
            up: "up",
            down: "down",
            left: "left",
            right: "right",
            select: "select",
            play: "play",
            pause: "pause",
            stop: "stop",
            skip_forward: "next",
            skip_back: "previous",
            rewind: "skip_backward",
            fast_forward: "skip_forward",
            cancel: "menu",
            control4: "home",
            menu: "top_menu",
            channel_up: "channel_up",
            channel_down: "channel_down",
        },
    },
    android_tv: {
        label: "Android / Google TV (androidtv_remote)",
        short: "Android TV",
        commands: {
            up: "DPAD_UP",
            down: "DPAD_DOWN",
            left: "DPAD_LEFT",
            right: "DPAD_RIGHT",
            select: "DPAD_CENTER",
            play: "MEDIA_PLAY",
            pause: "MEDIA_PAUSE",
            stop: "MEDIA_STOP",
            skip_forward: "MEDIA_NEXT",
            skip_back: "MEDIA_PREVIOUS",
            rewind: "MEDIA_REWIND",
            fast_forward: "MEDIA_FAST_FORWARD",
            cancel: "BACK",
            control4: "HOME",
            menu: "MENU",
            info: "INFO",
            channel_up: "CHANNEL_UP",
            channel_down: "CHANNEL_DOWN",
            red: "PROG_RED",
            green: "PROG_GREEN",
            yellow: "PROG_YELLOW",
            blue: "PROG_BLUE",
            ...digits((n) => String(n)),
        },
    },
    roku: {
        label: "Roku (roku)",
        short: "Roku",
        commands: {
            up: "Up",
            down: "Down",
            left: "Left",
            right: "Right",
            select: "Select",
            // A Roku has no Pause: Play toggles.
            play: "Play",
            pause: "Play",
            rewind: "Rev",
            fast_forward: "Fwd",
            cancel: "Back",
            control4: "Home",
            info: "Info",
            channel_up: "ChannelUp",
            channel_down: "ChannelDown",
            ...digits((n) => `Lit_${n}`),
            star: "Lit_*",
            hash: "Lit_#",
        },
    },
};

for (const [name, preset] of Object.entries(PRESETS))
    for (const key of Object.keys(preset.commands)) if (!KEYS.includes(key)) throw new Error(`gen-c4-remote: preset ${name} names no key '${key}'`);
for (const key of [...REPEATS, ...Object.keys(TRANSPORT), ...Object.keys(VOLUME), ...Object.values(RENAMED)])
    if (!KEYS.includes(key)) throw new Error(`gen-c4-remote: no key '${key}'`);

/** A YAML double-quoted scalar (JSON's string syntax is YAML's). */
const y = JSON.stringify;

/** What a key's command input says it sends when left blank. */
function commandHelp(key) {
    const given = Object.values(PRESETS)
        .filter((p) => p.commands[key])
        .map((p) => `${p.short} ${p.commands[key]}`);
    const preset = given.length ? `the preset's (${given.join(", ")})` : "";
    const parts = [];
    if (VOLUME[key]) parts.push(`Blank: the volume player's ${VOLUME[key]}. A command here goes to the remote entity instead.`);
    else if (TRANSPORT[key])
        parts.push(`Blank: ${preset || "nothing"}, or the media player's ${key.replace("_", " ")} when Transport keys go to the media player.`);
    else parts.push(`Blank: ${preset || "nothing"}.`);
    parts.push("none: nothing.");
    if (REPEATS.includes(key)) parts.push("Repeats while the key is held.");
    return parts.join(" ");
}

function keyInputs(key, label) {
    return `        ${key}_command:
          name: ${y(`${label}: command`)}
          description: ${y(commandHelp(key))}
          default: ""
          selector:
            text: {}
        ${key}_action:
          name: ${y(`${label}: action`)}
          description: Runs instead of the command when set, once per press.
          default: []
          selector:
            action: {}`;
}

const keySections = SECTIONS.map(
    (s) => `    ${s.id}_section:
      name: ${y(s.name)}
      icon: ${s.icon}
      collapsed: true
      input:
${s.keys.map(([key, label]) => keyInputs(key, label)).join("\n")}`,
).join("\n");

/** A colour input (an [r, g, b] list), as c4_sr260_screen has it. */
const colourInput = (key, name, rgb) => `        ${key}:
          name: ${name}
          default: [${rgb.join(", ")}]
          selector:
            color_rgb: {}`;

/** The screen's inputs: the room name and line 2 on both remotes, the text colour on an SR260. */
const SCREEN_INPUTS = `    screen_section:
      name: Screen
      icon: mdi:card-text-outline
      collapsed: true
      input:
        room_name:
          name: Room name (line 1)
          description: Leave empty for the remote's Home Assistant area.
          default: ""
          selector:
            text: {}
        fallback_room:
          name: Room name when the remote has no area
          default: Home
          selector:
            text: {}
        room_helper:
          name: Current room helper
          description: >-
            An input_text naming an area. While it names one, line 1 shows that
            room instead (the Rooms menu sets it).
          default: []
          selector:
            entity:
              domain: input_text
        screen_player:
          name: Now playing from
          description: >-
            The media_player whose app line 2 shows. On an SR260 its playing or
            paused state also picks the text colour. Leave empty for no app (and
            the idle colour).
          default: []
          selector:
            entity:
              domain: media_player
        show_app:
          name: Show the player's app on line 2
          default: true
          selector:
            boolean: {}
        pick_return:
          name: Back to the app after a menu pick
          description: >-
            A pick in one of the remote's menus shows on line 2; after this long
            the app comes back. 0 keeps the pick.
          default: 5
          selector:
            number:
              min: 0
              max: 120
              unit_of_measurement: s
              mode: box
        max_length:
          name: Maximum characters
          description: >-
            Both lines are cut to this length. Measured on a C4-SR250B, a line
            shows 19 characters, and a 26-character one leaves it blank.
          default: 19
          selector:
            number:
              min: 4
              max: 40
              mode: box
    text_colour_section:
      name: Text colour (SR260)
      icon: mdi:format-color-text
      collapsed: true
      input:
${colourInput("playing_color", "Playing", [0, 255, 0])}
${colourInput("paused_color", "Paused", [255, 192, 0])}
${colourInput("idle_color", "Idle or off", [255, 255, 255])}
        alert_entities:
          name: Alert entities
          description: >-
            While any of these is on, open or unlocked (a door left unlocked at
            night, a leak), the text shows the alert colour at full brightness.
          default: []
          selector:
            entity:
              multiple: true
${colourInput("alert_color", "Alert colour", [255, 0, 0])}
        dark_entity:
          name: Dark
          description: >-
            While this is on (a "dark inside" binary sensor, a night mode
            toggle), the colours dim to the night level. Leave empty to never dim.
          default: []
          selector:
            entity:
              domain:
                - binary_sensor
                - input_boolean
                - switch
        night_level:
          name: Night level
          description: How bright the text is while it is dark, in percent of the colour.
          default: 40
          selector:
            number:
              min: 10
              max: 100
              step: 5
              unit_of_measurement: "%"
        night_level_entity:
          name: Night level helper
          description: An input_number (0-100) that sets the night level instead of the number above, to tune it from a dashboard.
          default: []
          selector:
            entity:
              domain: input_number
`;

/** How many menus a remote can have, and how many items of its own a menu can have. */
const MENUS = 6;
const ITEMS = 8;
/**
 * The keys that can show a menu: every key but those that move around a list on the screen (the arrows, OK, Cancel)
 * and those that repeat while held. Keys that can be a menu's, labelled as the form labels them; the keys most
 * likely to be given one (List, Watch, Listen, I, II, III, the colour keys) first.
 */
const MENU_FIRST = ["activity", "colours"];
const MENU_KEYS = [...MENU_FIRST.map((id) => SECTIONS.find((s) => s.id === id)), ...SECTIONS.filter((s) => !MENU_FIRST.includes(s.id))]
    .flatMap((s) => s.keys)
    .filter(([key]) => !["up", "down", "left", "right", "select", "cancel"].includes(key) && !REPEATS.includes(key));
/** The kinds of menu: what fills it, and what a pick does. */
const MENU_KINDS = [
    ["custom", "Items of your own, each running an action"],
    ["sources", "A media player's sources (apps or inputs)"],
    ["entities", "Entities: a pick switches one, or opens its levels, speeds or modes"],
    ["rooms", "Rooms: a pick switches the remote to that room (the room helper)"],
];

function menuSection(n) {
    const items = Array.from(
        {length: ITEMS},
        (_, i) => `        menu_${n}_item_${i + 1}:
          name: ${y(`Item ${i + 1}`)}
          description: ${y("Custom menus: the item's label on the screen. Leave empty for no item.")}
          default: ""
          selector:
            text: {}
        menu_${n}_action_${i + 1}:
          name: ${y(`Item ${i + 1}: action`)}
          default: []
          selector:
            action: {}`,
    ).join("\n");
    return `    menu_${n}_section:
      name: ${y(`Menu ${n}`)}
      icon: mdi:format-list-bulleted
      collapsed: true
      input:
        menu_${n}_key:
          name: Shown by
          description: The key that shows this menu, instead of its command, and instead of its action unless the switch below is on.
          default: none
          selector:
            select:
              options:
                - label: Not shown
                  value: none
${MENU_KEYS.map(([key, label]) => `                - label: ${y(label)}\n                  value: ${key}`).join("\n")}
        menu_${n}_action_first:
          name: Also run the key's action
          description: >-
            The key's action runs as well, once per press, before the menu
            shows: to turn on what the menu is for. Off, the action runs only
            while this menu has nothing to list.
          default: false
          selector:
            boolean: {}
        menu_${n}_title:
          name: Title
          description: The menu's title on the screen. Leave empty for the key's name.
          default: ""
          selector:
            text: {}
        menu_${n}_kind:
          name: What's in it
          default: custom
          selector:
            select:
              options:
${MENU_KINDS.map(([value, label]) => `                - label: ${y(label)}\n                  value: ${value}`).join("\n")}
${items}
        menu_${n}_player:
          name: Sources of
          description: Sources menus. Its sources are listed, the one playing first.
          default: []
          selector:
            entity:
              domain: media_player
        menu_${n}_exclude:
          name: Sources left out
          description: Sources menus. Sources not to list, separated by |.
          default: ""
          selector:
            text: {}
        menu_${n}_entities:
          name: Entities
          description: Entities menus. Each with its state; a dimmable light, fan or thermostat opens its settings.
          default: []
          selector:
            entity:
              multiple: true
        menu_${n}_follow_room:
          name: Follow the room
          description: >-
            Entities menus. While the room helper names another room, list that
            room's lights, switches, fans, thermostats and scenes instead.
          default: false
          selector:
            boolean: {}
        menu_${n}_areas:
          name: Rooms
          description: Rooms menus. The remote's own room is listed first, to switch back.
          default: []
          selector:
            area:
              multiple: true`;
}

const MENU_INPUTS = `    menus_section:
      name: Menus
      icon: mdi:menu
      collapsed: true
      input:
        menu_timeout:
          name: Menu timeout
          description: A menu nobody picks from (and no key pressed since) closes after this long.
          default: 60
          selector:
            number:
              min: 10
              max: 600
              unit_of_measurement: s
              mode: box
${Array.from({length: MENUS}, (_, i) => menuSection(i + 1)).join("\n")}
`;

const DESC = `  name: Control4 Remote (SR250 / SR260) - Zigbee2MQTT
  description: >-
    ONE automation per Control4 SR250 or SR260 remote on Zigbee2MQTT
    (control4-z2m): what every key does. Control4 Studio edits it by clicking a
    drawing of the remote; this form sets up the same inputs.


    PLAYER. Pick a preset for the player the keys drive (Apple TV, Android /
    Google TV, Roku), its remote entity, and the media player the volume keys
    and Mute go to. The preset gives every key its command, in the spelling the
    player's integration uses, so most keys need nothing typed.


    KEYS. Each key has a command and an action. A blank command is the
    preset's, a command typed in replaces it, and "none" sends nothing. An
    action, when set, runs instead of the command, once per press. The volume
    keys go to the volume player unless they have a command; Mute goes only to
    a player that can mute. Play, Pause, Stop and the skips can go to the media
    player instead of the remote entity (Transport keys). Only the arrows,
    Volume, Channel, Page, Rewind and Fast forward repeat while held; every
    other key acts once per press.


    SCREEN. Line 1 shows the room: the name typed in, else the room a room
    helper names, else the remote's Home Assistant area. Line 2 shows the app
    of the player it follows; after a pick in one of the remote's menus it
    shows the pick for a few seconds, then the app again. On an SR260 the text
    colour follows that player too (playing, paused, idle or off), dims while a
    Dark entity is on, and turns the alert colour while an alert entity is on,
    open or unlocked. Only what the remote would show differently is sent; the
    extension keeps each line and sends it again when the remote wakes.


    MENUS. Up to ${MENUS} menus on the remote's screen, each shown by a key you
    pick (instead of that key's command, and of its action unless the menu
    runs that first): items of your own, each
    running an action; a media player's sources; entities to switch, with a
    light's levels, a fan's speeds and a thermostat's modes one level down; or
    rooms to switch the remote to (kept in the room helper, which Entities
    menus can follow). A menu nobody picks from closes after the menu timeout.


    The SR260 calls Rewind, Fast forward and Mute Reverse, Forward and Mute
    (volume_mute); I, II and III are on the SR260 only.


    REQUIRED: the control4-z2m extension on every Zigbee2MQTT instance, with
    Zigbee2MQTT's Home Assistant integration on, and Home Assistant 2026.10 or
    later (event.received).


    Hears the remote through its "Control4 events" entity, which the control4-z2m
    extension adds with Zigbee2MQTT's Home Assistant integration on: update the
    extension before this blueprint.
  domain: automation
  input:
    remote_section:
      name: Remote and player
      icon: mdi:remote
      collapsed: false
      input:
        remote:
          name: Remote
          description: The SR250 or SR260 this automation is for.
          selector:
            device:
              filter:
${MODELS.map((m) => `                - integration: mqtt\n                  manufacturer: Control4\n                  model_id: ${m}`).join("\n")}
        preset:
          name: Player preset
          description: >-
            Gives every key its command for this kind of player. Custom: only
            the commands typed below.
          default: custom
          selector:
            select:
              options:
                - label: Custom
                  value: custom
${Object.entries(PRESETS)
    .map(([value, p]) => `                - label: ${y(p.label)}\n                  value: ${value}`)
    .join("\n")}
        remote_target:
          name: Remote entity
          description: The player's remote.* entity, which key commands are sent to. Leave empty to send none.
          default: []
          selector:
            entity:
              domain: remote
        transport:
          name: Transport keys
          description: >-
            Where Play, Pause, Stop, Skip back and Skip forward go when they
            have no command of their own.
          default: remote
          selector:
            select:
              options:
                - label: Their commands, to the remote entity
                  value: remote
                - label: Play, pause, stop and skip on the media player
                  value: media_player
        transport_player:
          name: Transport player
          description: The media_player that Play, Pause, Stop and the skips go to when Transport keys go to the media player.
          default: []
          selector:
            entity:
              domain: media_player
        volume_target:
          name: Volume player
          description: >-
            The media_player that Volume up, Volume down and Mute go to (a TV, an
            AV receiver, or the player itself). Leave empty to send none.
          default: []
          selector:
            entity:
              domain: media_player
${keySections}
${SCREEN_INPUTS}${MENU_INPUTS}`;

const GLOBALS = `mode: parallel
max: 30
max_exceeded: silent
`;

const TRIGGERS = `trigger:
  - trigger: event.received
    target:
      device_id: !input remote
    options:
      event_type:
        - remote_button_short_press
    id: press
  # Each tick of a held key (about every 100 ms).
  - trigger: event.received
    target:
      device_id: !input remote
    options:
      event_type:
        - remote_button_long_press
    id: hold
  # The screen: line 1 when the room may have changed, line 2 and the text colour when what picks them changes.
  - trigger: homeassistant
    event: start
    id: start
  - trigger: event
    event_type: device_registry_updated
    event_data:
      action: update
      device_id: !input remote
    id: room
  - trigger: event
    event_type: area_registry_updated
    id: room
  - trigger: state
    entity_id: !input room_helper
    id: room
  - trigger: state
    entity_id: !input screen_player
    to: ~
    id: screen
  - trigger: state
    entity_id: !input screen_player
    attribute: app_name
    id: screen
  - trigger: state
    entity_id: !input screen_player
    attribute: source
    id: screen
  - trigger: state
    entity_id: !input alert_entities
    to: ~
    id: screen
  - trigger: state
    entity_id: !input dark_entity
    to: ~
    id: screen
  - trigger: state
    entity_id: !input night_level_entity
    to: ~
    id: screen
  # A pick in one of the remote's menus, which the extension shows on line 2.
  - trigger: event.received
    target:
      device_id: !input remote
    options:
      event_type:
        - remote_menu_select
    id: pick
`;

const keyVars = KEYS.map((k) => `    ${k}:\n      command: !input ${k}_command\n      action: !input ${k}_action`).join("\n");
const presetVars = Object.entries(PRESETS)
    .map(
        ([name, p]) =>
            `    ${name}:\n${Object.entries(p.commands)
                .map(([k, c]) => `      ${k}: ${y(c)}`)
                .join("\n")}`,
    )
    .join("\n");
const list = (keys) => `[${keys.map((k) => `'${k}'`).join(", ")}]`;

/** `text` with every line indented by `n` spaces. */
const indent = (text, n) =>
    text
        .split("\n")
        .map((l) => (l ? " ".repeat(n) + l : l))
        .join("\n");
/** A variable written as a folded block, its template indented under it. */
const folded = (name, template) => `${name}: >-\n${indent(template.trim(), 2)}`;

// ---------------------------------------------------------------- the menus (#29)
//
// No run waits for the user. A key with a menu shows it with a tag (`menu_<n>`); a pick is a run of its own that
// finds the menu by that tag and the item by its position, reading the menu's list again as the show did. An Entities
// pick on a dimmable light, a fan or a thermostat shows its settings with the tag `levels:<entity>`, and that pick is
// routed the same way. A list nobody picks from is closed after menu_timeout, unless the remote sent anything since.

const IEEE_TPL = String.raw`{{ ((device_attr(remote, 'identifiers') or []) | map('last') | select('search', '^zigbee2mqtt_0x')
    | first | default('')) | replace('zigbee2mqtt_', '') }}`;

/** The remote's own area, and the area the room helper names (else its own). */
const ROOM_VARS = `home_area: "{{ area_id(remote) or '' }}"
${folded(
    "current_area",
    String.raw`{%- set h = states(room_helper) if room_helper else '' -%}
{{ h if h not in ['', 'unknown', 'unavailable'] and area_name(h) else home_area }}`,
)}`;

/** Whether a menu has anything to list: items, a player, entities of its own (following the room swaps them), rooms. */
const HAS_CONTENT = String.raw`((m.kind == 'custom' and m.item_labels | map('string') | map('trim') | reject('eq', '') | list | count > 0)
   or (m.kind == 'sources' and m.player is string and m.player != '')
   or (m.kind == 'entities' and (m.entities or []) | count > 0)
   or (m.kind == 'rooms' and (m.areas or []) | count > 0))`;

/** The top-level menu variables: the pick's tag and position, and which menu (1-6) a press or a pick is for; 0 for none. */
const MENU_VARIABLES = `  ${folded(
    "pick_tag",
    String.raw`{%- set ts = trigger.to_state if trigger.to_state is defined and trigger.id == 'pick' else none -%}
{{ ((ts.attributes.tag if ts else '') or '') | string }}`,
)
    .split("\n")
    .join("\n  ")}
  ${folded(
      "picked_index",
      String.raw`{%- set ts = trigger.to_state if trigger.to_state is defined and trigger.id == 'pick' else none -%}
{{ (ts.attributes.selected_index if ts else -1) | int(-1) }}`,
  )
      .split("\n")
      .join("\n  ")}
  # A press: the first menu on the key that has anything to list. A pick: the menu its tag names.
  ${folded(
      "menu_n",
      String.raw`{%- if trigger.id == 'press' -%}
  {%- set ns = namespace(n=0) -%}
  {%- for m in menus -%}
    {%- if ns.n == 0 and m.key == key and ${HAS_CONTENT} -%}{%- set ns.n = loop.index -%}{%- endif -%}
  {%- endfor -%}
  {{ ns.n }}
{%- elif pick_tag is match('^menu_[1-${MENUS}]$') -%}
  {{ pick_tag[5:] | int }}
{%- else -%}
  0
{%- endif -%}`,
  )
      .split("\n")
      .join("\n  ")}
`;

/** What a menu lists, as values a pick acts on: item positions, source names, entity ids or area ids. */
const MENU_VALUES = String.raw`{%- if m.kind == 'custom' -%}
  {%- set ns = namespace(out=[]) -%}
  {%- for t in m.item_labels -%}{%- if t | string | trim != '' -%}{%- set ns.out = ns.out + [loop.index0] -%}{%- endif -%}{%- endfor -%}
  {{ ns.out }}
{%- elif m.kind == 'sources' -%}
  {%- set p = m.player if m.player is string else '' -%}
  {%- set ex = (m.exclude | string).split('|') | map('trim') | reject('eq', '') | list -%}
  {%- set ns = namespace(out=[]) -%}
  {%- for s in ((state_attr(p, 'source_list') if p else []) or []) -%}
    {%- if (s | replace('\xa0', ' ')) not in ex -%}{%- set ns.out = ns.out + [s] -%}{%- endif -%}
  {%- endfor -%}
  {{ ns.out }}
{%- elif m.kind == 'entities' -%}
  {%- if m.follow_room and current_area and current_area != home_area -%}
    {{ area_entities(current_area) | select('match', '^(light|switch|fan|climate|scene|script|input_boolean)\.') | list }}
  {%- else -%}
    {{ m.entities or [] }}
  {%- endif -%}
{%- elif m.kind == 'rooms' -%}
  {{ ([home_area] if home_area else []) + ((m.areas or []) | reject('eq', home_area) | list) }}
{%- else -%}
  []
{%- endif -%}`;

/** Each listed value's label: an item's own, a source's name, a room's (> marks the one it's in), an entity with its state. */
const MENU_LABELS = String.raw`{%- set ns = namespace(out=[]) -%}
{%- for v in values -%}
  {%- if m.kind == 'custom' -%}
    {%- set label = m.item_labels[v] | string | trim -%}
  {%- elif m.kind == 'sources' -%}
    {%- set label = v | replace('\xa0', ' ') -%}
  {%- elif m.kind == 'rooms' -%}
    {%- set label = ('> ' if v == current_area else '') ~ (area_name(v) or v) -%}
  {%- else -%}
    {%- set dom = v.split('.')[0] -%}
    {%- set name = state_attr(v, 'friendly_name') or v -%}
    {%- set area = area_name(v) -%}
    {%- if area and name.startswith(area ~ ' ') and name | length > area | length + 1 -%}{%- set name = name[area | length + 1:] -%}{%- endif -%}
    {%- set s = states(v) -%}
    {%- if s == 'unavailable' -%}
      {%- set label = '- ' ~ name -%}
    {%- elif dom == 'sensor' -%}
      {%- set n = s | float(none) -%}
      {%- set label = ((n | round(0) | int) ~ (state_attr(v, 'unit_of_measurement') or '') if n is not none else s) ~ ' ' ~ name -%}
    {%- elif dom == 'climate' -%}
      {%- set cur = state_attr(v, 'current_temperature') -%}
      {%- set label = s | capitalize ~ ((' ' ~ (cur | float(0) | round(0) | int) ~ '°') if cur is not none else '') ~ ' ' ~ name -%}
    {%- elif dom in ['scene', 'script'] -%}
      {%- set label = name -%}
    {%- else -%}
      {%- set label = ('On  ' if s == 'on' else 'Off ') ~ name -%}
    {%- endif -%}
  {%- endif -%}
  {%- set ns.out = ns.out + [label | replace('|', '/')] -%}
{%- endfor -%}
{{ ns.out }}`;

/** Where the cursor starts: on the source playing, or the room the remote is in; else at the top. */
const MENU_START = String.raw`{%- if m.kind == 'sources' -%}
  {%- set p = m.player if m.player is string else '' -%}
  {%- set cur = (state_attr(p, 'source') or state_attr(p, 'app_name')) if p else none -%}
{%- elif m.kind == 'rooms' -%}
  {%- set cur = current_area -%}
{%- else -%}
  {%- set cur = none -%}
{%- endif -%}
{%- set ns = namespace(i=0) -%}
{%- for v in values -%}{%- if cur is not none and v == cur -%}{%- set ns.i = loop.index0 -%}{%- endif -%}{%- endfor -%}
{{ ns.i }}`;

/** A menu's title: its own, else the name of the key that shows it. */
const MENU_KEY_NAMES = `{${MENU_KEYS.map(([key, label]) => `'${key}': '${label.replace(/ \(SR260\)$/, "")}'`).join(", ")}}`;
const MENU_TITLE = `{{ (m.title | string | trim) or ${MENU_KEY_NAMES}.get(m.key, 'Menu') }}`;

/** Whether an Entities pick opens settings: a dimmable light, a fan or a thermostat. */
const SUB_HAS = String.raw`{{ picked is string and (picked.split('.')[0] in ['fan', 'climate']
   or (picked.startswith('light.') and (state_attr(picked, 'supported_color_modes') or ['onoff']) | reject('in', ['onoff']) | list | count > 0)) }}`;

/** A light's, fan's or thermostat's settings, as [token, label]: the token says what a pick does; > marks the current one. */
const SUB_OPTIONS = String.raw`{%- set ns = namespace(o=[]) -%}
{%- if target.startswith('light.') -%}
  {%- set on = is_state(target, 'on') -%}
  {%- set cur = ((state_attr(target, 'brightness') | int(0)) * 100 / 255) | round(0) | int -%}
  {%- set ns.o = ns.o + [['off', ('> ' if not on else '') ~ 'Off']] -%}
  {%- for b in [25, 50, 75, 100] -%}
    {%- set ns.o = ns.o + [['bri:' ~ b, ('> ' if on and (cur - b) | abs < 13 else '') ~ b ~ '%']] -%}
  {%- endfor -%}
{%- elif target.startswith('fan.') -%}
  {%- set pct = state_attr(target, 'percentage') | int(0) -%}
  {%- set on = is_state(target, 'on') -%}
  {%- set ns.o = ns.o + [['off', ('> ' if not on else '') ~ 'Off']] -%}
  {%- set step = state_attr(target, 'percentage_step') | float(0) -%}
  {%- set speeds = ((100 / step) | round(0) | int) if step > 0 else 0 -%}
  {%- for i in range(1, speeds + 1) -%}
    {%- set pv = (i * step) | round(0) | int -%}
    {%- set ns.o = ns.o + [['pct:' ~ pv, ('> ' if on and (pct - pv) | abs < step / 2 else '') ~ 'Speed ' ~ i ~ ' (' ~ pv ~ '%)']] -%}
  {%- endfor -%}
  {%- if speeds == 0 -%}{%- set ns.o = ns.o + [['on', ('> ' if on else '') ~ 'On']] -%}{%- endif -%}
  {%- for m in state_attr(target, 'preset_modes') or [] -%}
    {%- set ns.o = ns.o + [['preset:' ~ m, ('> ' if state_attr(target, 'preset_mode') == m else '') ~ m | capitalize]] -%}
  {%- endfor -%}
  {%- if state_attr(target, 'current_direction') -%}
    {%- set ns.o = ns.o + [['reverse', 'Reverse (' ~ state_attr(target, 'current_direction') ~ ')']] -%}
  {%- endif -%}
{%- elif target.startswith('climate.') -%}
  {%- set t = state_attr(target, 'temperature') -%}
  {%- if t is not none -%}
    {%- set ns.o = ns.o + [['temp:1', 'Warmer (' ~ ((t | float + 1) | round(0) | int) ~ '°)'], ['temp:-1', 'Cooler (' ~ ((t | float - 1) | round(0) | int) ~ '°)']] -%}
  {%- endif -%}
  {%- for m in state_attr(target, 'hvac_modes') or [] -%}
    {%- set ns.o = ns.o + [['hvac:' ~ m, ('> ' if is_state(target, m) else '') ~ m | replace('_', '/') | capitalize]] -%}
  {%- endfor -%}
  {%- for m in state_attr(target, 'fan_modes') or [] -%}
    {%- set ns.o = ns.o + [['fanmode:' ~ m, ('> ' if state_attr(target, 'fan_mode') == m else '') ~ 'Fan ' ~ m]] -%}
  {%- endfor -%}
{%- endif -%}
{{ ns.o }}`;

/** Where a settings list's cursor starts: on the current setting (marked >), else at the top. */
const SUB_START = String.raw`{%- set ns = namespace(i=-1) -%}
{%- for o in options -%}{%- if ns.i < 0 and o[1].startswith('> ') -%}{%- set ns.i = loop.index0 -%}{%- endif -%}{%- endfor -%}
{{ [ns.i, 0] | max }}`;

/** Shows a list (`tag` a template), then closes it after menu_timeout if the remote sent nothing since. */
const showList = (title, labels, start, tag) => `- action: mqtt.publish
  data:
    topic: "control4/{{ ieee }}/set"
    payload: >-
      {{ {'show_list': {'title': (${title}), 'items': (${labels}), 'selected_index': (${start} | int(0)), 'tag': (${tag})}} | to_json }}
- delay:
    seconds: "{{ menu_timeout | int(60) }}"
# Nothing since (no pick, no key): off the screen, or the extension shows it again each time the remote wakes.
- if: "{{ states(trigger.entity_id) == trigger.to_state.state }}"
  then:
    - action: mqtt.publish
      data:
        topic: "control4/{{ ieee }}/set"
        payload: '{"close_list": true}'`;

/** A press of a key with a menu: wake a sleeping player for its sources, then show the menu. */
const SHOW_MENU = `- variables:
    ieee: >-
${indent(IEEE_TPL, 6)}
    m: "{{ menus[menu_n - 1] }}"
${indent(ROOM_VARS, 4)}
# A player that is asleep (an Apple TV) reports no sources: wake it, and give it a little while.
- if: "{{ m.kind == 'sources' and m.player is string and m.player != '' and (state_attr(m.player, 'source_list') or []) | count == 0 }}"
  then:
    - action: media_player.turn_on
      target:
        entity_id: "{{ m.player }}"
    - wait_template: "{{ (state_attr(m.player, 'source_list') or []) | count > 0 }}"
      timeout: "00:00:20"
      continue_on_timeout: true
- variables:
${indent(folded("values", MENU_VALUES), 4)}
${indent(folded("labels", MENU_LABELS), 4)}
${indent(folded("start", MENU_START), 4)}
    title: "${MENU_TITLE.replaceAll('"', '\\"')}"
- if: "{{ ieee == '' or values | count == 0 }}"
  then:
    - stop: Nothing to list
${showList("title", "labels", "start", "'menu_' ~ menu_n")}`;

/** What a pick in a light's, fan's or thermostat's settings does, by its token's verb. */
const SUB_VERBS = [
    ["off", "homeassistant.turn_off", ""],
    ["bri", "light.turn_on", 'brightness_pct: "{{ arg | int }}"'],
    ["on", "fan.turn_on", ""],
    ["pct", "fan.set_percentage", 'percentage: "{{ arg | int }}"'],
    ["preset", "fan.set_preset_mode", 'preset_mode: "{{ arg }}"'],
    ["reverse", "fan.set_direction", "direction: \"{{ 'reverse' if state_attr(target, 'current_direction') == 'forward' else 'forward' }}\""],
    ["temp", "climate.set_temperature", "temperature: \"{{ (state_attr(target, 'temperature') | float) + (arg | float) }}\""],
    ["hvac", "climate.set_hvac_mode", 'hvac_mode: "{{ arg }}"'],
    ["fanmode", "climate.set_fan_mode", 'fan_mode: "{{ arg }}"'],
]
    .map(
        ([verb, action, data]) => `      - conditions: "{{ verb == '${verb}' }}"
        sequence:
          - action: ${action}
            target:
              entity_id: "{{ target }}"${data ? `\n            data:\n              ${data}` : ""}`,
    )
    .join("\n");

/** Each custom menu item's action, as a choose branch (an action input can't be chosen by a template). */
const ITEM_BRANCHES = Array.from({length: MENUS}, (_, i) =>
    Array.from(
        {length: ITEMS},
        (_, j) => `          - conditions: "{{ m.kind == 'custom' and menu_n == ${i + 1} and picked == ${j} }}"
            sequence: !input menu_${i + 1}_action_${j + 1}`,
    ).join("\n"),
).join("\n");

/** A pick in one of c4_remote's menus (by its tag), or in the settings an Entities pick opened. */
const PICK_MENU = `- variables:
    ieee: >-
${indent(IEEE_TPL, 6)}
${indent(ROOM_VARS, 4)}
    p: "{{ picked_index }}"
- choose:
    # A light's, fan's or thermostat's settings: the token of the picked line says what to do.
    - conditions: "{{ pick_tag.startswith('levels:') }}"
      sequence:
        - variables:
            target: "{{ pick_tag[7:] }}"
${indent(folded("options", SUB_OPTIONS), 12)}
            token: "{{ options[p][0] if 0 <= p < options | count else '' }}"
            verb: "{{ token.split(':')[0] }}"
            arg: "{{ token.split(':', 1)[1] if ':' in token else '' }}"
        - choose:
${indent(SUB_VERBS, 4)}
    - conditions: "{{ menu_n > 0 }}"
      sequence:
        - variables:
            m: "{{ menus[menu_n - 1] }}"
${indent(folded("values", MENU_VALUES), 12)}
            picked: "{{ values[p] if 0 <= p < values | count else none }}"
        - if: "{{ picked is none }}"
          then:
            - stop: The pick is not on the list
        - choose:
${ITEM_BRANCHES}
          - conditions: "{{ m.kind == 'sources' }}"
            sequence:
              - action: media_player.select_source
                target:
                  entity_id: "{{ m.player }}"
                data:
                  source: "{{ picked }}"
          - conditions: "{{ m.kind == 'rooms' and room_helper != '' }}"
            sequence:
              - action: input_text.set_value
                target:
                  entity_id: "{{ room_helper }}"
                data:
                  value: "{{ '' if picked == home_area else picked }}"
          # A dimmable light, a fan or a thermostat: its settings, one level down. The screen stays on them.
          - conditions: >-
${indent(SUB_HAS, 14)}
            sequence:
              - variables:
                  target: "{{ picked }}"
${indent(folded("options", SUB_OPTIONS), 18)}
${indent(folded("start", SUB_START), 18)}
                  tname: "{{ (state_attr(picked, 'friendly_name') or picked) | string }}"
${indent(showList("tname", "options | map(attribute=1) | map('replace', '|', '/') | list", "start", "'levels:' ~ target"), 14)}
              - stop: The settings list was shown
          - conditions: "{{ m.kind == 'entities' and picked.split('.')[0] in ['scene', 'script'] }}"
            sequence:
              - action: homeassistant.turn_on
                target:
                  entity_id: "{{ picked }}"
          - conditions: "{{ m.kind == 'entities' and picked.split('.')[0] in ['light', 'switch', 'fan', 'input_boolean'] }}"
            sequence:
              - action: homeassistant.toggle
                target:
                  entity_id: "{{ picked }}"`;

const VARIABLES = `variables:
  remote: !input remote
  preset: !input preset
  transport: !input transport
  given:
    remote_target: !input remote_target
    transport_player: !input transport_player
    volume_target: !input volume_target
    room_helper: !input room_helper
    screen_player: !input screen_player
    dark_entity: !input dark_entity
    night_level_entity: !input night_level_entity
  # An entity input left empty is [].
  remote_target: "{{ given.remote_target if given.remote_target is string else '' }}"
  transport_player: "{{ given.transport_player if given.transport_player is string else '' }}"
  volume_target: "{{ given.volume_target if given.volume_target is string else '' }}"
  room_helper: "{{ given.room_helper if given.room_helper is string else '' }}"
  screen_player: "{{ given.screen_player if given.screen_player is string else '' }}"
  dark_entity: "{{ given.dark_entity if given.dark_entity is string else '' }}"
  night_level_entity: "{{ given.night_level_entity if given.night_level_entity is string else '' }}"
  room_name: !input room_name
  fallback_room: !input fallback_room
  show_app: !input show_app
  pick_return: !input pick_return
  max_length: !input max_length
  playing_color: !input playing_color
  paused_color: !input paused_color
  idle_color: !input idle_color
  alert_entities: !input alert_entities
  alert_color: !input alert_color
  night_level: !input night_level
  # Each key's command and action, by c4_remote's name for the key.
  keys:
${keyVars}
  # The rules' tables, as plain lists and mappings (Control4 Studio reads them from here):
  # each preset's command for a key (a key a preset leaves out sends nothing),
  presets:
${presetVars}
  # the keys that repeat while held,
  repeat_keys: ${list(REPEATS)}
  # the keys that go to the transport player when Transport says so, and the media_player action each runs,
  transport_keys:
${Object.entries(TRANSPORT)
    .map(([k, a]) => `    ${k}: ${a}`)
    .join("\n")}
  # and the remote's own names for the keys c4_remote names its own way.
  renamed:
${Object.entries(RENAMED)
    .map(([k, a]) => `    ${k}: ${a}`)
    .join("\n")}
  # The key, as the remote's Control4 events entity names it, then by c4_remote's name.
  key: >-
    {% set ts = trigger.to_state if trigger.to_state is defined else none %}
    {% set b = ((ts.attributes.get('button') if ts else '') or '') | string %}
    {{ renamed.get(b, b) }}
  is_hold: "{{ trigger.id == 'hold' }}"
  repeats: "{{ key in repeat_keys }}"
  has_action: "{{ key in keys and keys[key].action | count > 0 }}"
  own: "{{ ((keys[key].command if key in keys else '') or '') | string | trim }}"
  silenced: "{{ own | string | lower == 'none' }}"
  media_transport: "{{ transport == 'media_player' and key in transport_keys }}"
  # What the key sends to the remote entity: its own command, else the preset's (none for a transport key that goes to
  # the media player).
  command: >-
    {% if silenced %}{% elif own | string != '' %}{{ own }}{% elif not media_transport %}{{ presets.get(preset, {}).get(key, '') }}{% endif %}
  # The menus, as their inputs set them (their items' actions run from the choose below).
  menus:
${Array.from(
    {length: MENUS},
    (_, i) => `    - key: !input menu_${i + 1}_key
      title: !input menu_${i + 1}_title
      kind: !input menu_${i + 1}_kind
      item_labels:
${Array.from({length: ITEMS}, (_, j) => `        - !input menu_${i + 1}_item_${j + 1}`).join("\n")}
      player: !input menu_${i + 1}_player
      exclude: !input menu_${i + 1}_exclude
      entities: !input menu_${i + 1}_entities
      follow_room: !input menu_${i + 1}_follow_room
      areas: !input menu_${i + 1}_areas
      action_first: !input menu_${i + 1}_action_first`,
).join("\n")}
  menu_timeout: !input menu_timeout
${MENU_VARIABLES}
# A held key repeats only if it is one of the keys that repeat and has no action: an action runs once per press.
condition:
  - "{{ not is_hold or (repeats and not has_action) }}"
`;

const actionBranches = KEYS.map((k) => `      - conditions: "{{ key == '${k}' and has_action }}"\n        sequence: !input ${k}_action`).join("\n");
const transportBranches = Object.entries(TRANSPORT)
    .map(
        ([k, action]) => `      - conditions: "{{ media_transport and key == '${k}' and not silenced and transport_player != '' }}"
        sequence:
          - action: media_player.${action}
            target:
              entity_id: "{{ transport_player }}"`,
    )
    .join("\n");

const KEY_ACTIONS = `  - choose:
      # A key with a menu shows it, instead of its command. Its action runs first if the menu says so, else not at all.
      - conditions: "{{ menu_n > 0 }}"
        sequence:
          - if: "{{ has_action and menus[menu_n - 1].action_first }}"
            then:
              - choose:
${indent(actionBranches, 10)}
${indent(SHOW_MENU, 10)}
      # A key's action runs instead of its command.
${actionBranches}
      - conditions: "{{ command | string != '' and remote_target != '' }}"
        sequence:
          - action: remote.send_command
            target:
              entity_id: "{{ remote_target }}"
            data:
              command: "{{ [command | string] }}"
      - conditions: "{{ key == 'volume_up' and not silenced and volume_target != '' }}"
        sequence:
          - action: media_player.volume_up
            target:
              entity_id: "{{ volume_target }}"
      - conditions: "{{ key == 'volume_down' and not silenced and volume_target != '' }}"
        sequence:
          - action: media_player.volume_down
            target:
              entity_id: "{{ volume_target }}"
      # A player without mute (feature 8) gets nothing: Home Assistant refuses volume_mute on it.
      - conditions: >-
          {{ key == 'mute' and not silenced and volume_target != ''
             and ((state_attr(volume_target, 'supported_features') | int(0)) // 8) % 2 == 1 }}
        sequence:
          - action: media_player.volume_mute
            target:
              entity_id: "{{ volume_target }}"
            data:
              is_volume_muted: "{{ not (state_attr(volume_target, 'is_volume_muted') == true) }}"
${transportBranches}
`;

// The screen, from c4_sr250_room_display (line 1), c4_sr250_now_playing and c4_sr260_screen (line 2, the SR260's text
// colour). Each screen run works out the whole screen and sends only what differs from the remote's own text entities.
const SCREEN_ACTIONS = String.raw`  # At Home Assistant start the remote may not be known yet: wait until its entities are.
  - if: "{{ trigger.id == 'start' }}"
    then:
      - wait_template: >-
          {{ device_entities(remote) | map('states') | reject('in', ['unavailable']) | list | count > 0 }}
        timeout: "00:10:00"
        continue_on_timeout: false
  # After a menu pick, line 2 shows the pick for pick_return seconds (0 keeps it). A newer pick that is the remote's
  # last event by then keeps line 2 for itself.
  - if: "{{ trigger.id == 'pick' }}"
    then:
      - if: "{{ pick_return | int(0) <= 0 }}"
        then:
          - stop: The pick stays on line 2
      - delay:
          seconds: "{{ pick_return | int(0) }}"
      - if: >-
          {{ states(trigger.entity_id) != trigger.to_state.state
             and state_attr(trigger.entity_id, 'event_type') == 'remote_menu_select' }}
        then:
          - stop: A newer pick is on line 2
  - variables:
      # Zigbee2MQTT names the HA device zigbee2mqtt_<ieee>; the extension takes the screen on control4/<ieee>/set.
      ieee: >-
        {{ ((device_attr(remote, 'identifiers') or []) | map('last') | select('search', '^zigbee2mqtt_0x')
            | first | default('')) | replace('zigbee2mqtt_', '') }}
      sr260: "{{ device_attr(remote, 'model_id') == 'C4-SR260' }}"
      # The remote's own entities, which say what it shows now.
      room_entity: >-
        {{ device_entities(remote) | select('search', '^text\.\w*room_name$') | first | default('') }}
      source_entity: >-
        {{ device_entities(remote) | select('search', '^text\.\w*active_source$') | first | default('') }}
      color_entity: >-
        {{ device_entities(remote) | select('search', '^text\.\w*colou?r$') | first | default('') }}
      room_now: >-
        {% set t = states(room_entity) if room_entity else '' %}{{ '' if t in ['unknown', 'unavailable'] else t | trim }}
      line2_now: >-
        {% set t = states(source_entity) if source_entity else '' %}{{ '' if t in ['unknown', 'unavailable'] else t | trim }}
      # Line 1: the name typed in, else the room the helper names, else the remote's area, else the fallback.
      room_title: >-
        {% set r = room_name | string | trim %}
        {% set h = states(room_helper) if room_helper else '' %}
        {% if not r and h not in ['', 'unknown', 'unavailable'] %}{% set r = area_name(h) or '' %}{% endif %}
        {% if not r %}{% set r = area_name(remote) or '' %}{% endif %}
        {% if not r %}{% set r = fallback_room | string | trim %}{% endif %}
        {{ r[:max_length | int] | trim }}
      play_state: "{{ states(screen_player) if screen_player else 'off' }}"
      # Line 2: the player's app (or input source) while it is on.
      app_text: >-
        {% if play_state in ['off', 'standby', 'unavailable', 'unknown'] %}
        {% else %}
          {{ ((state_attr(screen_player, 'app_name') or state_attr(screen_player, 'source') or '') | string)[:max_length | int] | trim }}
        {% endif %}
      alert: >-
        {{ alert_entities | map('states') | select('in', ['on', 'open', 'unlocked']) | list | count > 0 }}
      dark: "{{ dark_entity != '' and is_state(dark_entity, 'on') }}"
      level: >-
        {% if night_level_entity %}
          {{ [[states(night_level_entity) | float(night_level), 0] | max, 100] | min }}
        {% else %}
          {{ night_level }}
        {% endif %}
      # The colour before dimming: alert first, then the player's state.
      base_color: >-
        {% if alert %}{{ alert_color }}
        {% elif play_state == 'playing' %}{{ playing_color }}
        {% elif play_state == 'paused' %}{{ paused_color }}
        {% else %}{{ idle_color }}{% endif %}
      # Dimmed while dark (never an alert), with each lit channel kept at least at the remote's lowest step (red and
      # green 0x20, blue 0x40), so the text never goes black.
      rgb: >-
        {% set k = (level | float(40)) / 100 if dark and not alert else 1 %}
        {% set ns = namespace(out=[]) %}
        {% for c in base_color %}
          {% set v = [[(c | float(0) * k) | round | int, 0] | max, 255] | min %}
          {% if c | int(0) > 0 %}{% set v = [v, 32 if loop.index < 3 else 64] | max %}{% endif %}
          {% set ns.out = ns.out + [v] %}
        {% endfor %}
        {{ ns.out }}
      color_hex: >-
        {% set hx = '0123456789abcdef' %}
        #{% for v in rgb %}{{ hx[v // 16] ~ hx[v % 16] }}{% endfor %}
      # The byte the remote stores (RGB332): red bits 7-5, green 4-2, blue 1-0.
      color_byte: "{{ (rgb[0] // 32) * 32 + (rgb[1] // 32) * 4 + rgb[2] // 64 }}"
      # The remote's colour now, as that byte: its entity holds "#rrggbb" or the byte; -1 when unknown.
      current_byte: >-
        {% set t = (states(color_entity) if color_entity else '') | trim %}
        {% if t is match('^#?[0-9a-fA-F]{6}$') %}
          {% set h = t[-6:] %}
          {{ ((h[0:2] | int(0, base=16)) // 32) * 32 + ((h[2:4] | int(0, base=16)) // 32) * 4 + (h[4:6] | int(0, base=16)) // 64 }}
        {% elif t is match('^[0-9]{1,3}$') %}
          {{ t | int }}
        {% else %}
          -1
        {% endif %}
  - if: "{{ ieee == '' }}"
    then:
      - stop: The remote has no Zigbee2MQTT address
  - if: "{{ room_now | string != room_title | string }}"
    then:
      - action: mqtt.publish
        data:
          topic: "control4/{{ ieee }}/set/room_name"
          payload: "{{ room_title }}"
  - if: "{{ sr260 and current_byte | int(-1) != color_byte | int }}"
    then:
      - action: mqtt.publish
        data:
          topic: "control4/{{ ieee }}/set/text_color"
          payload: "{{ color_hex }}"
  - if: "{{ show_app and line2_now | string != app_text | string }}"
    then:
      - action: mqtt.publish
        data:
          topic: "control4/{{ ieee }}/set/active_source"
          payload: "{{ app_text }}"
`;

const ACTIONS = `action:
  # A key: its menu, its action, or its command.
  - if: "{{ trigger.id in ['press', 'hold'] }}"
    then:
${indent(KEY_ACTIONS.trimEnd(), 4)}
  # A pick in one of the menus (or in the settings one opened): what it does. Line 2 is the screen's, below.
  - if: "{{ trigger.id == 'pick' and (menu_n > 0 or pick_tag.startswith('levels:')) }}"
    then:
${indent(PICK_MENU, 6)}
  # The screen, brought in line with what it should show.
  - if: "{{ trigger.id in ['start', 'room', 'screen', 'pick'] }}"
    then:
${indent(SCREEN_ACTIONS.trimEnd(), 4)}
`;

const HEADER = `# Generated by tools/gen-c4-remote.mjs: change the generator, not this file.
`;

const doc = `${HEADER}blueprint:\n${DESC}\n${GLOBALS}\n${TRIGGERS}\n${VARIABLES}\n${ACTIONS}`;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] ?? path.join(root, "blueprints", "c4_remote.yaml");
fs.mkdirSync(path.dirname(out), {recursive: true});
fs.writeFileSync(out, doc, "utf8");
console.log(`wrote ${out} ${doc.split("\n").length} lines`);
