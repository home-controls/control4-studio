# Plan: Control4 Studio as the one place a Control4 device is set up

**2026-11-29.** Design for making Studio authoritative for what a Control4 wall device does: every button gesture,
every LED, its night behaviour and its own settings set up from its page in Studio, with nothing left in automations
Studio can't see or edit. The four decisions under "Settled" were made with the user on 2026-11-29. Tracking issue:
#63.

## Status, 2026-11-29

Built, and going out in 0.7.0 with the smooth hold (#45): one release instead of 0.7.0 then 0.8.0, so the issues moved
to the 0.7.0 milestone. Each piece went into `feature-one-stop` in its own pull request:

| Work | Pull request |
|---|---|
| #45 Smooth hold-to-dim (its own plan, smooth-hold.md) | #57, into `main` |
| #51 Other automations that use a device | #65 |
| #58 Forms for more actions | #66 |
| #60 The device's own settings | #68 |
| #59 LED alerts on the device page | #70 |
| #61 Move into Studio | #72 |
| #53 Keep a load powered for its smart bulbs | #67 |
| #54 Night follows an entity | #69 |
| #55 Night dim sets a dimmer's own on-level | #71 |
| #56 Room Night Mode as a tap choice | #73 |
| #52 A hold steps a fan's speed | #74 |

Where it differs from the design below, or settles it:

- **Deleting an LED alert.** Proposal 5 holds for moving things into Studio: the old automation is turned off, never
  deleted. An LED alert is Studio's own, so **Delete** on one only this device shows removes its automation (Studio
  keeps a backup); **Take off** leaves a shared one on its other devices.
- **Room Night Mode** is a per-button choice of tap count (`b<N>_room_night`: double, triple or quadruple), done
  instead of that tap's action.
- **Move into Studio** moves written-out holds (Smooth when they sent Zigbee level moves, a fan's speed on buttons whose
  Targets are that fan) and an automation that keeps smart-bulb loads on (it stays on until the last of its devices has moved).
  An LED look, an LED alert or a written-out tap is listed with what to do instead.
- **Device settings** are drawn from the device's config entities and grouped by name; one c4_device writes itself
  (a keypad's backlight while Dim the backlight at night is on, a dimmer's Default On under Night dim) is shown with
  why, not as a control.

## Problem

Studio edits one automation per device, made from the c4_device blueprint. A house set up before Studio, or alongside
it, does part of the job elsewhere, and Studio's drawing and editor then say something the wall doesn't do. A read of
the house's whole Home Assistant (130 automations, 29 scripts, every helper, the packages and the blueprints) found:

- **Holds written out by hand.** A configurable keypad's holds on four buttons are an automation of their own on
  control4-z2m's shared `control4/event` topic: a smooth Zigbee level move to Zigbee2MQTT groups. Its c4_device
  automation has hold off on those buttons, so Studio says they don't hold. A dimmer's two halves step a ceiling fan's
  speed while held, the same way; c4_device's hold ramps lights only. Home Assistant's own search doesn't link either
  automation to its device: the device is named by its IEEE inside a template.
- **LED looks and alerts elsewhere.** An APD120's LED colours by day and night were a separate automation (now moved
  into its c4_device automation). Six automations put alerts on Control4 LEDs: two from this repository's
  `c4_kp_led_notify` (a door, the garage), and four from the house's own blueprints and automations that publish
  `control4/request/led_effect` and `led_stop` themselves (an appliance finished, a door left open, and clearing them).
- **Loads kept powered by another automation.** Nine dimmers' loads only power smart bulbs (or a fan), so their paddles
  don't drive the load. One automation turns each of those loads back on at 100 % if it goes off.
- **Night decided in two places.** Every device's c4_device night look runs on its own clock (21:00 to 07:00). The
  house's Night Mode runs on a schedule helper (21:45 to 07:00). For 45 minutes each evening the LEDs are at night
  and the lights aren't.
- **The night on-level set from outside.** The Night Mode automation sets eleven dimmers' **Default On Brightness**
  from per-light night-level sliders, so a paddle that drives its own load comes on dim. c4_device's Night dim only
  covers lights it turns on itself, from Targets.
- **Room Night Mode in a script.** A triple tap on the bottom of every device calls a house script that toggles the
  room's Night Mode switch (an `input_boolean` labelled `room_night`), turns the button's lights off and blinks the
  LEDs. The triple tap is YAML with templates in each automation, so Studio shows it as YAML.
