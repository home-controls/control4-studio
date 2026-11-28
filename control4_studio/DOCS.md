# Control4 Studio

Control4 Studio shows every Control4 wall device that the c4_device blueprint of
[control4-z2m](https://github.com/home-controls/control4-z2m) works with: keypads, the configurable keypad, dimmers,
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
- The c4_device blueprint, imported into Home Assistant, for the devices you have set up.

## Limits

- The LED colours are a preview from the current states. LED follow, Night Dim and the pressed and fault colours are
  not drawn.
- A configurable keypad (C4-KC120277) shows the buttons its automation uses; its real keycap layout, set in
  Zigbee2MQTT, comes in a later version.
