# Plan: a visual editor for c4_device automations

**2026-11-28.** Design for an HA add-on that shows each Control4 wall device as a picture, lets the user set up its
buttons, LEDs and night behaviour by clicking on it, and saves a normal c4_device automation. Prompted by a tester's
add-on, Control4 Keypad Studio (`mikaeltyrsen/control4-keypad-studio`, 0.5.1), which showed how much friendlier a
drawn keypad is than the blueprint form. The four decisions under "Settled" were made with the user on 2026-11-28;
the second changed the same day (the editor moved out of control4-z2m into this repo). ADRs named here are
control4-z2m's (`docs/adr/` there).

## Status, 2026-11-30

All five phases below are built and released (0.1.0 to 0.5.0). What came after has its own plans:

| Release | What | Plan |
|---|---|---|
| 0.6.0 | The SR250 and SR260 remotes, with their own blueprint, c4_remote | [plans/remotes.md](plans/remotes.md) |
| 0.7.0, 0.7.1 | Studio as the one place a device is set up: other automations, Move into Studio, LED alerts, the device's own settings, the night look; and a smooth hold-to-dim | [plans/one-stop.md](plans/one-stop.md), [plans/smooth-hold.md](plans/smooth-hold.md) |
| 0.8.0 | Ready-made images and a health check, a page tested in a browser, errors that are logged; Getting started, Recent, copying a set-up, export and import, a device that is offline, the LED alerts drawn | [plans/after-review.md](plans/after-review.md) |

What the status of 2026-11-28 below says that is no longer so:

- The blueprints and their generators live here, not in control4-z2m (docs/blueprints.md), and `test/c4-device.ts`
  here tests what c4_device does.
- The remotes are in Studio (Settled 4 left them out).
- The demo house presses a button every 4 s, and each press now leaves runs for **Recent**.
- A KC120277 is drawn from its `button_layout` once that is set (phase 4). Still drawn by assumption, until someone
  looks at the devices (#83): the KP6-Z's button order on its 2 x 3 grid, and which half of the KC120277's split pair
  is up.

The open questions at the end each say where they went.

## Status, 2026-11-28

- **Phase 1 is built**, in `src/model/` and `test/device-config.test.ts`. It was written in a control4-z2m branch and
  moved here before it was committed there.
  - `catalogue.ts` reads the inputs from the blueprint (`blueprints/c4_device.yaml`), a copy of control4-z2m's at the
    version `blueprints/c4_device.source.json` names, made by `tools/sync-blueprint.mjs`. control4-z2m's generator
    builds the blueprint as YAML text, with no tables to export, so the blueprint itself is the source.
    *(Since 2026-11-28 the blueprints, the packages and that generator live here, checked against control4-z2m's
    Home Assistant contract instead: `contract/control4-z2m.json`, moved by `tools/sync-contract.mjs`. See
    docs/blueprints.md.)*
  - `device-config.ts` is the mapping (`readConfig`, `writeConfig`), plus `setScene`, `sceneProblems` and
    `catalogueGaps`. Device-wide settings are not listed one by one: the editor draws them from their selectors
    (select, number, boolean, time, entity), so a new setting needs no editor change. A new button input, or a
    setting with any other selector, fails `catalogueGaps`.
  - A Scene is written with `brightness_pct`, which c4_device reads as well as `brightness` (0-255), so the editor's
    percent levels are exact. A scene.apply the editor would write differently (`service:`, a transition, a colour)
    stays YAML. That c4_device reads a `brightness_pct` Scene as Active within 2 points is tested in control4-z2m
    (`test/c4-device.test.ts`, "a brightness_pct level included"), next to the rule.
  - The fixture `test/fixtures/c4-device-automations.json` is the inputs of the house's 35 c4_device automations,
    with entity ids, device ids, aliases, event and floor names replaced. None of them has a Scene button, so the
    Scene tests use made-up inputs.
- **Phase 2 is built** (0.1.0, read-only), and runs on the house HA from `/addons/`, opening all 35 automations
  (36 devices; the SR260 remote is left out):
  - `src/server/`: Home Assistant reads over the WebSocket API (registries, states) and REST (each automation's
    config), through the Supervisor inside the add-on; the inventory (devices by area, their automation and events
    entity, problems); a demo house from the fixtures (`npm run demo`); a read-only JSON API that answers only the
    Ingress proxy. Read-only by construction: it sends no command that changes anything.
  - `web/`: Preact on the Home Controls UI kit (synced into `web/src/kit/`). The kit's `Shell` knows only the Zigbee
    apps, so the header uses its classes directly; adding Control4 Studio to the kit, with its own mark, is a change
    in that repo.
  - The drawings are drawn from photos of each model (not copied): the KC120277's stacked keys with an LED slit at
    each key's right end; the KP3 / KP6's keys with an LED bar near the top; the DIM1-Z's paddle with LED slits at
    top and bottom; the APD120 / SW120277's paddle with LEDs on its right edge; the fan's keys with LED dots; the
    outlet module. Every LED spot is drawn where the hardware has it, lit from the live states (`led-preview.ts`),
    unlit where c4_device doesn't drive it. Night darkens the room; the KC120277's backlit engraving follows the
    backlight settings.
  - Not known yet, so drawn by assumption: the KP6-Z's button order on its 2 x 3 grid (drawn left to right, top to
    bottom), and the KC120277's keycaps (the buttons its automation uses, at least three, until phase 4 reads
    `button_layout` from Zigbee2MQTT). The fan is drawn with six keys, one per button c4_device takes; a real one
    has five caps.

