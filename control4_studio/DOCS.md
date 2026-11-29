# Control4 Studio

Control4 Studio shows every Control4 wall device that its c4_device blueprint works with, as
[control4-z2m](https://github.com/home-controls/control4-z2m) brings them to Zigbee2MQTT: keypads, the configurable keypad, dimmers,
switches, the fireplace switch, the fan controller and the switched outlet.

Open it from the sidebar. Pick a device to see it drawn as it sits on the wall:

- what each button does on a tap, a double, triple or quadruple tap, and a hold;
- what its LED shows, in the colour and brightness the current states give it, by day and by night;
- what each button controls and whether that is on right now, in the list under the drawing (pointing at a row marks
  its key);
- the device-wide settings of its c4_device automation, with the ones changed from the blueprint's defaults in bold.

The device list shows each device's LEDs and what it controls, live, and filters to what is on now, what isn't set
up, and what needs attention.

**Finish and engravings.** Pick the device's finish under its drawing, and type a key's engraving in the button
editor (keypads and the fan controller), so the drawing looks like the wall. Studio keeps these itself, in
`/data/appearance.json`: they never change the device or its automation, and they are saved as soon as you pick or
type them.

**Editing.** Click a button on the drawing to set it up: what a tap does, its Targets or Scene, double, triple
and quadruple taps, hold to dim, and its LED. The device-wide settings are below. **Save** writes the device's
c4_device automation (a new one for a device that has none); it is a normal Home Assistant automation, which still
opens in Home Assistant's own editor. If someone changed it there since you opened it, Save stops and asks you to
reload. Each save keeps the version it replaced (the last 10), under **Earlier versions**.

## Releases and pre-releases

Home Assistant installs Control4 Studio from a branch of its repository: add
`https://github.com/home-controls/control4-studio#stable` for releases, or `#prerelease` for each release candidate as
well (shown as **Control4 Studio (pre-releases)**). To change channel, remove one repository and add the other: Home
Assistant counts them as two add-ons, so the new one starts without the old one's finishes, engravings and backups.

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

## Zigbee2MQTT: keeping control4-z2m up to date

The **Zigbee2MQTT** tab lists every Zigbee2MQTT instance on the broker, with its Zigbee2MQTT version, the control4-z2m
release it runs, and any problem it reports. When a newer control4-z2m release is out, the tab shows a badge with how
many instances are behind.

- **Update:** pick a release (release candidates are marked: they are for testing), then **Update** for every instance
  that runs control4-z2m, or **Update** on one row. **Install** puts control4-z2m on an instance that has external JS on
  but doesn't have it yet. Each one asks first.
- **What happens:** Studio downloads the release's extension and converter from GitHub and checks them against its
  SHA256SUMS. Then, one instance at a time, it saves the converter, then the extension, through Zigbee2MQTT's bridge
  requests. Zigbee2MQTT loads them straight away, without restarting itself or the coordinator.
- **How it knows it worked:** an update counts only when the instance's own status reports the new build with no new
  problem. If it doesn't within a minute or so, Studio saves back the files the instance had before (on a first
  install, removes them again) and stops, leaving the remaining instances alone. The run's card shows each step.
- **Needs:** Home Assistant's MQTT integration on the same broker as Zigbee2MQTT, and `advanced.enable_external_js`
  on in each instance's settings (an instance with it off is listed, but left alone).

## Limits

- The LED colours are a preview from the current states. LED follow, Night Dim and the pressed and fault colours are
  not drawn.
- A configurable keypad (C4-KC120277) without its keycaps set in Zigbee2MQTT shows the buttons its automation uses.
