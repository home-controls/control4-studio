# Plan: a smooth hold-to-dim in c4_device

**2026-11-29.** Design for a second kind of hold-to-dim in `c4_device`: a **Smooth** hold that sends Zigbee2MQTT a
level move when the hold starts and a stop on release, next to today's **Stepped** hold, which steps the level on
every Hold tick. Each button picks one, Stepped by default, and Studio's button editor shows the choice. Tracking
issue: #45.

## Status, 2026-11-29

Built as proposed below in #57 (#46, #47 and #48), not yet merged or released. On a live Home Assistant, the
`move_to` template gives the house's keypad the same Zigbee2MQTT group topics as its hand-written automation, and
leaves its Control4 dimmer's load to step. No hold has been tried on real lights yet: that is #49, after the release.

*(Since then: released in 0.7.0. A hand-pressed Smooth hold on a Zigbee2MQTT group is on the by-hand list, #83.)*

## Problem

- **The stepped hold is jerky on Zigbee bulbs.** `c4_device` ramps a held button's lights by calling
  `light.turn_on` with a new brightness every Hold tick (6 % every 0.4 s by default). Each step goes out as its own
  Zigbee command to each light, so the lights move in visible jumps, and a group of bulbs doesn't always land
  together.
- **Zigbee lights can ramp by themselves.** Zigbee's Level Control cluster has Move and Stop commands: the light
  ramps at a given rate until told to stop. Zigbee2MQTT sends them as `{"brightness_move": rate}`,
  `{"brightness_move_onoff": rate}` and `{"brightness_move": "stop"}` on a device's or a group's `/set` topic. Sent to
  a Zigbee2MQTT group, it is one groupcast, so every bulb in the group ramps together.
- **So the house keeps a hand-written automation alongside c4_device.** One keypad's holds run in a separate
  automation that publishes those moves to Zigbee2MQTT groups, and its `c4_device` automation has those buttons'
  Hold to dim turned off. Studio doesn't show what those holds do, and the automation has its own copy of the
  keypad's targets and its own rules for direction. Turning `c4_device`'s hold back on would swap the smooth ramp for
  the stepped one. The hand-written automation can go only once `c4_device` can do the smooth ramp itself.
- **Not every light can take a level move.** A light that isn't on Zigbee2MQTT can't, and neither can a Control4
  dimmer's own load: control4-z2m drives it with Control4's own commands. Some other dimmers (Tuya-style ones) reject
  `brightness_move` too. Those lights have to keep the stepped hold.

## Decisions

Proposed with this plan. Change them in review if they're wrong:

1. **Per button: `b<N>_hold_style`, Stepped or Smooth, Stepped by default.** It sits under **Hold to dim** in each
   button's section, and Hold to dim still turns the hold on or off. An automation that doesn't set it keeps the
   stepped hold, so nothing changes until someone picks Smooth. Per button rather than per device, because
   `c4_device` can't tell every light that rejects a move (a Tuya-style dimmer looks like any other Zigbee2MQTT
   light): the installer picks Smooth on the buttons whose lights take one.
