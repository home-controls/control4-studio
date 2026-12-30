# Changelog

## 0.9.1

A hold stops when its button is let go, Studio holds up when Home Assistant is slow or its connection drops, and
typing and edits on the page are no longer lost.

- **A hold stops when you let go** (c4_device). A hold could miss its button's release and run on, taking the lights to
  full or to the minimum, or a fan through its speeds. This was most likely with lights that are slow to answer. The
  hold now also checks the device's own button events, so it stops when the button is up. A fan let go just after the
  hold turned it on no longer goes on stepping, and a Smooth hold let go at once stops at once instead of running to
  the end. Install Studio's copy of the c4_device blueprint (the banner offers it) to get this.
- **No template warning from a remote** (c4_remote). A run that a key press didn't start, such as the player or an
  alert changing and the remote's screen being updated, left a template warning in Home Assistant's log each time.
  What the remote does is the same. Install Studio's copy of the c4_remote blueprint to get this.
- **Typing works as you expect.** A number typed into a device's own setting was sent after its first digit: typing 42
  set it to 4. It is now set once, when you leave the field or press Enter. A number or time you empty goes back to
  what it was instead of becoming 0. **Something else (YAML)** can be typed in again: it no longer rewrites the text at
  each key or closes while you type.
- **Edits are kept.** A change made while a save was under way is kept as an unsaved change instead of being lost
  under "Saved". After **Discard**, an event's or a script's data rows show what was saved, not what you discarded.
  **Use on every device** leaves out devices with unsaved changes and names them. A save that gets no answer says
  Studio didn't answer and can be tried again, instead of staying on "Saving…".
- **The page reconnects on its own.** After the add-on restarted, an open page could stay on **Reconnecting** until
  you reloaded it. It now reconnects, and reads what changed while it was away. A connection to Home Assistant that
  goes quiet without closing is noticed and made again.
- **Studio holds up when Home Assistant is slow or odd.** A message Studio couldn't read could stop the add-on. It now
  leaves a warning in the log. If Home Assistant fails to give one automation's config, the device no longer looks
  not set up, so a save can't make a second automation for it. An automation turned off while Studio was reading the
  automations now shows as off. Many changes at once, such as when Home Assistant starts, no longer start many reads
  of every automation.
- **Moving a remote from the older blueprints** no longer fails every Save with "Only this remote's own older
  automations can be turned off." when one of those automations was deleted or renamed while you were editing. The
  move leaves that automation out, and your edits are kept.
- **Times are read as Home Assistant reads them.** A wait written `00:05` in an automation is five minutes, as Home
  Assistant reads it, not five seconds. A device moved into Studio no longer turns such a wait into one that acts at
  once.
- **One odd automation no longer breaks the device list.** A hand-written c4_device automation with one entity, or
  none, where the blueprint takes a list made every device's page fail to load. It is now read as the list it means.
- **Report a problem** now also takes out passwords and tokens under longer names, IPv6 addresses, the host named in a
  failed look-up, and Zigbee addresses inside entity ids.
- **Smaller fixes:** a paused or idle media player shows as on, as c4_device counts it. Keycaps are read and set on a
  Zigbee2MQTT whose base topic has two levels. An entity after a word in a template (`not light.…`) shows by its name.
  **Also run the key's action** on a remote's menu now counts as a change. Discard after a failed save clears the
  error. Backups and finishes files are always written whole, even when the disk is full.
- **Behind the scenes:** Claude now approves release candidates. Every release still waits for the maintainer's
  approval.

## 0.9.0

Tell us when something goes wrong, and test a Control4 device Studio can't set up yet, from Studio itself.

- **Report a problem.** The new button in the header, and the one on an error or a failed save, gathers what a bug
  report needs: Studio's, Home Assistant's, Zigbee2MQTT's and control4-z2m's versions, the page and device you were
  on, and Studio's recent warnings and errors. It takes out private data first (names of devices, areas and people
  become `device 1`, `area 2`; Zigbee addresses keep their last four digits; IP addresses, web addresses and tokens go),
  shows you every word, and lets you change it. Nothing is sent until you press **Open on GitHub**, which opens a bug
  report filled in with it.
- **Test this device.** A Control4 device under **Can't be set up here yet** that runs on Zigbee2MQTT now has
  **Test this device**: Studio asks it read-only questions (its firmware, its buttons and LEDs), then asks you to tap,
  double-tap and hold each button and records what the device sends. The result is a device report, cleaned the same
  way, that you can open on GitHub or download. It never changes a setting on the device. With a report, support for
  the model can be added.