- **Phase 3 is built** (0.2.0) and tried on the house HA: a colour changed in the editor saved as that one input
  (key order, alias, description and templates untouched), and loading the earlier version and saving put the
  automation back exactly.
  - Editing: Tap mode; Targets; a Scene's lights with level sliders and "use the lights as they are now" (the Scene's
    lights are always its Targets); double, triple and quadruple taps as forms (run scripts, activate scenes, turn
    on, off, toggle: `src/model/simple-actions.ts`), a Scene, or YAML; hold to dim; LED watches, colours by day and
    by night, other LED selects; Room extras and every device-wide setting, drawn from its selector. The drawing
    shows the edits as they are made.
  - Saving (`src/server/store.ts`, `save.ts`): a stale check (a hash of the stored config the editor started
    from), a backup of the replaced config (the last 10, in the add-on's `/data`, loadable back into the editor),
    the write through HA's config API, and a read-back of the inputs. A device without an automation gets a new
    `c4_device_<name>` one on the blueprint path the house already uses. POSTs need an `X-C4S` header.
  - Changed from the plan: unsaved drafts live in the browser (`localStorage`, per device, tied to the stored
    config's hash), not in the add-on. A form chosen with nothing picked yet writes nothing.
  - The demo saves into memory, so the editor can be tried without a Home Assistant.

- **Speed and flow** (0.3.0, between phases 3 and 4). Measured on the house: once warm, requests took 5-80 ms, but
  the add-on re-read every automation's config in the house when its one-minute cache ran out, so a click after a
  minute idle took about 10 s. Now (`src/server/live.ts`) one WebSocket stays open, the registries and states are held
  in memory and kept current from HA's events, and only the automations HA's `search/related` finds for the
  c4_device blueprint are read (36 configs, not every automation), again on `automation_reloaded`. Measured after
  74 s idle: the list in 28 ms, a device page in 54 ms; a full panel load to the drawn list in 316 ms.
  - Server-sent events (`api/events`, through HA's Ingress, which streams them) carry state changes to open pages;
    the drawings' LEDs follow the house. An automation running (its `last_triggered`) is not a list change.
  - The list shows each device as a small drawing, rooms packed side by side; a device is read ahead on hover; a
    page opened before shows at once. The button editor is grouped and steps between buttons; settings fold away;
    the save bar counts changes; Ctrl+S saves; arrow keys move between buttons.
  - Motion: LEDs fade, night fades in, keys move under a click, panels slide in; all off with reduced motion.

- **Phase 4 is built** (0.4.0):
  - Find a button: the live store turns a Control4 events entity's change into a `press` event (device, Button
    number as c4_device reads the `button` attribute; LED notifications ignored); pages flash the key and, with
    Find on, select it. The demo presses a random button of the device last opened every 4 s.
  - KC120277 keycaps (`src/model/keycaps.ts`): `button_layout` positions 1-7 from the top, a cap as tall as the
    gap to the next (1-3 units), 6+7 the split pair; numbering pairs / slots / fitted as control4-z2m numbers them;
    the 37 layouts. Options are read from Zigbee2MQTT's retained `+/bridge/info` through HA's `mqtt/subscribe`
    (no MQTT library); set with HA's `mqtt.publish` to `<base>/bridge/request/device/options`, waiting for
    Zigbee2MQTT's answer with the request's transaction.
  - Blueprint check (`src/server/blueprint-check.ts`): the installed file (read through the add-on's
    `homeassistant_config:ro` map) against the bundled one by hash, and the inputs and defaults that differ;
    install through HA's `blueprint/save` and `automation.reload`, the replaced file kept in `/data`.
  - On the house (2026-11-28): both KC120277s have no `button_layout` (one has `button_numbering: slots`), and the
    installed blueprint is Studio's copy (same hash). Neither the keycaps nor the blueprint were changed there.

- **Live state and looks** (0.5.0, 2026-11-28). The user asked for the drawings to reflect what the switches are
  doing now, and for each device's finish and engravings:
  - `src/model/live-state.ts`: a button's loads (Targets, a Scene's lights, or every button's Targets and the Room
    extras for the Room modes), what they are doing ("On · 45%", "2 of 3 on"), and what a tap does in words. The
    device page lists every button live under the drawing; the device list shows each device's state and filters.
  - `src/model/appearance.ts`, `src/server/appearance.ts`: eight finishes and per-key engravings, kept by Studio
    in `/data/appearance.json` (POST `api/devices/<id>/appearance`); never in the automation. Engravings wrap onto
    two lines. Paddles and outlets carry no engraving.
  - The Tap mode is cards; "Use these colours on every button". Fixed on the way: a night colour can go back to
    "same as day" (and is drawn as the day colour), and the save bar floats on screen (the page's fade-in kept a
    transform that made the page its frame).

## Problem

- **The form is long.** c4_device has 13 inputs for each of six buttons, plus the Device, Response, Dimming, LED,
  Night and Night Dim sections: about 100 inputs on one page. Most users need five or six of them per button.
- **Button numbers are abstract.** "Button 3" means a different place on a KP3, a KP6, a KC120277 with a custom keycap
  layout, a paddle or a fan controller. The blueprint describes it in prose ("1 = top paddle; fan top; outlet 1").
- **Scenes are raw YAML.** ADR 0003 puts a Scene's levels in the Tap action as one `scene.apply`, brightness 0-255,
  with the same lights repeated in Targets. Getting that wrong shows the Fault colour, and nothing explains why.
- **LED colours can't be seen until they're on the wall.** Day and Night colours are names in four drop-downs per
  button.
- **The KC120277's numbering is easy to get wrong.** Without its `button_layout` device option, the default `pairs`
  numbering merges wires 0/1, 2/3 and 4/5 into buttons 1-3. Keypad Studio's author met exactly this on a live
  keypad and worked around it by matching raw `button_id` in their own automation; the option already exists, but
  nothing leads the user to it.

## Settled

1. **The editor saves c4_device inputs.** Its output is a `use_blueprint` automation, the same as one made in HA's
   form. The blueprint stays the only place the rules live (early commit, Scene LEDs, Room modes, hold-to-dim,
   night dim, the Fault colour), so control4-z2m's `test/c4-device.ts` keeps testing what runs. An automation saved by the editor
   still opens in HA's own editor, and the 35 the house already has open in this one.
2. **It is our own, in its own repo** (`home-controls/control4-studio`, private until the add-on can be installed). It
   was first planned inside control4-z2m; on 2026-11-28 the user moved it here. It is versioned and released on its
   own, so it carries a pinned copy of the blueprint it fills in (since 2026-11-28 the blueprint itself, moved here
   from control4-z2m with the others), and checks the installed blueprint at run time ("Blueprint version" below). Keypad Studio is design input,
   credited in NOTICE.
3. **It runs as an HA add-on**, with an Ingress panel in the sidebar. HA Container installs keep the blueprint form
   (and can run the server with a URL and token, as Studio does, unsupported).
4. **The first version covers every c4_device model**: KP3, KP6, KC120277, DIM1-Z, APD120, SW120277, FS1-Z, 4SF120,
   LOZ-5S1-W. The SR250 / SR260 remote blueprints are out of scope. (Since 0.6.0 the remotes are in Studio too, with
   their own blueprint: [plans/remotes.md](plans/remotes.md).)

## What we take from Keypad Studio, and what we don't

| Take | Leave |
| --- | --- |
| A drawn device with real keycap sizes; click a key to edit it | Its own compiler (a second copy of the rules) |
| Day / Night preview of label and LED colours | Free hex colours: the blueprint has 16 named colours |
| "Press the button now" to find a key | Matching raw `button_id` in the automation: we set `button_layout` instead |
| Searchable entity pickers, autosaved drafts | LED slot calibration: the extension already maps button to LED |
| Read-back after save, and a stale-edit check | A separate settings store inside the automation (`variables.c4ks_config`) |

## How it works

```
 browser (Ingress panel)
   │  device picture, button panel, device settings
   ▼
 add-on server (Node, no build step)  ── Supervisor token ──▶  HA WebSocket + REST
   │                                                              • device / entity registry, states
   ├─ catalogue: c4_device's inputs, from its blueprint          • event.received on the events entity
   ├─ profiles: one per model (buttons, names, drawing)           • automation config read / write
   └─ mapping: automation inputs ⇄ editor model (pure, tested)    • Zigbee2MQTT device options (KC layout)
```

### The mapping is the core

`mapping` turns a c4_device automation's `use_blueprint.input` into the editor's model and back. It is pure (no I/O)
and is where the tests go.

- **Lossless round trip.** `toInputs(fromInputs(x))` equals `x` for every automation, including values the editor has
  no control for. Those are kept as they are and shown read-only ("set in YAML"), with a YAML box to edit them.
- **Defaults stay defaults.** An input the user never touched is not written, so a later blueprint default still
  reaches it, as it does with HA's form.
- **One catalogue.** The list of inputs, their defaults and options is read from the copied blueprint
  (`src/model/catalogue.ts`). A test fails when the blueprint gains an input the mapping neither controls nor
  passes through.
- **Fixtures.** The house's 35 c4_device automations, with names, entity ids and areas replaced, become round-trip
  fixtures. They go through `tools/privacy-check.mjs` before any commit: the repo will be public.

### Model profiles

One profile per model, in the add-on: how many buttons, what each is called on the device ("Top paddle",
"Fan medium high", "Outlet 2"), which inputs apply (a paddle half that drives its own load gets no hold-to-dim), and
the drawing. The KC120277's profile draws its 37 keycap layouts from `button_layout`; the others are fixed.

### The editor

- **Device list**, grouped by area, from the device registry: every Control4 device, whether it has an automation,
  and whether its events entity exists (ADR 0005). A device with none says what to fix.
- **Device view.** The picture on the left; the selected button's panel on the right, in plain words:
  - *What a tap does*: the Tap mode as cards (Toggle, On, Off, Brighten, Dim, Room off, Room master, Scene), then
    Targets.
  - *Scene*: a row per light with a level slider in percent, and "Use the lights as they are now". The editor writes
    the `scene.apply` (`brightness_pct`) into the Tap action and the same lights into Targets, so the two can't disagree.
  - *Double / triple / quadruple tap* and a custom Tap action: HA's action editor is not available outside the
    frontend, so v1 offers common actions as forms (run a script, activate a scene, toggle entities) and a YAML box
    for anything else.
  - *Hold to dim*: a switch.
  - *LED*: what it watches (Targets by default), its On / Off colour by day and by night, as swatches.
- **Day / Night switch.** Repaints the picture with the Night colours and Night Dim's brightness, as the blueprint
  will at night. This is the real configuration, not a preview-only setting.
- **Device settings**, collapsed: Response, Dimming, LED, Night and Night Dim, each input with a sentence that says
  what changes on the wall.
- **Find a button.** "Press a button on the device" listens to the events entity and selects the key that was
  pressed. On a KC120277 a press that doesn't match the drawn layout says so.

### KC120277 keycap layout

Drawing the keycaps (single, double, triple height, the bottom split pair) gives the fitted positions. On save, the
editor offers to set the device's `button_layout` and numbering `fitted` through Zigbee2MQTT, then checks with "press
each button". This fixes the merged-wire numbering at its source, for every automation, not only this one.

### Saving

- New automations get the id `c4_device_<device slug>`, the house's existing pattern, and the device's name.
- Save writes `config/automation/config/<id>` through HA's REST API, reads it back, and compares.
- **Stale edit:** the editor keeps a hash of the config it opened. If HA's copy changed since (someone used HA's
  editor), saving stops and offers to reload or overwrite.
