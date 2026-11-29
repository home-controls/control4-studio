// Generate blueprints/c4_remote.yaml - one automation per Control4 SR250 / SR260 remote.
//
//   node tools/gen-c4-remote.mjs [out]      (default: blueprints/c4_remote.yaml)
//
// docs/plans/remotes.md is the design. This part is the remote, its player and every key (#28); menus and the screen
// follow (#29, #30). The automation runs in parallel mode and no run waits: a press, and each repeat of a held key, is a
// run of its own that sends one command or runs one action and ends.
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
        media_player:
          name: Media player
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
`;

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

const VARIABLES = `variables:
  remote: !input remote
  preset: !input preset
  transport: !input transport
  given:
    remote_target: !input remote_target
    media_player: !input media_player
    volume_target: !input volume_target
  # An entity input left empty is [].
  remote_target: "{{ given.remote_target if given.remote_target is string else '' }}"
  media_player: "{{ given.media_player if given.media_player is string else '' }}"
  volume_target: "{{ given.volume_target if given.volume_target is string else '' }}"
  # Each key's command and action, by c4_remote's name for the key.
  keys:
${keyVars}
  # Each preset's command for a key; a key a preset leaves out sends nothing.
  presets:
${presetVars}
  # The key, as the remote's Control4 events entity names it, then by c4_remote's name.
  key: >-
    {% set ts = trigger.to_state if trigger.to_state is defined else none %}
    {% set b = ((ts.attributes.button if ts else '') or '') | string %}
    {{ ${y(RENAMED).replaceAll('"', "'")}.get(b, b) }}
  is_hold: "{{ trigger.id == 'hold' }}"
  repeats: "{{ key in ${list(REPEATS)} }}"
  has_action: "{{ key in keys and keys[key].action | count > 0 }}"
  own: "{{ ((keys[key].command if key in keys else '') or '') | string | trim }}"
  silenced: "{{ own | string | lower == 'none' }}"
  media_transport: "{{ transport == 'media_player' and key in ${list(Object.keys(TRANSPORT))} }}"
  # What the key sends to the remote entity: its own command, else the preset's (none for a transport key that goes to
  # the media player).
  command: >-
    {% if silenced %}{% elif own | string != '' %}{{ own }}{% elif not media_transport %}{{ presets.get(preset, {}).get(key, '') }}{% endif %}

# A held key repeats only if it is one of the keys that repeat and has no action: an action runs once per press.
condition:
  - "{{ not is_hold or (repeats and not has_action) }}"
`;

const actionBranches = KEYS.map((k) => `      - conditions: "{{ key == '${k}' and has_action }}"\n        sequence: !input ${k}_action`).join("\n");
const transportBranches = Object.entries(TRANSPORT)
    .map(
        ([k, action]) => `      - conditions: "{{ media_transport and key == '${k}' and not silenced and media_player != '' }}"
        sequence:
          - action: media_player.${action}
            target:
              entity_id: "{{ media_player }}"`,
    )
    .join("\n");

const ACTIONS = `action:
  - choose:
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

const HEADER = `# Generated by tools/gen-c4-remote.mjs: change the generator, not this file.
`;

const doc = `${HEADER}blueprint:\n${DESC}\n${GLOBALS}\n${TRIGGERS}\n${VARIABLES}\n${ACTIONS}`;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] ?? path.join(root, "blueprints", "c4_remote.yaml");
fs.mkdirSync(path.dirname(out), {recursive: true});
fs.writeFileSync(out, doc, "utf8");
console.log(`wrote ${out} ${doc.split("\n").length} lines`);