- **A quiet log.** The add-on's health check no longer leaves a 403 line in its log every 30 seconds, and it now
  notices a server that answers with an error, not only one that has stopped.
- **Automations made from your own blueprints** are no longer taken for ones written out. One that hears several
  Control4 devices' presses (a room-activity timer, say) showed on each of them as "Another automation sets up part of
  this device", asking you to set it up on each and turn it off. It now shows as using the device, and nothing more.
- **Behind the scenes:** the repository now has Claude review pull requests, triage and fix issues, audit the code and
  prepare releases; every release still waits for the maintainer's approval before it reaches Home Assistant.

## 0.8.4

A device that moved to Zigbee2MQTT no longer shows twice, and a keypad tap can mean 100 %.

- **No device twice in the list.** A Control4 device that Home Assistant also kept from another integration, such as
  ZHA before it moved to Zigbee2MQTT, showed both where it belongs and under **Can't be set up here yet**, as a model
  Studio "can't set up yet" though it can. The entry left behind is now known by its Zigbee address and left out.
  A Control4 device Home Assistant has only through another integration is still listed there, now saying which one
  and that Studio sets up the devices control4-z2m runs.
- **Tap goes to full** (c4_device, in Dimming, off unless you turn it on). A tap that turns lights on brings them to
  100 %, not their last brightness or the Day level; a Toggle tap on lights that are on but dimmed brings them up to
  100 % instead of turning them off, and the next tap turns them off. While Night dim is on, the night level stands
  for 100 %. Install Studio's copy of the c4_device blueprint (the banner offers it) to use it.

## 0.8.3

Three more Control4 devices can be set up: the forward phase dimmer, the dimmable outlet and the switched receptacle.
control4-z2m supports each, but still marks that support untested: if one of them doesn't behave, say so in an issue on
control4-z2m.

- **The C4-FPD120 forward phase dimmer.** control4-z2m runs it as an APD120, so c4_device and Studio take it as one:
  its paddle's top and bottom halves, each with its LED and its button behaviour, hold-to-dim on a half that doesn't
  drive the load, **Keep its own load on**, and Night dim setting its own Default On Brightness.
- **The LOZ-5D1-W dimmable outlet.** Taken like the LOZ-5S1-W switched outlet: Outlet 1 and Outlet 2, each driving its
  own outlet (here a light that dims), and no LEDs c4_device drives. A hold ramps the button's Targets, as on the
  switched outlet.
- **The C4-V-ROSW120 switched receptacle.** Its one button, which switches its outlet, and no LEDs. It is drawn as
  an in-wall receptacle, the whole face its button.

Install Studio's copy of the c4_device blueprint (the banner offers it) to pick them in Home Assistant too.

## 0.8.2

A remote's key can show a menu and run its action too.

- **Also run the key's action.** Before, a key with a menu showed it instead of its action, so Watch could list the
  TV's apps or turn on the TV, the receiver and the projector, not both. A menu now has **Also run the key's action**:
  on, a press runs the key's action first, once, then shows the menu. It is off unless you turn it on, so a remote
  set up before does what it did. Install Studio's copy of the c4_remote blueprint (the banner offers it) to use it
  from Home Assistant's own form too.
- **Moving from the older remote blueprints keeps both.** A key that ran an action and opened a menu (Watch with
  `on_watch` and the Watch menu) used to lose its action in the move, listed under what doesn't move. It now keeps
  it, with the menu's new switch on.

## 0.8.1

No Control4 device is left out of Studio without a word, and the 2-button keypad can be set up.

- **Devices Studio can't set up are listed, with why.** Before, a Control4 device of a model Studio doesn't take was
  left out of the device list with nothing to say it was there. That includes every device that has just joined
  Zigbee2MQTT: until its check-in names its model, control4-z2m calls it **C4-Zigbee**. They now show under the list,
  in **Can't be set up here yet**, each with what to do: press one of its buttons so it checks in, update control4-z2m
  for a model it doesn't support yet (named, from the device's **Reported model**), or wait for Studio to take a model
  control4-z2m already supports. They count among the devices that aren't set up. A device that has just joined moves
  into the list by itself once it checks in.
