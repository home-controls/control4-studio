# Blueprints and packages

This repository holds the Home Assistant side of the Control4 setup:

- **Blueprints** (`blueprints/`): automation templates. You fill in a form, Home Assistant makes the automation.
- **Packages** (`packages/`): ready-made scripts, sensors and automations you drop into your config.

They work with Control4 devices paired to Zigbee2MQTT through
[control4-z2m](https://github.com/home-controls/control4-z2m). That project is the Zigbee side: it teaches
Zigbee2MQTT to talk to the devices. Everything you do with them in Home Assistant lives here.

> **Moved here from control4-z2m.** Up to control4-z2m 0.4.1 the blueprints and packages were in that repository.
> They are the same files. If you installed them from there, nothing breaks, and you don't need to move or rename
> anything in Home Assistant.

## How the pieces fit together

```
Control4 device ──Zigbee──▶ Zigbee2MQTT + control4-z2m ──MQTT──▶ Home Assistant
                                                                   │
                                     blueprints and packages ──────┘  (from this repository)
```

- control4-z2m gives each device a **Control4 events** entity in Home Assistant. Button presses arrive there.
- The blueprints listen to that entity, and send commands back over MQTT on the shared `control4/…` topics. A
  device can be on any Zigbee2MQTT instance: the blueprints don't need to know which one.
- **Control4 Studio** (the add-on in this repository) is a visual editor for the `c4_device` blueprint, `c4_remote`,
  and the LED alerts (`c4_kp_led_notify`). You don't need it to use the blueprints, and you don't need the other
  blueprints to use Studio.

## Before you start

You need the control4-z2m extension running on **every** Zigbee2MQTT instance, with Zigbee2MQTT's Home Assistant
integration turned on. Update the extension before you update the blueprints: newer blueprints can listen for
events an older extension doesn't send yet.

## Installing the blueprints by hand

Control4 Studio installs `c4_device`, `c4_remote` and `c4_kp_led_notify` for you. For the others, or without Studio:

1. Copy the `.yaml` files from `blueprints/` to `/config/blueprints/automation/control4-z2m/` in Home Assistant.
   (Keep that folder name: automations already made from these blueprints point at it.)
2. Reload automations (**Developer tools → YAML → Automations**).
3. Make an automation from a blueprint: **Settings → Automations & scenes → Blueprints**.

To update, copy the new files over the old ones (or use **Re-import blueprint** on one you imported from a URL), then
reload automations. Your automations keep their settings.

## The blueprints

### `c4_device`: what each button on a wall device does

One automation per device. You pick a device, then set what each button does for a tap, double, triple and quadruple
tap, and a hold. It also paints the device's LEDs from the state of what they control.

**Devices it offers:** the DIM1-Z, APD120, FPD120, SW120277 and FS1-Z paddles, the KC120277, KP2, KP3 and KP6 keypads,
the KD120 keypad dimmer (a KD277 and a KD240 report as one), the 4SF120 fan controller, the LOZ-5S1-W and LOZ-5D1-W outlets and the V-ROSW120 receptacle. Each press wakes only its
own device's automation. An FPD120 is taken as an APD120 throughout (control4-z2m runs it as one): what this page says
of an APD120 holds for it.

**Button numbers:**

| Device | Buttons |
|---|---|
| Paddles (DIM1-Z, APD120, FPD120, SW120277, FS1-Z) | 1 = top half, 2 = bottom half |
| 4SF120 fan | 1-6 from the top: `top`, `high`, `medium_high`, `medium_low`, `low`, `off` |
| LOZ-5S1-W and LOZ-5D1-W outlets | 1 = `outlet_1`, 2 = `outlet_2` |
| V-ROSW120 receptacle | 1 = `button_1`, its one button |
| KC120277 keypad and KD120 keypad dimmer | `button_N`, by their `button_layout` and `button_numbering` in Zigbee2MQTT |

**A keypad dimmer's buttons.** A KD120 is a KC120277's keypad with a dimmer's load. Each button follows the button
behaviour select of its position from the top (`button_position_1_behaviour` to `button_position_7_behaviour`), and from
the factory each one toggles the load. Set a button's to `event_only` to have only `c4_device` decide what it does:
otherwise a tap does both, and a hold dims the load by itself, each hold the other way to the last, with no hold to dim
here. **Keep its own load on** works while every button is `event_only`; Night dim sets its Default On Brightness while
any button is not.

**Paddle halves.** Each half either drives the device's own load or only sends its presses to Home Assistant:

- **DIM1-Z:** both halves follow its **Paddle controls local load** switch.
- **APD120 and SW120277:** each half follows its own button behaviour select
  (`select.<device>_top_button_behaviour`, `select.<device>_bottom_button_behaviour`).
  - `event_only`: drives nothing. The half works like a keypad button, with targets, a Scene, hold-to-dim and its LED.
  - `load_on`, `load_off`, `toggle`, `momentary`: drive the load. The factory setting is top `load_on`, bottom
    `load_off`. A half with no select yet counts as its factory setting.
  - On an APD120, holding a `load_on` or `load_off` half ramps the load itself, and a `momentary` half dims while
    held. The SW120277 is a relay, so nothing ramps.
  - A half that drives its load gets no hold-to-dim from `c4_device`.

**Keep its own load on.** A DIM1-Z, APD120 or SW120277 whose load only powers smart bulbs (or a fan) can keep that
load on. While the device's setting says the paddle doesn't drive the load (**Paddle controls local load** off on a
DIM1-Z, both halves `event_only` on an APD120 or SW120277), `c4_device` turns the load back on (a dimmer's at 100 %)
once it has been off for 5 s, whatever turned it off. It checks again 90 s after Home Assistant starts and when
automations are reloaded.

**Holding a button** ramps its lights until you let go. On a keypad, fan or outlet button: bright lights go down, dim
lights go up. On a paddle: the top half brightens, the bottom half dims. Each button's **Hold style** says how:

- **Stepped** (the default): a new brightness every **Hold tick** (6 % every 0.4 s unless you change them). It works
  with any light, and it brings every light of the button to one level.
- **Smooth:** a Zigbee2MQTT level move. When the hold starts, `c4_device` sends `{"brightness_move": rate}` to each
  light's Zigbee2MQTT topic, and the lights ramp by themselves; letting go sends `{"brightness_move": "stop"}`. A
  Zigbee2MQTT group gets one message, so all its bulbs ramp together. **Smooth hold speed** sets the rate (25 %/s:
  about 4 s from the bottom to full). Each lit light moves from its own level, and lights that are off stay off. If
  every one of them is off, brightening turns them on from the bottom.

**What the Smooth hold needs:** lights on Zigbee2MQTT that take a level move, such as most Zigbee bulbs and Zigbee2MQTT
groups of them. A Home Assistant light group is looked through to the lights in it. Where each move goes:

- A Zigbee2MQTT group: `<base topic>/<group id>/set`. Zigbee2MQTT writes its base topic into the group's Home
  Assistant device, so a group on any Zigbee2MQTT instance needs nothing set.
- A bulb: `<base topic>/<IEEE address>/set`, with the base topic from the **Zigbee2MQTT base topic** setting
  (`zigbee2mqtt` unless you change it). Set it to the base topic of the instance that has the device's bulbs.

A Smooth button still steps the lights that can't take a move: a light that isn't on Zigbee2MQTT, a Control4 dimmer's
own load, an on/off light, and one light of a device that has several. A button with both kinds glides some lights,
steps the rest, and stops them all when you let go. Some dimmers on Zigbee2MQTT ignore `brightness_move` (several
Tuya-based ones do). `c4_device` can't tell them apart from other lights, so pick Stepped for those buttons.

**Holding a fan.** A button whose Targets have a fan and no light steps the fan's speed while held, one speed every
**Fan hold step** (0.8 s unless you change it): on a paddle the top steps up and the bottom down; on a keypad, fan or
outlet button it steps up from off or a low speed and down from a high one. Up from off starts at the lowest speed,
and down stops there, never off. Each step is one `fan.increase_speed` or `fan.decrease_speed`, and a hold takes no
more steps than the fan has speeds, in case the release is lost. A button with lights among its Targets ramps the
lights instead.

**LEDs.**

- On a DIM1-Z, APD120 or SW120277, button 1 lights the top LED and button 2 the bottom one.
- On an APD120 or SW120277, a painted LED shows the automation's colours instead of following the load. A half with
  no targets or watches is never painted, so its LED keeps following the load.
- The FS1-Z, the fan, the outlets and the receptacle have no LEDs `c4_device` drives. For those it only checks that it
  can hear them.

**Night.** With **Use a night look** on, each button's night colours apply at the night brightness at night: from
**Night starts** to **Night ends**, or, when **Night follows** names an entity (a house Night Mode `input_boolean` or
`schedule`), while that entity is on. The LEDs repaint as it turns on and off. A room's own Night Mode switch and
**Only once the room lights are off** apply either way.

**Room Night Mode.** A room can have its own Night Mode switch: an `input_boolean` with the label `room_night`, in
that room's area. While it is on, the room's devices show their night look by day too. Each button can give one tap
count (double, triple or quadruple) to **Room Night Mode** instead of its action: that tap turns on the switches of the
device's area and of the button's lights' areas, or turns them off when they all are on, turns the button's lights
off, has the rooms' devices repaint (the event `c4_led_refresh`), and blinks the device's LEDs three times: blue into
night, green back to normal, red when those rooms have no switch.

**Night dim.** While **Dim while this is on** is on (a house Night Mode, say), a tap that turns lights on brings them
on at the night level, and by day at the **Day level** if one is set. It covers the paddle's own load too: a DIM1-Z
or APD120 whose paddle drives its load gets the same level as its own **Default On Brightness**, never below its
**Min brightness**, and the Day level (or 100 %) by day. So the paddle comes on dim at night, and a hold ramps up from
there. `c4_device` sets it as the entity or the level changes, on start, on reload and at the LED re-check, and puts
it back if something else changes it.

**Tap goes to full** (in Dimming, off unless you turn it on). A tap that turns lights on (Toggle, On, Room master)
brings them to 100 %, not to their last brightness or the Day level. A Toggle tap on lights that are on but below
100 % (its dimmest lit light more than 3 points short of it) brings them all up to 100 % instead of turning them off,
and the next tap turns them off. A Room master tap still turns the room off while anything in it is on. While Night
dim's **Dim while this is on** is on, the night level stands for 100 %. With a multi-tap action on the button, a
Toggle tap that brings the lights up runs at once, as a tap toward ON does.

**Keeping the LEDs right.** `c4_device` repaints the LEDs whenever what they watch changes. It also re-checks them
every hour, or every 30 minutes (the **LED re-check** setting), in case Home Assistant missed a change. A re-check
that finds nothing new sends nothing over Zigbee. If a status frame doesn't get through, the extension resends it on
its own after 30 s, 2 min and 10 min, and repaints a device 20-30 s after it comes back from a power cut.

**If something's missing.** When a device has no **Control4 events** entity, `c4_device` raises a notification when
Home Assistant starts and when automations are reloaded. Usually that means the extension needs updating, or
Zigbee2MQTT's Home Assistant integration is off.

`c4_device` triggers on `event.received`, so it needs Home Assistant 2026.10 or later.

### `c4_remote`: an SR250 or SR260 remote

One automation per remote: every key, the menus on its screen, and the screen itself. Control4 Studio edits it (a page
per remote, with the remote drawn), and its form in Home Assistant sets up a remote just as well. No SR250 has been
tried yet: its tests replay recordings of what an SR250 sends.

- **Remote and player.** The remote (an SR250 or SR260), a **preset** (Apple TV, Android / Google TV, Roku or
  Custom), the player's `remote.*` entity that key commands go to, and the `media_player` the volume keys go to.
  **Transport keys** sends Play, Pause, Stop and the skips to a media player instead (`media_play`,
  `media_next_track`, …).
- **Keys**, a section per group (arrows and menus, transport, volume / channel / page, colour keys, digits, Room Off
  / Watch / Listen / List / I / II / III). Each key has a **command**: blank sends the preset's (the table in
  [guides/sr260-media-player.md](guides/sr260-media-player.md#command-strings)), `none` sends nothing. Each has an
  **action**, which runs instead of the command when set, once per press. Vol +/− and Mute go to the volume player
  when they have no command, and Mute only to a player that can mute. Only the arrows, volume, channel, page, rewind
  and fast forward repeat while held: a held 5 types one 5.
- **Menus**, up to six. Each has the key that shows it (instead of its command or action), a title (blank: the key's
  name), and what's in it. **Also run the key's action** runs the key's action as well, first, once per press: Watch
  turns the TV and the receiver on, then lists the TV's apps. Off, the action runs only while the menu has nothing to
  list.
  - **Items of your own:** up to eight, each a label and an action.
  - **A media player's sources** (its apps or inputs), opening on the one playing, with some left out (`HDMI 1|Settings`).
    A player that is asleep and reports none is turned on first.
  - **Entities**, each line with its state ("On  Lamp", "21°C Temperature", "Heat 20° Hall"; an unavailable one is
    marked "- " so the lines keep their places). A pick toggles a switch or a light that doesn't dim, runs a scene or
    script, opens a dimmable light's levels, a fan's speeds and presets, or a thermostat's warmer, cooler and modes.
    **Follow the room** lists the room the room helper names instead, while it names another one.
  - **Rooms:** the remote's own room first, then the areas you pick; a pick sets the **room helper** (an `input_text`).
  A menu nobody picks from closes after **Menu timeout** (60 s), unless the remote sent anything meanwhile (a key
  press or a pick).
- **Screen.** Line 1 is the room: the name typed, else the room helper's area, else the remote's area, else the
  fallback name. Line 2 is the screen player's app while it is on, and after a menu pick shows the pick for a few
  seconds (**Back to the app after a menu pick**; 0 keeps it). It sends only what the remote would show differently.
- **Text colour (SR260).** One colour each for playing, paused and idle or off; an alert colour, at full brightness,
  while any alert entity is on, open or unlocked; and dimmed to a night level (a percentage, or an `input_number`)
  while the **Dark** entity is on. The remote has 8 levels of red and green and 4 of blue, so not every step shows,
  and the text never dims to black.

How it works: one automation, run in parallel (up to 30 runs), with no run waiting for the remote. Every list it shows
goes out with a tag (`menu_2`, or `levels:light.lamp` for a light's levels), and a pick is a run of its own that the
tag routes. So it needs control4-z2m 0.5.0 or later, which sends the tag back with a pick. Like `c4_device`, it
triggers on `event.received` (Home Assistant 2026.10 or later).

**Moving to it.** Control4 Studio moves a remote set up with the older blueprints below: every key does what it did, a
menu dispatcher a key opened becomes that key's menu, the Watch / Listen / List and colour-key menus become menus on
their keys, and the screen settings come over. It lists what can't move, and after the save it turns the older
automations off (none is deleted).

### The older SR250 and SR260 remote blueprints

They keep working, and are the way to set up a remote without `c4_remote`: one automation per purpose. Use one or the
other on a remote, not both.

| Blueprint | What it does | Remotes |
|---|---|---|
| `c4_sr250_room_display` | Shows the room name on the LCD | SR250, SR260 |
| `c4_sr250_now_playing` | Shows what a media player is playing | SR250, SR260 |
| `c4_sr250_menu` | List menus, such as Watch | SR250, SR260 |
| `c4_sr250_color_menus` | Menus on the coloured keys | SR250, SR260 |
| `c4_sr250_media_player` | Media keys drive a media player | SR250 |
| `c4_sr260_media_player` | Media keys drive a media player | SR260 |
| `c4_sr260_menu_dispatcher` | A menu of your own, each item running something | SR260 |
| `c4_sr260_screen` | LCD colour and now playing (below) | SR260 |

To set up an SR260 for a TV or streamer, follow [guides/sr260-media-player.md](guides/sr260-media-player.md): with
`c4_remote`, or with these.

The menu and media player blueprints listen to the remote's **Control4 events** entity, like `c4_device`. A key on
another remote, or on a keypad, never starts them.

**`c4_sr260_screen`** makes the SR260's screen follow a media player:

- **Text colour by state:** one colour each for playing, paused, and idle or off.
- **Alert colour:** shown at full brightness while any alert entity is on, open or unlocked.
- **Night dimming:** while its **Dark** entity is on, the colours dim to a night level (a percentage, or an
  `input_number` helper you can change from a dashboard). The remote's colour also sets how bright the text is. It
  only has 8 levels of red and green and 4 of blue, so not every step shows, and the text never dims to black.
- **Line 2 (optional):** the player's app. After you pick something in one of the remote's menus, line 2 shows your
  pick for a few seconds, then the app again (**Back to the app after a menu pick**; 0 keeps the pick).
- **Sends only what changed,** so a run that finds nothing new costs no Zigbee traffic.

Use it instead of `c4_sr250_now_playing` on an SR260, not alongside it.

### `c4_kp_led_notify`: an LED alert

One automation per alert: while any of its entities is in a state (a door `on`, a lock `unlocked`), its devices show
an effect in a colour on the LEDs you pick, **until it clears**, or **a set number of cycles** each time it starts (a
doorbell). It works on every Control4 device whose LEDs control4-z2m drives: the keypads, the DIM1-Z, APD120 and
SW120277. Control4 Studio sets them up from each device's page (**LED alerts**); Home Assistant's own form works too.

- **LEDs:** `all`, LED slots (`2` is a dimmer's bottom LED), or Buttons by name (`button_1, button_3`), which is what
  Studio writes: the Button numbers the device's events and `c4_device` use, also on a configurable keypad.
- **Blink first:** an alert that shows until it clears can blink a few times as it starts, at the step time, and then
  show its effect: it catches the eye, then waits quietly (blink 6 times at 400 ms, then a solid colour). A DIM1-Z
  slows steps under about 400 ms, so give it 400 ms or more.
- **At night:** with a **Night** entity (the house's Night Mode `input_boolean`, a `schedule`, a binary sensor or a switch), it
  shows at its night brightness while that entity is on, and changes over when night starts or ends.
- **Priority:** two alerts on the same LEDs: the higher one shows (an equal one replaces). When one clears, the others
  check themselves again, so a washer and a dryer both finished go back to showing the other one. They come back by
  themselves after Home Assistant restarts.
- While an alert shows, the device's **LED notification** sensor is on and `c4_device` leaves those LEDs alone.

#### Handing an LED over to an alert

An automation of your own that publishes `control4/request/led_effect` and `led_stop` itself does two jobs: it works
out that something needs attention, and it drives the LEDs. Split them. The automation keeps its logic (the push, the
spoken reminder, the timing) and, instead of the LEDs, turns on an entity that says "this needs attention"; an alert
watches that entity. The LEDs are then set up in one place, the device's page in Studio, with the same priority,
night brightness and resync as every other alert.

**Something finished, until it's dealt with** (a washer or dryer): an `input_boolean` that the automation turns on
where it used to publish `led_effect`, and off where it (or a "reminders clear" automation) used to publish `led_stop`.

```yaml
# where it published control4/request/led_effect
- action: input_boolean.turn_on
  target: {entity_id: input_boolean.washer_finished}
# where it published control4/request/led_stop (the next cycle starts, someone deals with it)
- action: input_boolean.turn_off
  target: {entity_id: input_boolean.washer_finished}
```

The alert: when `input_boolean.washer_finished` is `on`, until it clears, blink first 6 times at 400 ms, then solid
orange on the bottom LED, at 70 %, and 15 % while Night Mode is on.

**Something open too long** (a fridge door): a template binary sensor that waits, so the alert needs no timer of its
own. The automation keeps its pushes and reminders.

```yaml
template:
  - binary_sensor:
      - name: Fridge open too long
        state: "{{ is_state('binary_sensor.fridge_door', 'on') }}"
        delay_on: {minutes: 3}
```

The alert: when `binary_sensor.fridge_open_too_long` is `on`, until it clears, blink cyan.

Then take the LED out of the old automation: delete its `led_effect` and `led_stop` steps (in a blueprint of your own,
leave its LED device empty). Only one of them should drive the LED, or each overwrites the other.

A blink that only confirms something you did (not a state that lasts) isn't an alert. A button's own confirmation
belongs to that button in `c4_device`; anything else can be a "set number of cycles" alert on an entity that changes.

### Where the remote and LED blueprints come from

All but `c4_device`, `c4_remote` and `c4_sr260_screen` are ported from control4-zha-quirks' ZHA blueprints by
`tools/port-zha-blueprints.mjs`. The
Home Assistant logic is untouched. Only the device side changes: they listen to the Control4 events entity instead of
ZHA events, and send over MQTT instead of ZHA cluster commands. These fixes and additions are made during the port, so
they survive a regeneration:

- `c4_sr260_media_player` sends Mute only to a volume target that can mute. An Apple TV can't, and Home Assistant
  refused the call on every press.
- `c4_sr260_menu_dispatcher` restarts instead of queueing. Pressing its show key while the menu is up shows it again
  straight away, instead of a second time after you pick.
- `c4_kp_led_notify` can blink first and show at a night brightness (**Blink first**, **Night**, **Brightness at
  night**), as a house's own LED alerts did by hand. Its description names every device control4-z2m drives LEDs on,
  and the Buttons by name that Studio writes.

## The packages

Packages are YAML files with scripts, sensors and automations in them. To use them:

1. Turn on packages in `configuration.yaml`, if you haven't:

   ```yaml
   homeassistant:
     packages: !include_dir_named packages
   ```

2. Copy the ones you want from `packages/` to `/config/packages/`.
3. Restart Home Assistant.

| Package | What it gives you |
|---|---|
| `control4_instances.yaml` | A notification for each Zigbee2MQTT instance that reports a problem, or stops reporting for 5 minutes. |
| `control4_event_dispatcher.yaml` | Every Control4 button press as one house-wide `control4_event` event, for your own automations. |
| `control4_keypad_identify.yaml` | `sensor.c4_last_keypad_pressed`, and an identify mode that tells you which keypad you just pressed. |
| `control4_keypad_led.yaml` | Scripts to flash keypad LEDs: `script.c4_keypad_led_notify`, `_selftest`, `_all_clear`. |
| `control4_led_scripts.yaml` | Scripts for LED colours and modes, with colour wheels. Generated. |
| `control4_dimmer_scripts.yaml` | Scripts for ramp times and the experimental dimmer settings. Generated. |

Like the blueprints, the packages talk only to the shared `control4/…` topics.

More on some of them:

- **`control4_instances`** checks every 5 minutes, and whenever an instance's problems change. It raises one
  notification per instance (`control4_instance_<base>`), naming any device it can't reach, and clears only the
  notifications it raised. It ignores the first 5 minutes after Home Assistant starts. `sensor.control4_instances`
  keeps each instance's latest status (see [Instance status](https://github.com/home-controls/control4-z2m/wiki/Instance-status)
  in control4-z2m's wiki). It needs neither `c4_device` nor the dispatcher.
- **`control4_event_dispatcher`** is optional: `c4_device` doesn't need it. It fires `control4_event` in arrival order,
  with the Home Assistant `device_id` added. It carries the button-event fields (the `events` in
  `contract/control4-z2m.json`). Fields only menu or Z2IO events have are not passed on, so read those from the
  `control4/event` topic directly. It finds devices through `sensor.control4_device_map`, rebuilt when Home Assistant
  starts, when devices change and when it hears an unknown device. An event from a device Home Assistant doesn't know
  is dropped.
- **`control4_keypad_identify`**'s sensor also names the Zigbee2MQTT instance the keypad is on.

## Working on them

### How they are tested

The tests run on your machine, without Home Assistant, in `npm test`:

- **`c4_device`'s rules** (which press runs what, early commit, holds, LED colours) are tested by rendering the real
  `blueprints/c4_device.yaml` the way Home Assistant would (`test/c4-device.ts`). minijinja-js stands in for Home
  Assistant's Jinja. A test reads like `c4Device({...}).on(knownTap(2)).does`.
- **The Jinja stand-in is held to the real thing:** `test/fixtures/jinja-conformance.jinja` must render the same in
  the tests and on a live Home Assistant (`tools/ha-validate-blueprints.mjs`).
- **`c4_remote`** is tested the same way, and further: `test/c4-remote.ts` runs its actions too (delays and waits
  included) and records each service call, for every key of both remotes, the menus and their picks, and the screen,
  and replays the contract's recorded remote runs. A test reads like
  `c4Remote({inputs: {preset: "apple_tv", remote_target: "remote.tv"}}).press("select")`,
  `screenOf(c4Remote({inputs: {screen_player: "media_player.tv"}}).change("media_player.tv", "paused"))`, or
  `c4Remote({inputs: {menu_1_key: "list", ...}}).pick("Movie", {tag: "menu_1", index: 0})`.
- **Moving a remote to `c4_remote`** is tested side by side: `remoteAutomation(file, ...)` runs any of the older
  remote blueprints the same way (a run stops at a `wait_for_trigger`), and `test/remote-migration.test.ts` presses and
  holds every key on the older automations and on the moved `c4_remote`, and compares what they do and the menus they
  show. The fixture is a real house's three remote automations, with the names made up.
- **Generated files must match their generator:** `c4_device.yaml` comes from `tools/gen-c4-device.mjs`,
  `c4_remote.yaml` from `tools/gen-c4-remote.mjs`, and the ported blueprints from `tools/port-zha-blueprints.mjs`.
  Change the generator, never the file.

### What they can rely on from control4-z2m: the contract

The blueprints depend on control4-z2m: its model names, the events each device sends, the keys it accepts on `/set`.
Rather than importing its code, the tests read a file that describes all of that: **the contract**.

- control4-z2m writes it from its own code, in `contract/home-assistant.json`. Its tests fail if the file goes stale.
- This repository keeps a copy, `contract/control4-z2m.json`, pinned to a control4-z2m version.
  `contract/control4-z2m.source.json` says which one.
- `test/contract.ts` reads the copy for the tests. Besides the names and events, it holds real recorded runs on the
  SR250 and SR260 (what the remote sent, what the extension published), which the remote blueprints' tests replay.

**When a blueprint needs something new from control4-z2m** (a new model, event or `/set` key):

1. Add it in control4-z2m. Its contract file changes, and its pull request says so.
2. Here, run `npm run sync-contract -- <ref>`: a release tag such as `v0.4.2`, or, while control4-z2m's pull request
   is still open, its branch. Commit the two files it changes, along with the blueprint change.
3. Merge the two pull requests **in either order**. CI here checks that the pinned contract really is control4-z2m's,
   and accepts one still in an open (or merged) control4-z2m pull request, with a warning.

You don't have to tidy up afterwards. Once the contract is on control4-z2m's `main`, or in a release, the
**contract-follow** workflow (`.github/workflows/contract-follow.yml`, hourly) opens a pull request that moves the
pin there ("Contract: pin control4-z2m vX", from the branch `contract-follow/pin`) and starts CI on it; merge it once
CI passes (`main` takes changes only through a pull request). It only does that when the contract is byte-for-byte
the same, so nothing checked against it changes. If the pin moves again before it is merged, the same pull request is
updated.

**When a control4-z2m release changes the contract**, contract-follow opens a pull request here ("Sync the
contract to vX"), with the add-on rebuilt, and starts CI on it, so the blueprints and packages are checked against the
new contract. If CI passes, merge it. If it fails, something here relies on what the release changed: fix it on that
branch first.

**A release here needs a control4-z2m release first.** The release workflow refuses to publish unless the contract is
pinned to a control4-z2m release tag. contract-follow opens the pull request that sets that pin as soon as
control4-z2m releases the same contract: merge it, then tag the release.

Never edit the contract copy by hand: a test fails if it doesn't match its source file.

### Tools

| Tool | What it does |
|---|---|
| `tools/sync-contract.mjs <ref>` | Copies control4-z2m's contract at a tag, branch or commit (`npm run sync-contract -- v0.4.2`). |
| `tools/contract-status.mjs check|release|follow` | Where the pinned contract stands in control4-z2m: for CI, for a release, and for the contract-follow workflow. |
| `tools/gen-c4-device.mjs` | Regenerates `blueprints/c4_device.yaml`. |
| `tools/gen-c4-remote.mjs` | Regenerates `blueprints/c4_remote.yaml`. |
| `tools/port-zha-blueprints.mjs <dir>` | Regenerates the ported blueprints from the ZHA originals (kept in `tools/zha-blueprints/`). |
| `tools/port-zha-packages.mjs <dir>` | Regenerates the generated packages. |
| `tools/ha-validate-blueprints.mjs` | Checks every blueprint and package against a live Home Assistant. Read-only. |
| `tools/c4-scenarios.mjs` | Plays button presses for one device on a live Home Assistant and reports what happened. **Changes real lights.** Needs Node 22.18 or later. |
| `tools/ha-calls.mjs`, `tools/jinja-conformance.mjs` | Helper modules for the above and the tests. |
| `src/model/c4-device-run.ts` | Reads a `c4_device` run, from its variables or from a Home Assistant trace. One copy: Studio's server, the tests and `tools/c4-scenarios.mjs` all use it. |

The two live tools need `HA_URL` and a token file:

```sh
# read-only: validate_config and template syntax on every blueprint and package, plus the Jinja probe
HA_URL=http://<home-assistant>:8123 HA_TOKEN_FILE=~/ha-token.txt node tools/ha-validate-blueprints.mjs

# by hand only: it changes real lights, then puts them back
HA_URL=http://<home-assistant>:8123 HA_TOKEN_FILE=~/ha-token.txt \
  node tools/c4-scenarios.mjs --device "name_6e2a" [--button 1] [--only tap,known,fallback,double,triple,hold,led,idle,unknown,rename,stale]
```

`c4-scenarios` publishes the contract's real payloads for one button, as the extension would, and reports what the
device's events entity saw, which lights changed and when, and the LED colour sent. It covers a tap toward on and
toward off, double and triple taps, a hold, that other `c4_device` automations stay idle, and that an unknown device
starts nothing. If the dispatcher package is installed, it also checks that its device map survives a rename and
heals when stale.

### Background

ADRs named in the blueprints and their tests (0002 early commit, 0003 scene levels, 0005 the Control4 events entity)
are control4-z2m's, in its `docs/adr/`. Issue numbers up to #118 in older comments are its archived tracker's.
