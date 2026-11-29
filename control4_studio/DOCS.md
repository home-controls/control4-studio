# Control4 Studio

Control4 Studio shows every Control4 wall device that its c4_device blueprint works with, as
[control4-z2m](https://github.com/home-controls/control4-z2m) brings them to Zigbee2MQTT: keypads, the configurable keypad, dimmers,
switches, the fireplace switch, the fan controller and the switched outlet.

Open it from the sidebar. Pick a device to see it drawn as it sits on the wall:

- what each button does on a tap, a double, triple or quadruple tap, and a hold;
- what its LED shows, in the colour and brightness the current states give it, by day and by night;
- the device-wide settings of its c4_device automation, with the ones changed from the blueprint's defaults in bold.

**Editing.** Click a button on the drawing to set it up: what a tap does, its Targets or Scene, double, triple
and quadruple taps, hold to dim, and its LED. The device-wide settings are below. **Save** writes the device's
c4_device automation (a new one for a device that has none); it is a normal Home Assistant automation, which still
opens in Home Assistant's own editor. If someone changed it there since you opened it, Save stops and asks you to
reload. Each save keeps the version it replaced (the last 10), under **Earlier versions**.

## What it needs

- The control4-z2m extension on Zigbee2MQTT, with Zigbee2MQTT's Home Assistant integration on: c4_device hears a
  device's buttons through its **Control4 events** entity, and Control4 Studio says when a device has none.
- The `c4_device` blueprint in Home Assistant. Studio ships it and offers to install it (see **Blueprint** below).

The other Control4 blueprints (for the SR250 and SR260 remotes, keypad LEDs) and the packages come from the same
repository, but Studio doesn't install them. To use them, see
[docs/blueprints.md](https://github.com/home-controls/control4-studio/blob/main/docs/blueprints.md).

## Phase 4: buttons, keycaps and the blueprint

- **Find a button:** press a button on the wall; its key flashes on the drawing. Turn on **Find** to have the
  editor jump to the button you press.
- **Keycaps (C4-KC120277):** the keypad can't report which keycaps are fitted. **Set keycaps** picks the layout
  and writes it to Zigbee2MQTT (`button_layout`, numbered by keycap); button numbers can change, so check each
  button after (**Check buttons**). The split up/down pair's halves are drawn left = position 6, right = 7; which
  is up is not confirmed on this model.
- **Blueprint:** if Home Assistant's c4_device blueprint differs from Studio's copy, a banner says what differs and
  can install Studio's copy. The replaced file is kept in the add-on's `/data/blueprint-backups`.

## Limits

- The LED colours are a preview from the current states. LED follow, Night Dim and the pressed and fault colours are
  not drawn.
- A configurable keypad (C4-KC120277) shows the buttons its automation uses; its real keycap layout, set in
  Zigbee2MQTT, comes in a later version.