- **The C4-KP2-Z 2-button keypad.** c4_device and Studio take it like the KP3-Z: two buttons, top and bottom, each
  with its LED. Install Studio's copy of the c4_device blueprint (the banner offers it) to pick one in Home Assistant.
  control4-z2m's support for the KP2-Z is still marked untested: if the bottom button does nothing, say so in an issue
  on control4-z2m.

## 0.8.0

Control4 Studio says more about the house and about itself: what a button last did, a device that is offline, what
is still missing in a new house, and what went wrong when something fails. A set-up can be copied to other devices,
and what Studio keeps for itself can be carried to another add-on.

- **The add-on comes ready to run.** Home Assistant downloads it as an image instead of building it on your machine,
  so an install or an update is quicker and needs no build. It also has a health check: turn on **Watchdog** on the
  add-on's page, and Home Assistant restarts it if its server stops answering for about two minutes. A copy of your
  own under `/addons/` now needs a `#` in front of the `image:` line in its `config.yaml`, or Home Assistant downloads
  the released image instead of building your files.
- **Getting started.** While something is still missing, the device list has a panel at its top with each step in
  order: Home Assistant's MQTT integration, Zigbee2MQTT, control4-z2m on it, Studio's blueprints, your devices, and a
  first device set up. A step that is done is ticked; the next one says what is wrong and has the button that fixes
  it (install a blueprint, install or update control4-z2m) or a link to the guide. The panel goes when everything is
  in place, and **Hide** folds it. While it is open on the device list, it stands in for the c4_device blueprint's
  banner there.
- **Recent: what a button last did.** Under a device's drawing, **Recent** lists its buttons' last presses: when,
  which button, what it was (a tap, a double tap, a hold, …) and what it acted on. A press that did nothing or stopped
  says why, and each one opens its trace in Home Assistant. A button's panel shows its last press. Studio reads this
  from Home Assistant's traces and keeps none, so it shows what Home Assistant still has: an automation's last 5 runs,
  a press or two.
- **The drawing shows more of what the wall shows.** An LED alert that is showing is drawn on its LEDs, in its colour
  and with its effect, on the device's page and in the list, and named under the drawing. The Fault colour is drawn
  (something a button watches can't be reached, or a Scene's set-up is wrong), and so is the lights' own brightness
  with **ON brightness follows the lights**. **Night** is picked for you while the entity **Night follows** names is
  on.
- **The night look in the drawing is now exactly the blueprint's, so it may look different from before.** An LED
  whose night colour is left "same as day" keeps its day colour and its day brightness. With **Only once the room
  lights are off** (the default), **Night** keeps the day look while a room light is on, and a note under the drawing
  says why. An LED the automation doesn't paint is drawn unlit. Nothing changes on the wall: the drawing was wrong
  before.
- **Copy a set-up.** **Copy to…** on a button's panel copies that button onto other buttons, of the same device or of
  others. **Copy its set-up to…** at the top of a device's page copies every button and the automation's settings
  onto other devices of the same model. Each device keeps its own lights unless you tick **With what it controls**,
  and a list says what comes over and what doesn't before anything is changed. A copy onto another device is saved at
  once, with the version it replaces kept under that device's **Earlier versions**.
- **Export and import.** Finishes, engravings and each automation's earlier versions live in the add-on, so they
  used to stay behind when you switched between the stable and pre-release add-ons or moved to another Home
  Assistant. **Export and import**, at the foot of the device list, saves them to a file and reads one back. An
  import lists what it would change first, never removes what is here, and finds each device by its Zigbee address.
  The automations themselves are not in the file: Home Assistant's backup covers them.
- **A device in trouble shows.** A device that is off the network says **Offline** on its card, and a remote whose
  battery is under 20 % says **Battery low**; both count under **Need attention**, as it happens. A device's page
  also shows when it was last seen, its link quality and a remote's battery. This needs Zigbee2MQTT to give it:
  `availability` turned on for Offline, `advanced.last_seen` set and the **Last seen** entity enabled for last seen,
  and the **Linkquality** entity enabled for link quality. Without them Studio works as before.
- **A blueprint can be put back.** Studio keeps the copy each blueprint install replaced, now the last 10 of each
  (they used to pile up). **Earlier copies**, in a blueprint's banner and at the foot of the device list, lists them
  with how each differs from Studio's, and **Put back** installs one again.