2. **A Smooth button steps the lights that can't take a move**, so it never does less than a Stepped one. `c4_device`
   looks through each light group to its members. A member gets a move when it is on Zigbee2MQTT, isn't a Control4
   device, can dim (its `supported_color_modes` isn't only `onoff`), and is its device's only light (a move can't be
   aimed at one light of a device with several). Every other member steps, as today. A button with both kinds moves
   the first and steps the second, and both end on the release.
3. **Where a move goes.** A Zigbee2MQTT group goes to `<base topic>/<group id>/set`. Zigbee2MQTT writes its base
   topic into the identifier it gives a group's Home Assistant device (`zigbee2mqtt_<base topic as character
   codes>_<group id>`), so `c4_device` reads it back from there: a group on any instance needs nothing set. A bulb's
   identifier (`zigbee2mqtt_0x<ieee>`) carries no base topic, so a bulb goes to `<Zigbee2MQTT base topic>/<ieee>/set`,
   from a new device-wide input that defaults to `zigbee2mqtt`.
4. **How fast:** a new device-wide input, **Smooth hold speed**, in % per second, 25 by default (about 4 s from the
   bottom to full). The hand-written automation's rate, 70 of 254 a second, is 27 %/s.
5. **What it does, as the hand-written automation does it:**
   - The direction is the stepped hold's: on a paddle the top half brightens and the bottom half dims; on a keypad,
     fan or outlet button, lights brighter than 50 % go down and the rest go up.
   - Each lit light moves from its own level, and lights that are off stay off. When every target is off, a
     brighten turns them on at the bottom and ramps them up (`brightness_move_onoff`). A dim with every target off
     does nothing, as today.
   - A Scene moves only its lit lights, each from its own level, at the same rate, so it keeps its spread (as the
     stepped hold does). A dim never turns a light off: Move stops at the light's lowest level.
   - The release sends `{"brightness_move": "stop"}` to every topic that got a move. If the release frame is lost,
     a light stops at the end of its range anyway; the stop then goes out once the slowest possible move would have
     finished (255 / rate + 1 s).
6. **No change to control4-z2m.** The moves go straight to Zigbee2MQTT's own topics, not through the extension, and
   `c4_device` still hears the hold and its release as it does today. The contract stays as it is.
7. **It ships in 0.7.0**, through a release pull request as usual. Moving the house's keypad over (turning its
   buttons' Hold to dim on with Smooth, and turning the hand-written automation off) is a separate step, done by hand
   once the release is in, and only with the maintainer's go-ahead.

## How it works in c4_device

**Inputs** (`tools/gen-c4-device.mjs`):

| Input | Section | Selector | Default |
|---|---|---|---|
| `b<N>_hold_style` | each button, after `b<N>_hold` | select: `stepped`, `smooth` | `stepped` |
| `hold_rate` | Dimming | number, 5-100 %/s | 25 |
| `z2m_base_topic` | Dimming | text | `zigbee2mqtt` |

**The hold branch.** It still starts the same way: the paddle-down run owns the hold, and waits for the hold event.
Then, besides the stepped hold's `base`, `dir` and `step`:

- `move_to`: for a Smooth button, each light that takes a move (decision 2), mapped to its topic (decision 3). Empty
  for a Stepped button.
- The stepped lights, `ramp_from`, `step_lights` and `fade_lights`, are worked out over the lights that aren't in
  `move_to`. For a Stepped button that is every light target, as today.
- `move_key` and `move_rate`: `brightness_move_onoff` when brightening a non-Scene button with every moved light off,
  else `brightness_move`; the rate in Zigbee units (0-254) a second, negative to dim.

Then: publish the move to each topic, run the stepped loop over the stepped lights (or, with none, wait for the
release), and publish the stop. With moves running, the stepped loop doesn't stop when its own lights reach the end
of their range: it carries on until the release or the move's backstop, so the stop isn't sent while the button is
still held.

**The base topic from a group's identifier.** Zigbee2MQTT joins the base topic's character codes without
separators (`zigbee2mqtt` is `1221051039810110150109113116116`). A printable ASCII character's code is 32-126, so a
code that starts with `1` has three digits and any other has two, and the codes read back one by one. Jinja has no
`chr()`, so the template indexes a string of the printable characters.

## Studio

- `src/model/device-config.ts`: `hold_style` joins `BUTTON_FIELDS`, and the model calls it `holdStyle`. `text`
  joins the selectors a setting can have, for `z2m_base_topic` (the page already draws a text setting for the remote
  blueprints). `catalogueGaps` stays empty.
- `web/src/DevicePage.tsx`: under **Hold to dim**, a Stepped / Smooth choice while the hold is on, with the input's
  description as its help.
- The Dimming settings draw the two new device-wide inputs from the catalogue, as they draw the rest.
- The README's screenshots are retaken if the button editor in them changes.

## Tests

- `test/c4-device.ts` renders the hold branch for a passing hold run: which lights move and on which topics, which
  step, and the payloads. The engine learns the Home Assistant functions the branch reads: `expand`, `device_id` and
  `integration_entities`.
- `test/c4-device.test.ts`: Stepped by default; a Zigbee2MQTT group on its own base topic; a bulb on the base topic
  input; a light group looked through; the lights that step (not on Zigbee2MQTT, a Control4 load, on/off only, one of
  several lights on a device); a mixed button; the direction and the payloads; a Scene's lit lights only; nothing
  with every light off on a dim.
- The conformance probe (`test/fixtures/jinja-conformance.*`) gets the new Jinja the branch uses (`range`, a slice
  with computed bounds, indexing a string), with Home Assistant's own rendering of it as the expected output.
- `test/blueprints.test.ts`: the waits on the device's topic go from 17 to 18 (the release a Smooth-only hold waits
  for).
- `test/device-config.test.ts`: `hold_style` reads and writes like the other button fields, and every real
  automation still writes back unchanged.

## Work

- #46 c4_device blueprint: the Smooth hold
- #47 Studio: Hold style in the button editor
- #48 Docs: what the Smooth hold needs
- #49 Move the house's hand-written hold-to-dim to the Smooth hold (by hand, after the release, with the maintainer's
  go-ahead)

**Order:** #46 first, then #47 and #48 (one pull request for all three is fine). #49 after 0.7.0 is released.

## Not in this plan

- Showing, in Studio, what other automations do with a device's buttons. That is its own piece of work.
- Smooth holds for the remotes (`c4_remote`).
- A move through control4-z2m (for a Control4 dimmer's own load). A Control4 load keeps the stepped hold.
