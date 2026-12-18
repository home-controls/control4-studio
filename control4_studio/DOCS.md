# Control4 Studio

Control4 Studio shows every Control4 wall device that its c4_device blueprint works with, as
[control4-z2m](https://github.com/home-controls/control4-z2m) brings them to Zigbee2MQTT: keypads, the configurable keypad, dimmers,
switches, the fireplace switch, the fan controller and the switched outlet. It shows the SR250 and SR260 remotes too,
which its c4_remote blueprint works with (see **Remotes** below).

## What it needs

- Home Assistant's MQTT integration, on the broker Zigbee2MQTT uses.
- The control4-z2m extension on Zigbee2MQTT, with Zigbee2MQTT's Home Assistant integration on: c4_device and
  c4_remote hear a device's buttons and a remote's keys through its **Control4 events** entity, and Control4 Studio
  says when one has none. Remote menus need control4-z2m 0.5.0 or later.
- The `c4_device` and `c4_remote` blueprints in Home Assistant, and `c4_kp_led_notify` for LED alerts. Studio ships
  them and offers to install them (see **Blueprints** below).

**Getting started**, next, checks each of these and says what to do about one that is missing.

The other Control4 blueprints (the older SR250 and SR260 remote blueprints) and the packages come from the same
repository, but Studio doesn't install them. To use them, see
[docs/blueprints.md](https://github.com/home-controls/control4-studio/blob/main/docs/blueprints.md).

## Getting started

Open Control4 Studio from the sidebar. While something is still missing, the device list has a **Getting started**
panel at its top: one line for each step, in the order to do them. A step that is done is ticked. The first one that
isn't is open: it says what is wrong, and has the button that fixes it where Studio can, or a link to this section
where it can't. Click any line to open it. The steps follow the house, so a step ticks as soon as it is done.

1. **Home Assistant's MQTT integration.** Add it in Home Assistant (**Settings → Devices & services → Add
   integration → MQTT**), on the broker Zigbee2MQTT uses. Zigbee2MQTT's devices reach Home Assistant through it, and
   Studio finds Zigbee2MQTT through it.
2. **Zigbee2MQTT.** Studio lists every Zigbee2MQTT instance it finds on that broker. If it finds none, check that
   Zigbee2MQTT is running and uses the same broker as Home Assistant's MQTT integration.
3. **control4-z2m on Zigbee2MQTT.** [control4-z2m](https://github.com/home-controls/control4-z2m) is what lets
   Zigbee2MQTT talk to Control4 devices. **Install** puts its newest release on an instance, and **Update** a newer one
   where the release there is too old for something the house has (the menus on a remote's screen need 0.5.0). Studio
   can do this only where `advanced.enable_external_js` is on in the instance's Zigbee2MQTT settings: turn it on there,
   or install control4-z2m by hand as its own README says. Once one instance has control4-z2m, another without it is
   marked **Optional**: Studio can't tell whether it has Control4 devices, because they only show once control4-z2m is
   there. Install it there too if it has.
4. **Studio's blueprints in Home Assistant.** **Install** adds a blueprint Home Assistant doesn't have, and
   **Install Studio's copy** replaces one that differs from the copy Studio was built with (the copy it replaces is
   kept, see **Blueprints** below). c4_device is for wall devices. c4_remote is **Optional** until the house has a
   remote, and c4_kp_led_notify until it has an LED alert.
5. **Your Control4 devices in Home Assistant.** Pair them in Zigbee2MQTT, on an instance with control4-z2m, with
   Zigbee2MQTT's Home Assistant integration turned on. Each one shows in the list as soon as Home Assistant has it. A
   device with no **Control4 events** entity can't run an automation: update control4-z2m on its Zigbee2MQTT instance,
   and check that Zigbee2MQTT's Home Assistant integration is on.
6. **A first device set up.** Pick a device in the list, click a button on its drawing, choose what it does, and
   **Save**.

When every step is done the panel goes. Devices that aren't set up yet don't keep it there: one device set up is
enough, and the rest are counted under **Not set up**. If something goes missing later (a blueprint that differs after
Studio is updated, a device without its events entity), the panel is back. **Hide** folds it to one line, which this
browser remembers until something else goes missing; **Show** opens it again.

## The device list

The device list shows every device and remote, room by room: each device's LEDs and what it controls, live, with the
LED alert it shows. Its filters show what is on now, what isn't set up, what needs attention, and what other
automations still set up in part (**Set up elsewhere**, see **Other automations** below).

**A device in trouble.** A device that is off the network says **Offline** on its card, and a remote whose battery is
under 20 % says **Battery low**. Both count under **Need attention**, with a device that has no Control4 events entity
or two automations. A device moves there as it happens, and back when it returns: the page does not need a refresh.
The header of a device's page says the same, and where Zigbee2MQTT gives them, when it last heard from the device
(**Last seen**), how well (**Link quality**, 0 to 255) and a remote's battery. Last seen and link quality are as they
were when the page was read. Studio reads this from the entities Zigbee2MQTT makes for the device in Home Assistant,
so each part shows only when Zigbee2MQTT gives it:

- **Offline** needs `availability` turned on in Zigbee2MQTT (`availability: enabled: true`). Home Assistant then has
  every entity of a device Zigbee2MQTT can't reach as unavailable, and that is what Studio looks for. Zigbee2MQTT gives
  a mains device up after 10 minutes without an answer and a battery device (a remote) after 25 hours, unless
  `availability` sets other times. With it off, no device is ever shown as offline. If every device is Offline at
  once, look at Zigbee2MQTT itself: its entities go unavailable too when it stops.
- **Last seen** needs `advanced.last_seen` set in Zigbee2MQTT (`ISO_8601`; it is `disable` until you set it), and the
  device's **Last seen** entity enabled in Home Assistant, where Zigbee2MQTT leaves it disabled. While a device is
  offline its Last seen entity is unavailable too, so Studio can't say when it was last heard from.
- **Link quality** needs the device's **Linkquality** entity enabled in Home Assistant; it is disabled to start with too.
- **Battery** is the remote's own battery entity, which is there without any setting.

At the foot of the list are **Earlier blueprint copies**, once Studio has kept one (see **Blueprints** below), and
**Export and import** (its own section below).

## A device's page

Pick a device to see it drawn as it sits on the wall:

- what each button does on a tap, a double, triple or quadruple tap, and a hold;
- what its LED shows, in the colour and brightness the current states give it, by day and by night: on and off, the
  Fault colour (something it watches can't be reached, or a Scene's set-up is wrong), the lights' own brightness with
  **ON brightness follows the lights**, and the night look, which waits for the room lights to go off when
  **Only once the room lights are off** is on. **Night** is picked for you while the entity **Night follows** names is
  on;
- the LED alert it shows now, on the LEDs the alert names, in its colour and with its effect, and named under the
  drawing. Of several alerts the one with the highest priority shows, as on the device;
- what each button controls and whether that is on right now, in the list under the drawing (pointing at a row marks
  its key);
- what its buttons last did, under **Recent**;
- the device-wide settings of its c4_device automation, with the ones changed from the blueprint's defaults in bold;
- the device's own settings, which Zigbee2MQTT exposes for it (see **Device settings** below).

**Find a button.** Press a button on the wall; its key flashes on the drawing. Turn on **Find** to have the editor
jump to the button you press.

**Editing.** Click a button on the drawing to set it up: what a tap does, its Targets or Scene, double, triple and
quadruple taps (one of which can be **Room Night Mode**: it toggles the room's night look), hold to dim, and its LED. A
hold either steps the lights' brightness (**Stepped**) or has Zigbee2MQTT ramp them smoothly until you let go
(**Smooth**, for lights on Zigbee2MQTT; which lights can is in
[docs/blueprints.md](https://github.com/home-controls/control4-studio/blob/main/docs/blueprints.md)). On a button whose
Targets are a fan, a hold steps the fan's speed instead. On a dimmer or switch whose load only powers smart bulbs (or a
fan), **Keep its own load on**, under the drawing, turns the load back on if it goes off while the paddle doesn't drive
it. Its automation's settings are below. Under **Day / night**, **Night follows** makes the night look follow an entity
(a house Night Mode) instead of the clock, and **Use on every device** saves it on every other device's automation.
**Save** writes the device's c4_device automation (a new one for a device that has none); it is a normal Home Assistant
automation, which still opens in Home Assistant's own editor. If someone changed it there since you opened it, Save
stops and asks you to reload. Each save keeps the version it replaced (the last 10), under **Earlier versions**; a
save Home Assistant refuses keeps none. If Studio can't keep that copy (the add-on's disk is full, say), nothing is
saved and the message says so: your edits stay in the editor.

**Keycaps (C4-KC120277).** The configurable keypad can't report which keycaps are fitted. **Set keycaps** picks the
layout and writes it to Zigbee2MQTT (`button_layout`, numbered by keycap); button numbers can change, so check each
button after (**Check buttons**). The split up/down pair's halves are drawn left = position 6, right = 7; which is up
is not confirmed on this model.

**Finish and engravings.** Pick the device's finish under its drawing, and type a key's engraving in the button
editor (keypads and the fan controller), so the drawing looks like the wall. Studio keeps these itself, in
`/data/appearance.json`: they never change the device or its automation, and they are saved as soon as you pick or
type them.

**Copying a set-up.** A house has many devices that are set up alike, so a set-up can be copied instead of made
again by hand. Both copies show, for each device, what comes over and what doesn't before anything is changed.

- **Copy to…**, at the foot of a button's panel, copies that button onto other buttons: of the same device, and of
  other devices, listed by room with their drawings and their buttons as each device has them. What comes over is what
  a tap does, the double, triple and quadruple taps (and Room Night Mode's), hold to dim with its style, and the LED
  colours by day and at night. What the button controls (its Targets, a Scene's lights, its LED watches) comes only
  with the tick **With what it controls**: on the same device the tick is on to start with, on other devices it is
  off, so each button keeps its own lights. The other LEDs a button lights (its LED colour selects) never come: they
  are that button's own.
- **Copy its set-up to…**, at the top of a device's page, copies every button and the automation's settings onto
  other devices of the same model. Each one keeps the device it is for and its Zigbee2MQTT base topic, and, unless you
  tick **With what it controls**, its own Targets, Scene lights, LED watches, Room extras and Room lights. Finishes
  and engravings are not part of it.

What doesn't fit where it lands is left as it was there, and the list says why: a hold on a paddle half that drives
its own load (the load ramps itself), LED colours on a model whose LEDs c4_device doesn't drive, and a Scene without
its lights (a Scene is its lights, so it comes whole or not at all). A configurable keypad (KC120277) takes a whole
set-up only from one with the same keycaps fitted, numbered the same way, because a button's number follows from its
keycaps: with other keycaps, or with one keypad's not set, it is refused and says which; with neither's set the copy
goes ahead with a note to check each button. Button by button always works.

Where a copy lands decides how it is kept. On the device you are on, it lands as unsaved changes: check it, then
**Save** as usual. On another device it is saved at once when you press **Copy**, the way that device's own page
saves it: the version it replaces is kept under its **Earlier versions**, and if its automation changed in Home
Assistant since the list was shown, that device is left alone and says so while the others are saved. Every device
gets its line: saved, not saved and why, or left as it was. Two kinds of device are copied onto only if you tick
their question first: one that is not set up yet (the copy makes its automation), and one with unsaved changes of its
own in this browser (they are dropped). A copy to other devices is made from what this device has saved, so with
unsaved changes the page asks you to save first.

**Recent.** Under the drawing, **Recent** says what the device's buttons last did: when, which button, what it was
(a tap, a double, triple or quadruple tap, a hold, Room Night Mode, the LEDs repainting) and what it acted on ("Turned
off Hall and Stairs"). One that did nothing or stopped says why: the automation's condition did not pass, the press
was not a single tap, the button was let go before it was a hold, the error it stopped on, or that it is still
running. A button's panel shows its last press the same way. Each one has **Trace**, which opens that run's trace in
Home Assistant, with every step it took. The list is read again when a button is pressed on the wall and when the page
opens. Studio reads it from Home Assistant's traces and keeps nothing itself, so it shows only what Home Assistant
still has: an automation's last 5 runs unless the automation says otherwise (`trace: stored_traces:` in its YAML). One
press is several runs, because each thing the device sends for a press starts one and the automation acts on one of
them, so that is the last press or two. Runs of one press are one line, with the rest folded under the one that says
most, and LED repaints close together are one line too.

**Other automations.** Studio edits a device's c4_device automation and its LED alerts, but a house often has others
that use the same device: a hold written out by hand, a fan stepped by a hold, an automation that sets or flashes its
LEDs, or a blueprint's that lists it. Studio reads every automation's config, finds the ones that name the device (by
its device id, its Zigbee address, its Control4 events entity or one of its LED settings, not by the light it drives),
and lists them under the drawing with what each does with it. A button whose tap, hold or double, triple or quadruple
tap one of them handles says so on that row ("Holding it runs “…”"), and warns when this automation acts there too.
Each name opens the automation in Home Assistant. Studio never changes them, except when you move one in.

**Move into Studio.** When c4_device can do what another automation does for a device, the page offers to move it in: a
written-out hold that dims becomes the button's hold (Smooth when it sent Zigbee level moves), one that steps a fan's
speed becomes the fan hold, and an automation that turns a dimmer's load back on for its smart bulbs becomes **Keep its
own load on**. It comes over as unsaved changes, with a list of what comes over, what saving turns off and what doesn't
move (with what to do instead), and it stays with your unsaved changes if you leave the page. Saving turns off the old
automations you tick; none is ticked to start with, and none is deleted. Look at one before you tick it: what else it
did stops. Only an automation whose whole work comes over, as far as Studio can read it, can be ticked: one that does
more (a script on another button, a message, another light, another remote, only at a time) stays on and is listed, as
is one Studio can't read. An automation that keeps several devices' loads on stays on until the last of them has moved,
and one that also works another device's buttons is never turned off by one device's move. Where nothing can move, the
page still lists what other automations do and what to do about each.

**LED alerts.** Below the drawing, a device with LEDs lists the alerts that show on it: while something is in a
state (a door open, the washer finished, a lock unlocked), an effect in a colour on the LEDs you pick, until it clears
or a number of times, with a priority for when two land on the same LEDs. One that clears can blink a few times first
and then hold its colour, and it can be dimmer at night, from the house's Night Mode or another entity that is on at
night. **Add an alert**, **Edit** and **Save the alert** write a c4_kp_led_notify automation, each on its own, with
the same stale check and backups as a device. An alert can show on several devices (**Also on**): **Take off** removes
it from this one and leaves it on the others, **Delete** removes the last one (Studio keeps a copy in its backups).
If Home Assistant has no c4_kp_led_notify, or an older one, the section offers to install Studio's. An automation
of your own that flashes the LEDs itself hands them over by turning on an entity the alert watches: see
[Handing an LED over to an alert](https://github.com/home-controls/control4-studio/blob/main/docs/blueprints.md#handing-an-led-over-to-an-alert).

**Device settings.** At the bottom of a device's page are the settings that live on the device itself, as
Zigbee2MQTT exposes them in Home Assistant: "Paddle controls local load", each paddle half's button behaviour, Default
On, minimum and maximum brightness, fades and hold ramps, LED modes and colours, the backlight, multi-tap timing.
They are grouped (Paddle and load, Dimming, LEDs, Timing, Other) and drawn from what the device has, so a setting a
newer Zigbee2MQTT adds shows up too. Each one is set on the device the moment you change it, through Home Assistant,
as its own device page does: there is no Save, and the change says whether the device reported it back. A setting
the device's automation writes itself (a keypad's backlight brightness, with **Dim the backlight at night** on; a
dimmer's Default On Brightness, with **Night dim**) is shown but not edited here: change it in the automation's settings.

## Remotes (SR250 and SR260)

A remote's page draws it with its screen as c4_remote will show it. **Save** writes the remote's c4_remote automation
(a new one for a remote that has none), with the same stale check and earlier versions as a device.

- **Keys:** click a key to choose what it does: send a command to the player's `remote` entity, run an action (once
  per press), or nothing. Under **Player**, a **preset** (Apple TV, Android / Google TV, Roku) gives every key its
  command, so a key left blank sends the preset's; type `none` to send nothing. The volume keys and Mute go to the
  **volume player** (Mute only to one that can mute), and Play, Pause, Stop and the skips can go to a media player
  instead of the remote entity (**Transport keys**). Only the arrows, volume, channel, page, rewind and fast forward
  repeat while held. The editor says what a press does now, with the preset's command where it applies.
- **Menus:** up to six, each shown by a key (Watch, List, I, a colour key, …). A menu lists items of your own (a label
  and an action each), a media player's sources (opening on the one playing), entities with their state (a switch
  toggles, a scene or script runs, a dimmable light opens its levels, a fan its speeds, a thermostat warmer, cooler
  and its modes), or rooms (a pick switches the remote to that room, kept in an `input_text` helper, and an Entities
  menu can follow it). Up, Down, OK and Cancel move around a menu; a menu nobody uses closes after **Menu timeout**.
  A key with a menu shows it instead of its command or action. Turn on **Also run the key's action** in a menu and
  the key does both: its action first (Watch turns on the TV and the receiver), then the menu (the TV's apps).
- **Screen:** click the screen for line 1 (the room: typed, from the room helper, else the remote's area), line 2
  (the player's app, and how long a menu pick shows there), and on an SR260 the text colour: one for playing, paused
  and idle, an alert colour while an alert entity is on, open or unlocked, and dimmed while a **Dark** entity is on.
  **Day** and **Night** under the drawing show both.
- **Find:** press a key on the remote; it flashes on the drawing, and with **Find** on the editor jumps to it.
- **Moving from the older remote blueprints:** a remote set up with them (`c4_sr260_media_player`, a menu dispatcher,
  `c4_sr260_screen`, the SR250 ones) shows **Move to c4_remote**. It brings their set-up in as unsaved changes: every
  key does what it did (the preset is the one that needs the fewest commands typed), a menu a key opened becomes that
  key's menu (one that also ran the key's action keeps doing both), and the screen settings come over. A panel lists what doesn't move and what works differently. Check it,
  change what you like, and save: the c4_remote automation is made, then the older automations are turned off. None
  is deleted, so turning them back on undoes the move.

## Blueprints

Studio edits automations made from three blueprints, and carries its own copy of each: c4_device, c4_remote and
c4_kp_led_notify.

- **The check:** if Home Assistant's copy of one differs from Studio's, or isn't there, a banner says so and can
  install Studio's copy, and so does **Getting started** on the device list. Studio keeps the copy each install
  replaced, the last 10 of each blueprint (in the add-on's `/data/blueprint-backups`).
- **Banner or Getting started:** on the device list the open **Getting started** panel speaks for the c4_device
  blueprint, so the blueprint's banner isn't drawn above it. The banner shows there when the panel is folded or gone,
  and on every other page.
- **Putting a blueprint back:** to go back to a copy an install replaced, click **Earlier copies** in the blueprint's
  banner. Where there is no banner (Home Assistant's copy matches Studio's, or Getting started stands in for it), open
  **Earlier blueprint copies** at the foot of the device list instead. Each copy says when it was replaced and how it
  differs from Studio's (the inputs only one of them has, and the defaults that differ). **Put back** asks first, then
  replaces the blueprint in Home Assistant with that copy and reloads automations. The copy it replaces is kept too,
  so a put-back can itself be put back.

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
- **Needs:** `advanced.enable_external_js` on in each instance's settings (an instance with it off is listed, but
  left alone), and Home Assistant's MQTT integration on the same broker as Zigbee2MQTT.

## Export and import

Studio keeps some things in the add-on itself, not in Home Assistant: each device's finish and engravings, and the
earlier versions of each automation it saved (a device's, a remote's, an LED alert's). **Export and import**, at the
foot of the device list, carries them to another add-on (stable and pre-release each keep their own) or to another
Home Assistant.

- **Export to a file** saves `control4-studio-export-<date>.json`. Nothing is changed by it. If no file is saved (some
  phone apps can't save one), **Show it as text instead** shows the same text to copy.
- **Import** takes a file Studio exported, or its text pasted. It first lists what it would change, device by device,
  and changes nothing until you press **Import**.
- **What is in the file:** for each device its Zigbee address, Home Assistant's id for it, its name and model, its
  finish and engravings, and its automation's earlier versions. It is JSON you can read.
- **What is not:** the automations themselves. They are Home Assistant's, and its own backup covers them. The
  blueprints' earlier copies stay behind too: a blueprint is the rules every device runs, and a file should not be a
  way to bring those in unread. Earlier versions of an automation Home Assistant no longer has (an LED alert you
  deleted) are not in it either.
- **Finding a device:** by its Zigbee address first, so the file still fits after a device was paired again or the
  house moved; else by Home Assistant's id. An LED alert is found by its automation's id, else by its name when one
  alert has it. What isn't in this Home Assistant is listed and left out.
- **Finishes and engravings:** the file fills what is empty here. Where a device here already has another finish, or a
  button another engraving, it stays, unless you tick **Replace what is here**. Nothing here is ever removed.
- **Earlier versions** are added by their time, never twice, under the automation the device has here, and each
  automation keeps its last 10. A device with no automation here yet can't keep any: set it up and save it, then
  import the file again.
- **Import a file only if you know where it came from.** An earlier version in it can be loaded into the editor like
  one of your own, with the actions it holds. Nothing from a file runs until you load it and save.
- **Importing the same file again** changes nothing.
- **A file Studio can't use** is refused whole, and nothing is changed: one that isn't Studio's export, a damaged one,
  or one from a newer Control4 Studio (update first). Inside a file it does read, anything it wouldn't keep itself is
  left out and listed. The largest import is 15 MB.

## Releases and pre-releases

Home Assistant installs Control4 Studio from a branch of its repository: add
`https://github.com/home-controls/control4-studio#stable` for releases, or `#prerelease` for each release candidate as
well (shown as **Control4 Studio (pre-releases)**). Either way it downloads the add-on as a ready-made image; nothing
is built on your machine. To change channel, remove one repository and add the other: Home Assistant counts them as
two add-ons, so the new one starts without the old one's finishes, engravings and earlier versions. Export them from
the old one before you remove it, and import the file into the new one (**Export and import**, above).

## When something goes wrong

- **If it stops answering:** turn on **Watchdog** on the add-on's page (**Settings → Apps → Control4 Studio**). Every
  30 seconds the add-on is asked whether its server still answers. If it doesn't for about two minutes, or the add-on
  stops by itself, Home Assistant restarts it. With Watchdog off, a server that hangs stays that way until you restart
  the add-on.
- **A message in the corner** says what a save, an install or an update was told when it failed. **Something went
  wrong** there means Studio hit an error it didn't expect; reload the page if it keeps happening.
- **"This page couldn't be shown"** takes a page's place when Studio fails to draw it. It shows the error, **Reload**,
  and a way back to the device list. Anything not saved on that page is lost.
- **The add-on's log** (the add-on's **Log** tab in Home Assistant) has a line for every request that failed: what
  was asked, the status it was answered with and what it was told, such as
  `Control4 Studio: POST /api/z2m/update answered 400: That is not a control4-z2m release on offer.` A line that says
  `failed 502` is Home Assistant not answering or refusing, or an error in Studio (then the lines under it say where).
  The log never holds what a request carried (a set-up, a token). Add the lines when you report a problem.

## Limits

- The LEDs are drawn from the current states by c4_device's own rules, copied (a test checks each against the
  blueprint). Not drawn: the pressed colour, an alert that plays a set number of cycles and the blinks before an alert
  (**Blink first**), which all show for a moment; a button that lights other LEDs than its own (**Other LEDs**); and an
  alert whose LEDs are numbered by slot on a configurable keypad (the page names it). A room's own Night Mode switch
  isn't read: pick **Night** to see its look. An alert's chase, bounce and fill are drawn as a wave, and an alert with
  **Give up after** is drawn for as long as its condition holds. **Night dim** changes what a tap does, not an LED:
  with **ON brightness follows the lights**, the LED shows the level the lights came on at.
- Of two alerts with the same priority the device shows whichever came last; Studio draws one and names the other.
- A configurable keypad (C4-KC120277) without its keycaps set in Zigbee2MQTT shows the buttons its automation uses.
- What another automation does with a device is read from its config, not run. A blueprint's automation shows only
  that it uses the device (its triggers are in the blueprint), except the keypad LED notification blueprint, which
  flashes its LEDs.
- A button can't be tried from its page: the way to test one is to press it on the wall, and **Recent** then says
  what it did.
- **Recent** has been tried in the demo house and against traces captured from a real Home Assistant, not yet on a
  real one's page: a hold's and a multi-tap's runs follow what Home Assistant's source says a trace holds.
- Offline, last seen, link quality and battery follow what Zigbee2MQTT's documentation and source say it gives Home
  Assistant. A real device has not been unplugged to see it yet.
- No SR250 has been tried yet: its keys and screen follow recordings of what an SR250 sends. The remotes' keys are
  laid out from their key codes and product photos.