- **Errors say what happened.** A save, an install or an update that fails says what it was told, and the add-on's
  log has a line for every request that failed. A page Studio can't draw shows the error with **Reload** and a way
  back, instead of an empty panel, and an error nothing caught shows a message. A request that is too large or isn't
  readable is answered as that, no longer as a Home Assistant failure.
- **A backup that can't be written stops the save.** If Studio can't keep a copy of what a save, an install or a
  put-back replaces (a full disk, say), nothing is changed and the message says so. A save Home Assistant refuses no
  longer uses up one of an automation's 10 earlier versions.
- Under the hood: the page is opened and used in a browser on every change, each rule the drawing copies from a
  blueprint is checked against the blueprint, and a release needs a release candidate on the same commit first.

## 0.7.1

- **Moving in turns off only what you tick.** A move lists the old automations it can turn off, each with a link to it
  in Home Assistant, and none is ticked to start with: Studio reads what an automation does, but not all that its
  templates may do, so whether it has anything else to do is yours to say. Before, saving turned each of them off.
- **Move into Studio offers only what it really replaces.** It offered to turn off an automation that wasn't
  what c4_device would do: one that turns something else on when a dimmer's load goes off (or only had `turn_on` in its
  id) was taken for **Keep its own load on**, and any automation that runs on a hold was taken for **Hold to dim**, even
  one that runs a script. Now an automation moves only when everything in it is known to come over: a hold of this
  device's buttons alone that only dims their Targets (or only steps their fan's speed), or one that turns the load it
  watches back on, soon, fully and always. One that does anything more (a script on another button, a message, another
  light, another remote's button, a time or a condition), or that can't be read, stays on and is listed with what to do
  instead. Nothing was turned off without being listed first.
- Nothing moves where c4_device wouldn't do it: a hold on a paddle that drives its own load, **Keep its own load on**
  for a model without it or while the paddle drives the load, or into an automation that is turned off.
- An automation that also works another Control4 device's buttons is never turned off by one device's move: it is
  listed on each, to turn off once each is set up. Before, the first device's move turned it off and the second device
  silently lost what it did for it. A hold that only sends something to another Control4 device (dims its load, lights
  its LEDs) is no longer taken for one of that device's own holds.
- A move you haven't saved yet stays with your unsaved changes when you leave the page and come back, so saving still
  turns off what it replaces (before, the old automation stayed on beside the new hold). If the old automation was
  turned off or changed meanwhile, saving just saves and the move is offered again as it then is. A move that only turns
  the old automation off, its hold already being set up here, can be saved, and reloading the page ends a move.
- An automation that sets a dimmer's Default On Brightness for the night is listed under **Doesn't move**, to set up
  with Night dim. One that does several of these things has each listed. A device where nothing can move still shows
  what other automations do and what to do about each, and the device list has a **Set up elsewhere** filter. The Tap
  row warns when this automation acts on a tap too.
- **The entity picker's menu** opens above the rows under it, as wide as its names and within the page. In a narrow
  column, such as a remote's Player settings, it opened under the next row and wrapped each name word by word.

## 0.7.0

Control4 Studio becomes the one place a Control4 wall device is set up: what else uses a device shows on its page,
what another automation did can move into Studio, and the night look, LED alerts and the device's own settings are
set up there too.

- **Other automations that use a device.** A device's page lists every other automation that uses it, read from each
  one's config (by the device's id, its Zigbee address, its events entity or its LED settings, not by the light it
  drives), with what it does: the gestures and buttons it hears, whether it sets or flashes the LEDs, or the blueprint
  it uses. A button whose tap, hold or double, triple or quadruple tap another automation handles says so on that row
  ("Holding it runs “…”"), and warns when this automation acts there too. Each name opens it in Home Assistant.
- **Move into Studio.** When c4_device can do what another automation does for a device, the page offers to move it
  in: a written-out hold becomes the button's hold (Smooth when it sent Zigbee level moves), and an automation that
  turns a dimmer's load back on for its smart bulbs becomes **Keep its own load on**. It comes over as unsaved changes
  with what comes over, what saving turns off and what doesn't move. Saving turns the old automation off; none is
  deleted. One that keeps several devices' loads on stays on until the last of them has moved.