- **More YAML than forms.** Firing an event, running a script with data, turning a fan on at its last speed: Studio's
  action forms take none of these, so many buttons fall back to YAML.
- **Device settings Studio doesn't touch.** "Paddle controls local load", each half's button behaviour, Default On,
  minimum and maximum brightness, ramp times, LED modes and multi-tap timing are entities Zigbee2MQTT exposes. They are
  set in Home Assistant's device page or through the scripts in `packages/control4_dimmer_scripts.yaml` and
  `packages/control4_led_scripts.yaml`.

Also found, and not in scope: automations that only treat a press as "someone is here" (activity timers, an auto-off
that a press restarts, an idle-area dim). They don't change what a button does. Studio lists them on the device page
(#51) and leaves them where they are.

## Settled

1. **Studio owns the LED alerts.** A device's page lists the alerts that use its LEDs and edits them: when an entity
   is in a state, show an effect in a colour on chosen LEDs, until it clears or for a number of cycles. They are
   `c4_kp_led_notify` automations, one per alert, which Studio saves as it saves c4_device's. An automation that today
   publishes its own LED requests keeps its other logic and exposes an entity the alert watches instead (an appliance
   "finished" that stays on until it's dealt with, a door "open too long").
2. **Night follows the house's Night Mode.** c4_device can take its night from an entity (an `input_boolean` or a
   `schedule`) instead of its clock, and Studio can set that on every device at once.
3. **Studio sets each dimmer's night on-level.** c4_device's Night dim also sets a dimmer's own Default On Brightness
   at night and back by day, from the same night-level slider, for a paddle that drives its own load. The house's
   Night Mode automation then handles lights that aren't Control4 only.
4. **This plan, plus these issues.** One sub-issue per piece of work, under the tracking issue, label `one-stop`,
   milestone 0.8.0 (later 0.7.0, one release with the smooth hold).

## Proposed, open for review

5. **Nothing is ever deleted by Studio.** Moving something into Studio turns the old automation off and says which;
   deleting it stays the user's choice, as with Move to c4_remote.
6. **c4_device stays the only place the rules live.** Every new behaviour is a c4_device (or `c4_kp_led_notify`) input
   first, with its test in `test/c4-device.test.ts` (or a new one), so Home Assistant's own form can set it up without
   Studio. Studio edits the inputs.
7. **Room Night Mode becomes c4_device's own.** A tap choice, not a script call: it toggles the device's room's
   `room_night` switch (the label c4_device already reads), turns the button's lights off and blinks to confirm (blue
   into night, green back, red when the room has no switch). The house script keeps working for anyone who calls it.
8. **Device settings are edited live, not saved.** The hardware settings are entities, not automation inputs, so Studio
   sets each one when it changes (as Home Assistant's device page does), with no Save. They are drawn from the
   device's own config entities, so a setting Zigbee2MQTT adds needs no Studio change.
9. **One feature branch.** The work lands on `feature-one-stop`, one pull request per issue. One pull request from it
   into `main` is the release. The smooth hold (#45, 0.7.0) goes first, on its own.

## Work

- [ ] #45 Smooth hold-to-dim in c4_device (0.7.0, its own plan in #50)
- [ ] #51 Studio: show the other automations that use a device
- [ ] #52 c4_device: a hold steps a fan's speed
- [ ] #53 c4_device: keep a load powered for the smart bulbs on it
- [ ] #54 c4_device: night follows an entity
- [ ] #55 c4_device: Night dim sets a dimmer's own on-level
- [ ] #56 c4_device: Room Night Mode as a tap choice
- [ ] #58 Studio: forms for more actions
- [ ] #59 Studio: LED alerts on the device page
- [ ] #60 Studio: the device's own settings
- [ ] #61 Studio: Move into Studio
- [ ] #62 Docs, screenshots and release 0.7.0

**Order:** #51 first: Move into Studio builds on it. The c4_device pieces (#52, #53, #54,
#55, #56) all change `tools/gen-c4-device.mjs`, so they go one after another, after #45. #58,
#59 and #60 touch other files and can go side by side with them. #61 once the pieces it moves into exist.
#62 last.

## Done when

- 0.7.0 is released with all of the above.
- In the house, every Control4 behaviour is set up in Studio: no automation other than c4_device's, c4_remote's and
  the LED alerts hears a Control4 button or sets a Control4 LED, and Studio's device list shows nothing handled
  elsewhere except the "someone is here" automations.