- The previous config is kept in the add-on's `/data` (last 10 per automation), restorable from the editor.
- A draft autosaves in the add-on while editing; it never reaches HA until Save.
- The editor never edits an automation that isn't `use_blueprint` c4_device.

### Blueprint version

The add-on carries the blueprint it was released with. On start it compares that with the installed
`blueprints/automation/.../c4_device.yaml` (by hash). If they differ, it says so, edits only inputs both versions
have, and offers to install its copy (with a backup of the old one).

## Phases

1. **Catalogue and mapping** (built, see Status). The catalogue, `mapping` with the round-trip and "every input
   accounted for" tests, the anonymized house fixtures. No UI.
2. **Read-only add-on.** Add-on skeleton (a `control4_studio/` add-on folder, `repository.yaml` at the root, amd64 and aarch64), device list,
   device view with pictures for every model, Day / Night. Install on the test HA (.230) and open all 35 house
   automations in it.
3. **Editing and saving.** Button panel, Scene levels, device settings, save with read-back, stale-edit check,
   backups, drafts.
4. **Device integration.** Find a button, KC120277 keycap layout with `button_layout`, blueprint version check.
5. **Release.** README and add-on DOCS, screenshots, a release candidate on the test HA, then the house.

## Testing

- `mapping` and the profiles: unit tests at the interface (`npm run check`), fixtures as above.
- Saved automations: the editor writes the same input values HA's form does, except a Scene's `scene.apply`. What
  c4_device does with a value is control4-z2m's to test (its `test/c4-device.ts` harness renders the blueprint);
  a form the editor writes that the form wouldn't gets a test there first, as the `brightness_pct` Scene has.