- **Smooth hold to dim.** Each button's hold either steps the lights' brightness, as before (**Stepped**, still the
  default), or has Zigbee2MQTT ramp them by themselves until you let go (**Smooth**). Smooth sends one level move when
  the hold starts and a stop on release, so a Zigbee2MQTT group's bulbs ramp together. The button editor shows the
  choice under **Hold to dim**, and the Dimming settings have **Smooth hold speed** and **Zigbee2MQTT base topic**.
- Smooth works with lights on Zigbee2MQTT that take a level move: bulbs, and Zigbee2MQTT groups on any instance
  (their base topic is read from Home Assistant). Light groups are looked through. Lights that can't take a move (not
  on Zigbee2MQTT, a Control4 dimmer's own load, on/off lights) keep stepping, also on a Smooth button.
- **Keep its own load on.** A DIM1-Z, APD120 or SW120277 whose load only powers smart bulbs (or a fan) can keep that
  load on: while its paddle doesn't drive the load, c4_device turns the load back on (a dimmer's at 100 %) 5 s after it
  goes off, and checks again when Home Assistant starts. Studio shows the setting under the drawing, beside what the
  paddle does. An automation that kept such loads on can be turned off.
- **Night follows an entity.** A device's night look can follow an entity, such as a house Night Mode `input_boolean`
  or `schedule`, instead of its own Night starts / Night ends clock, so the LEDs and the lights change together. The
  LEDs repaint as it turns on and off. In Studio it is under **Day / night**, and **Use on every device** saves it on
  every other device's automation, each as its own page would (stale check, earlier version kept).
- **Night dim covers the paddle's own load.** On a DIM1-Z or APD120 whose paddle drives its load, Night dim also sets
  the dimmer's own Default On Brightness: the night level while **Dim while this is on** is on (never below the
  dimmer's Min brightness), the Day level, or 100 %, otherwise. The paddle then comes on dim at night and a hold ramps
  up from there. An automation that set Control4 dimmers' Default On Brightness for the night can leave them out.
  A dimmer that should come on below 100 % by day needs its **Day level** set.
- **Room Night Mode as a tap choice.** Each button can give its double, triple or quadruple tap to Room Night Mode
  instead of an action: it toggles the room's `room_night` switches (the device's area and its lights' areas), turns the
  button's lights off, has the rooms' devices repaint and blinks to confirm (blue into night, green back, red with no
  switch). Studio offers it on the tap's row as **Room Night Mode**, so the triple tap needs no script call in YAML.
- **A hold steps a fan's speed.** A button whose Targets are a fan (and no light) steps its speed while held, one
  speed every **Fan hold step** (0.8 s): a paddle's top up and bottom down, a keypad button up from off or low and down
  from high, never down to off. Studio's Hold row says so, and **Move into Studio** takes over a written-out fan-speed
  hold on buttons whose Targets are that fan.
- **More action forms.** A double, triple or quadruple tap (or a Tap action) can be set up without YAML for lights on
  at a level with a fade, a fan at a set speed or the speed a helper remembers, firing an event with data, and a script
  with variables. An action nobody touched keeps its exact YAML.
- **LED alerts on the device page.** A device with LEDs lists the alerts that show on it: while something is in a
  state (a door open, the washer finished), an effect in a colour on the LEDs you pick, until it clears or a number of
  times, with a priority. **Add an alert**, **Edit**, and **Take off** (an alert other devices show too) or **Delete**
  (one only this device shows; Studio keeps a backup). Each is a c4_kp_led_notify automation, saved on its own with the
  same stale check and backups as a device. Studio checks Home Assistant's copy of the blueprint and offers its own.
- The c4_kp_led_notify blueprint can **blink first** (a few blinks as it starts, then its effect until it clears) and
  show at a **brightness at night** while a Night entity (the house's Night Mode) is on. Its defaults keep existing
  alerts as they are. docs/blueprints.md says how an automation that flashes the LEDs itself hands them over to an
  alert.
- **The device's own settings.** A **Device settings** section lists the settings Zigbee2MQTT exposes for the device
  (Paddle controls local load, each half's button behaviour, Default On, minimum and maximum brightness, ramp times,
  LED modes, multi-tap timing ...), grouped, and sets each one the moment it changes, as Home Assistant's device page
  does. A setting c4_device writes itself is shown with why, not as a control. The automation's own settings are now
  under **Automation settings**.
- The c4_device and c4_kp_led_notify blueprints have new inputs for all of this. Install Studio's copies when Studio
  offers them; an automation that doesn't set the new inputs works as before.

## 0.6.0

- **SR250 and SR260 remotes.** Each remote is on the Devices page, in its room, with its screen as it shows now, and
  has a page of its own: the remote drawn (Day and Night on an SR260), its keys, its screen and its menus. **Find**
  works as on a keypad: press a key and it flashes on the drawing.
- **Keys:** click a key to send a command to the player's remote entity, run an action, or do nothing. A preset
  (Apple TV, Android / Google TV, Roku) gives every key its command, so most remotes need none typed. The volume keys
  go to a volume player (Mute only to one that can mute), and Play, Pause, Stop and the skips can go to a media
  player. Only the arrows, volume, channel, page, rewind and fast forward repeat while held.
- **Menus on the remote's screen:** up to six, each on a key: items of your own, a player's apps or inputs, entities
  with their state (a dimmable light opens its levels, a fan its speeds, a thermostat its modes), or rooms. They need
  control4-z2m 0.5.0 or later.
- **The screen:** the room on line 1, the player's app on line 2, and on an SR260 the text colour by what the player is
  doing, dimmed at night, with an alert colour.
- **The c4_remote blueprint:** one automation per remote for all of this. Studio saves it, keeps earlier versions,
  checks Home Assistant's copy and offers to install its own, as for c4_device. Its form in Home Assistant sets up a
  remote without Studio.
- **Move to c4_remote:** a remote set up with the older remote blueprints moves to one c4_remote automation from its
  page. Every key, menu and screen setting comes over as unsaved changes, anything that can't move is listed, and
  saving turns the older automations off (none is deleted).
- No SR250 has been tried yet: its keys and screen follow recordings of what an SR250 sends.
- The blueprint check compares what Home Assistant's copy says, not its text. Home Assistant rewrites a blueprint it
  installs (its own YAML style, where it came from, each selector's defaults filled in), so a copy Studio had just
  installed showed as different, and installing it again didn't clear the banner.
- A remote still on the older remote blueprints shows its **Move to c4_remote** banner on its page, not an error as
  well.

## 0.5.3

- Hovering a live state ("1 of 2 on", "All off", "On · 45%") lists each load it counts and what that one is doing
  ("Kitchen: Off", "Kitchen lamp: On · 40%"), on the device cards, in the button list and in the editor's title. A
  pill that counts several loads shows a help cursor.
- A switch's own load counts only where its paddle really drives it, read from the switch's own setting the way the
  c4_device blueprint reads it: a DIM1-Z's "Paddle controls local load", an APD120's or SW120277's top and bottom
  button behaviour (event_only drives nothing; a select the device doesn't have yet counts as factory). With local
  control off the switch is a pseudo 3-way's far end or a keypad, and its load (smart bulbs kept powered, a fan, or
  nothing) no longer counts: it made those switches say "1 of 2 on". Where there is no setting to read, the own load
  counts only while no button has Targets. The list follows a change to the setting live.
- The device page says what the paddle does ("switches its own load", or "works its Targets, like a keypad or the far
  end of a 3-way") and links the other switches that work the same light, a 3-way's partners.

## 0.5.2

- A dimmer, switch, fan controller or outlet shows what it drives itself: the device list, the button list and the
  editor read its own light, switch or fan from Home Assistant ("Kitchen · Off", "Its own load: Kitchen"),
  where they said only "Set up" or "Its own load only" when its buttons have no Targets. A device shows it before it
  is set up, too, and the list follows it live. Settings Zigbee2MQTT exposes as switches don't count.
- Each device card has the same two lines, its live state and whether it is set up, so cards line up; the state
  (On, Off, 45%) stays whole and a long load name is cut instead.

## 0.5.1

- The first release of these changes: 0.5.0 went out only as release candidates (rc1 to rc3), and an install that
  took one shows 0.5.0, so this one is numbered past it to show as an update.
- Install from Home Assistant's add-on store, on a channel: add
  `https://github.com/home-controls/control4-studio#stable` for releases, or `#prerelease` for release candidates too
  (each one offered as an update). Each release moves those branches.
- Live: under each drawing, every button in a list with its LED, what a tap does ("Toggles Kitchen") and what that
  is doing now ("On · 45%", "2 of 3 on", "Unavailable"). Pointing at a row marks its key on the drawing; a click picks
  it. The button editor's title says the same for the button being edited.
- The device list shows each set-up device's live state ("Kitchen · On · 45%"), counts what is on now, and filters to
  **On now**, **Not set up** or **Need attention**. Search also finds rooms.
- Finish: draw a device in its finish (White, Snow White, Ivory, Light Almond, Biscuit, Aluminum, Brown or Black),
  picked under its drawing.
- Engravings: type the text printed on a keypad's or the fan controller's keys, and the drawing shows it, on two lines
  when it needs them. Finish and engravings change only the drawings: Studio keeps them in the add-on's
  `/data/appearance.json`, never in the automation or on the device, and saves them at once.
- What a tap does is a set of cards with a sentence each, instead of a drop-down.
- **Use these colours on every button** copies a button's day and night LED colours to the device's other buttons.
- Fixed: a night LED colour left at its default, "same as day", can be picked again after changing it, and the
  drawing shows the day colour for it at night (it drew the LED dark).
- Fixed: the save bar floats at the bottom of the screen while there are unsaved changes; it sat at the bottom of the
  page, below the device settings.
- Fixed (after rc2): the device settings line up in even rows across the page, a card with a "set" chip as tall as
  one without, and **Earlier versions** is one of them; they were in uneven columns that stopped short of the right
  edge, with Earlier versions running full width against them.
- Fixed (after rc2): a paddle half with no Targets says it drives only its own load, and a button with something set
  but no Targets says "No Targets"; both said "Not set up".

## 0.4.2

- The page is on Home Controls UI 2.2.0: the app menu calls the bridge Stick Bridge, with its own mark.
- The page looks like the rest of the family throughout: its spacing, corners, shadows and type are the kit's, and the
  device cards, status dots, the Find button, the keycap picker and the find hint are the kit's card, dot, button,
  dialog and note. Nothing it does has changed.

## 0.4.1

- The first release of these changes: 0.4.0 was a test build, installed on one Home Assistant before its release
  candidate, and never released.
- Find a button: press a button on the wall and its key flashes on the drawing (in the device list too). With
  **Find** on, the editor jumps to that button.
- A configurable keypad (C4-KC120277) is drawn with its real keycaps, read from its Zigbee2MQTT options
  (`button_layout`, `button_numbering`). **Set keycaps** picks the fitted layout from the kit's 37, drawn small,
  and writes it to Zigbee2MQTT (numbered by keycap) after saying that button numbers can change; **Check buttons**
  then ticks each button as it is pressed. It warns when two caps share a number or a number is past 6.
- Blueprint check: a banner says when Home Assistant's c4_device blueprint is not the one Studio was built with,
  lists the inputs that differ, and can install Studio's copy (the replaced file is kept) after a confirm.
- The add-on maps Home Assistant's config folder read-only, to read the installed blueprint.

## 0.3.0

- Fast: the add-on keeps one connection to Home Assistant open and holds what it needs in memory, kept current from
  Home Assistant's events. It reads only the automations that use the c4_device blueprint. Opening a device no longer
  waits on Home Assistant (it could take 10 s before).
- Live: the LEDs on the drawings follow the lights as they change, on the device page and in the list.
- The device list shows every device as a small drawing of it, by area. Pages open at once: a device is read ahead
  when you point at it, and a page opened before shows straight away.
- The button editor is grouped (a tap, more taps, its LED, more options), steps between buttons, and keeps the
  drawing in view; arrow keys move between buttons. Device settings fold away and say how many are set. The save bar
  counts your changes; Ctrl+S saves.
- Smooth: LEDs fade between colours, the room fades into night, keys move under a click, panels slide in. None of it
  with the system's reduced-motion setting.
- Fixed: the LED colour picker showed only part of the palette.

## 0.2.0

- Editing: each button's Tap mode, Targets, a Scene's lights and levels (or "use the lights as they are now"),
  double, triple and quadruple taps (run scripts, activate scenes, turn on, off or toggle, or YAML), hold to dim,
  LED watches and colours by day and by night, and every device-wide setting. The drawing shows the edits as you
  make them.
- Save writes the device's c4_device automation, or makes one for a device that has none. It stops when the
  automation changed in Home Assistant since you opened it, keeps the replaced version (the last 10, which can be
  loaded back into the editor), and reads the saved automation back.
- Unsaved edits are kept in the browser until you save or discard them.

## 0.1.0

- First version, read-only: every Control4 device c4_device works with, by area; each one drawn with its buttons and
  LEDs (Day / Night), what each button does, and its automation's settings.