- The add-on: `/supermatt:qa` through the browser on the test HA, then a by-hand pass on real devices: one keypad, one
  KC120277, one paddle, the fan.

## Risks

- **HA's action editor isn't reusable outside the frontend.** Custom actions are a YAML box in v1. If that's too
  rough, a later version could become a HACS panel that embeds HA's own editors.
- **Two automations for one device.** A device that already has a c4_device automation opens that one; the editor
  never creates a second. Keypad Studio's `c4ks_<ieee>` automations would run alongside: the editor warns when it
  sees one on the same device.
- **Container installs** get no add-on.
- **Privacy.** Fixtures and screenshots come from the house; both go through the privacy check.

## Open questions

- Should the editor also manage the house-wide pieces c4_device leans on (the Room extras list, the
  `control4_event` dispatcher package), or leave them to HA?
  *Left to Home Assistant, mostly. Room extras is set on each device's page like any other setting, and since 0.8.0 a
  copied set-up can bring it along. What became house-wide in Studio is narrower: **Night follows** with **Use on
  every device** (0.7.0), and the blueprints and control4-z2m themselves, which Studio installs and checks. The
  packages stay Home Assistant's to install: c4_device needs none of them (docs/blueprints.md).*
- Is a "test this button" control wanted (fire the tap action from the editor), given it changes real lights?
  *Yes, behind a confirm, but not by firing the tap action from the editor: Studio never works out what a tap does
  (Settled 1). It waits for a `press` request in control4-z2m (home-controls/control4-z2m#86), so the real automation
  runs. Planned for 0.9.0: #89, and [plans/after-review.md](plans/after-review.md).*
- Tell the Keypad Studio author about this plan, and about `button_layout`, before building?
  *Not answered in this repository. Keypad Studio is credited in NOTICE.*
