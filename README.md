# Control4 Studio

**Set up your Control4 keypads, dimmers, switches and remotes in Home Assistant by clicking on a picture of them.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/device-page-dark.png">
  <img src="docs/images/device-page-light.png" alt="Control4 Studio's device page: a black three-button keypad drawn with its engravings and lit LEDs, beside the editor for its first button.">
</picture>

If your Control4 wall devices and SR250 / SR260 remotes now run on Zigbee2MQTT, Control4 Studio is the easy way to
decide what every button does. It's a Home Assistant add-on that draws each device as it looks on your wall, in its
finish, with its engravings, and with its LEDs lit the way they are right now, and each remote with its screen as it
will look. Click a button or a key, pick what it should do, and save.

Nothing is locked in. Studio saves an ordinary Home Assistant automation, so you can still open it in Home
Assistant's own automation editor, and Studio picks up changes you make there.

| <img src="docs/images/model-dimmer.png" width="110" alt="Dimmer"> | <img src="docs/images/model-keypad-6.png" width="110" alt="6-button keypad"> | <img src="docs/images/model-configurable-almond.png" width="110" alt="Configurable keypad in Light Almond"> | <img src="docs/images/model-configurable-black.png" width="110" alt="Configurable keypad in black, with engravings"> | <img src="docs/images/model-fan.png" width="110" alt="Fan controller"> | <img src="docs/images/model-outlet.png" width="110" alt="Switched outlet"> |
| :---: | :---: | :---: | :---: | :---: | :---: |
| Dimmer | 6-button keypad | Configurable keypad | Engraved, in black | Fan controller | Switched outlet |

## What you can do with it

### See the whole house at a glance

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/devices-dark.png">
  <img src="docs/images/devices-light.png" alt="The Devices page: totals for devices, on now, not set up and needing attention, then a card per device grouped by room.">
</picture>

The **Devices** page lists every Control4 wall device in the house, room by room. Each card shows the device's
LEDs and what it controls, live, so you can see what's on, what isn't set up yet, and what needs attention. Use
the filters along the top to show just those.

A device that has dropped off the network says **Offline** on its card, and a remote whose battery is under 20 % says
**Battery low**. Both count under **Need attention**, and a device moves there as it happens. A device's page also
shows when Zigbee2MQTT last heard from it and its link quality, and a remote's page its battery. Studio reads all of
this from what Zigbee2MQTT gives Home Assistant, so it shows only what is turned on there:

- **Offline** needs `availability` on in Zigbee2MQTT. Zigbee2MQTT then gives a mains device up after 10 minutes
  without an answer, and a remote after 25 hours, unless you set other times.
- **Last seen** needs `advanced.last_seen` set in Zigbee2MQTT (`ISO_8601`), and the device's **Last seen** entity
  enabled in Home Assistant.
- **Link quality** needs the device's **Linkquality** entity enabled in Home Assistant.

### Set up a button by clicking it

Open a device and click a button on the drawing. Then choose:

- **What a tap does:** toggle lights, always turn them on or off, brighten, dim, turn the whole room off, or set a
  scene.
- **What a double, triple or quadruple tap does**: lights at a level, a fan at a speed, a script, a scene, an event,
  the room's Night Mode, or anything else as YAML. And whether holding the button dims: in steps, or smoothly on
  Zigbee2MQTT lights.
- **What its LED shows**, by day and at night.

The automation's settings are further down the page. Press **Save** when you're done.

A few things that help:

- **Can't tell which button is which?** Turn on **Find** and press the button on the wall. It flashes on the
  drawing.
- **Make the drawing match your wall.** Pick the finish and type each button's engraving. This only changes the
  drawing in Studio, never the device or its automation.
- **Pressed a button and nothing happened?** **Recent**, under the drawing, says what each button last did and
  what it acted on, and for a press that did nothing or stopped, why. Each one opens its trace in Home Assistant.
  It shows what Home Assistant still has: an automation's last 5 runs, a press or two.
- **Many devices set up alike?** **Copy to…** on a button's panel copies that button onto other buttons, of the
  same device or of others. **Copy its set-up to…** at the top of the page copies the whole device onto others of the
  same model. Each device keeps its own lights unless you ask otherwise, and you see what comes over, and what
  doesn't, before anything is saved.
- **Changed your mind?** Each save keeps the version it replaced (the last 10), under **Earlier versions**.
- **Edited in two places?** If someone changed the automation in Home Assistant after you opened it, Studio stops
  and asks you to reload instead of overwriting their change.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/recent-dark.png">
  <img src="docs/images/recent-light.png" width="330" alt="Recent, under a keypad's drawing: the LEDs repainting, a tap that toggled a light, a double tap that turned two lights on, and a tap that stopped on an error, each with its time and a link to its trace.">
</picture>

### Everything else about the device, in the same place

- **Its LED alerts:** while something is in a state (the garage open after dark, the washer finished), an effect in a
  colour on the LEDs you pick, until it clears. Add, edit and remove them on the device's page.
- **Its own settings:** "Paddle controls local load", each half's button behaviour, the on, minimum and maximum
  levels, ramp times, LED modes. Each is set the moment you change it, as in Home Assistant's device page.
- **Night:** the night look can follow your house's Night Mode instead of a clock, and a dimmer can come on dim at
  night by itself. A dimmer whose load only powers smart bulbs can keep that load on.
- **What else uses it:** another automation that uses the device, such as a hold-to-dim you wrote yourself or one
  that sets its LEDs, is listed under the drawing, and the button's setting says so: "Holding it runs “…”". Where
  Studio can do the same itself, **Move into Studio** brings it in and turns the old automation off when you save, if
  you tick it (it's never deleted).

### Preview it by day and by night

<table>
  <tr>
    <th>Day</th>
    <th>Night</th>
  </tr>
  <tr>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/drawing-day-dark.png">
        <img src="docs/images/drawing-day-light.png" width="300" alt="The keypad by day: engraved buttons with purple and teal LEDs, and what each button controls listed below.">
      </picture>
    </td>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/drawing-night-dark.png">
        <img src="docs/images/drawing-night-light.png" width="300" alt="The same keypad at night: the plate dark, only a dim red LED lit.">
      </picture>
    </td>
  </tr>
</table>

The LEDs follow your lights as they change, as the device shows them: the lights' own brightness if you chose that,
the fault colour when a light can't be reached or a Scene is set up wrong, and an LED alert that is showing, with
its effect. Switch to **Night** to see how the device looks after dark, with its night colours. Under the drawing,
each button says what it controls and whether that's on right now.

### Set up a remote

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/remote-page-dark.png">
  <img src="docs/images/remote-page-light.png" alt="An SR260 remote's page: the remote drawn with its screen showing the room and the app playing, beside the settings for its screen.">
</picture>

The SR250 and SR260 remotes have pages of their own. Click a key on the drawing and choose what it does:

- **Send it to your TV or streamer.** Pick a preset (Apple TV, Android / Google TV or Roku) and every key sends the
  right command without typing any. You can still change any key's command.
- **Run an action** instead, once per press.
- **Show a menu** on the remote's screen. A menu lists items of your own (each running an action), a player's apps or
  inputs, lights, fans and thermostats (pick a dimmable light to set its level), or the rooms the remote can switch to.

Click the screen to choose what it shows: the room on line 1, the app playing on line 2, and on an SR260 the text
colour, which follows the player, dims at night and turns red for an alert. Only the arrows, volume, channel, page,
rewind and fast forward repeat while you hold them.

**Already set up with the older remote blueprints?** Open the remote and click **Move to c4_remote**. Studio brings
every key, menu and screen setting over as it is, lists anything that can't move, and lets you check it before you
save. Saving turns the old automations off; it never deletes them.

### Keep control4-z2m up to date

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/zigbee2mqtt-dark.png">
  <img src="docs/images/zigbee2mqtt-light.png" alt="The Zigbee2MQTT page: three instances, the control4-z2m release each runs, and Update and Install buttons.">
</picture>

The **Zigbee2MQTT** tab lists each of your Zigbee2MQTT instances, the control4-z2m release it runs, and whether a
newer one is out. Click **Update** and Studio installs it without restarting Zigbee2MQTT. It then checks that the
instance really runs the new release, and if it doesn't, Studio puts the old one back and stops.

### And a few more things

- **Configurable keypads (C4-KC120277):** the keypad can't report which keycaps are fitted, so Studio lets you pick
  the layout, sends it to Zigbee2MQTT, and draws the real keycaps.
- **Blueprint check:** Studio edits automations made from its `c4_device`, `c4_remote` and `c4_kp_led_notify`
  blueprints. If the copy in Home Assistant differs from the one Studio ships, or isn't there yet, a banner (or
  **Getting started**, on the device list) says so and offers to install Studio's copy. It keeps the copy each install
  replaced (the last 10), and **Put back** brings one back.
- **Getting started:** in a house where something is still missing, the device list opens with the steps in order,
  each with what is wrong and the button that fixes it (see **Install** below).
- **Export and import:** the finishes, engravings and earlier versions Studio keeps can be saved to a file and read
  back in another add-on or another Home Assistant.
- **When something fails:** the page says what a save, an install or an update was told, and the add-on's log has a
  line for every request that failed.

[control4_studio/DOCS.md](control4_studio/DOCS.md) is the full guide to the add-on.

## Supported devices

| Model | Device |
| --- | --- |
| C4-DIM1-Z | In-wall dimmer |
| C4-APD120 | Adaptive phase dimmer |
| C4-FPD120 | Forward phase dimmer (control4-z2m's support not yet tried on a real one) |
| C4-SW120277 | Switch |
| C4-FS1-Z | Fireplace switch |
| C4-KP2-Z | 2-button keypad (control4-z2m's support not yet tried on a real one) |
| C4-KP3-Z | 3-button keypad |
| C4-KP6-Z | 6-button keypad |
| C4-KC120277 | Configurable keypad |
| C4-KD120 | Keypad dimmer, and the C4-KD277 and C4-KD240, which show as one (its buttons, LEDs and load tried on a real one with control4-z2m, not yet with Studio) |
| C4-4SF120 | Fan controller |
| LOZ-5S1-W | Switched outlet |
| LOZ-5D1-W | Dimmable outlet (control4-z2m's support not yet tried on a real one) |
| C4-V-ROSW120 | Switched receptacle (control4-z2m's support not yet tried on a real one) |
| C4-SR260 | SR260 remote |
| C4-SR250B | SR250 remote (not yet tried on a real one) |

Any other Control4 device in Home Assistant is listed under **Can't be set up here yet**, with why. A device that has
just joined is there too until its check-in names its model. So is a Control4 device Home Assistant has through
another integration (ZHA, the Control4 integration), unless it is the same device as one in Zigbee2MQTT.

control4-z2m still marks its support for the models above that say "not yet tried on a real one" as untested. If one
of them doesn't behave (a button does nothing, or the load doesn't follow), open an issue on
[control4-z2m](https://github.com/home-controls/control4-z2m/issues).

## What you need

- **Home Assistant** with its App store, on an amd64 or aarch64 machine.
- **Your Control4 devices paired to Zigbee2MQTT**, with Zigbee2MQTT's Home Assistant integration turned on, and
  **Home Assistant's MQTT integration** on the broker Zigbee2MQTT uses. Studio finds Zigbee2MQTT through it.
- **[control4-z2m](https://github.com/home-controls/control4-z2m) on every Zigbee2MQTT instance.** It's what lets
  Zigbee2MQTT talk to Control4 devices, and it gives each device the **Control4 events** entity that Studio's
  automations listen to. Remote menus need control4-z2m 0.5.0 or later.
- **For Studio to install or update control4-z2m:** `advanced.enable_external_js` turned on in each Zigbee2MQTT
  instance's settings.
- **To see a device that is offline:** `availability` turned on in Zigbee2MQTT, and for when it was last seen,
  `advanced.last_seen` (see **See the whole house at a glance** above). Studio works without them.

## Install

1. In Home Assistant, go to **Settings → Apps → App store**, open the **⋮** menu, choose **Repositories**, and add:

   ```
   https://github.com/home-controls/control4-studio#stable
   ```

2. Find **Control4 Studio** in the store, install it, start it, and turn on **Show in sidebar**. Turn on **Watchdog**
   too: Home Assistant then restarts the add-on if it ever stops answering.

3. Open **Control4 Studio** from the sidebar. While something is still missing, a **Getting started** panel at the top
   of the device list shows each step in order: Home Assistant's MQTT integration, Zigbee2MQTT, control4-z2m on it,
   Studio's blueprints, your devices, and a first device set up. A step that is done is ticked. The next one says what
   is wrong and has the button that fixes it (install a blueprint, install or update control4-z2m), or a link to
   [the guide](control4_studio/DOCS.md#getting-started) where Studio can't do it for you. The panel goes once
   everything is in place.

Home Assistant downloads the add-on ready to run, so nothing is built on your machine, and offers each new version as
an update.

<details>
<summary>Want to try release candidates first?</summary>

Add `https://github.com/home-controls/control4-studio#prerelease` instead. You get every release candidate (such as
`0.5.0-rc3`) as well as each release, and the add-on shows as **Control4 Studio (pre-releases)**.

To switch between the two, remove one repository and add the other, then install the add-on from it. Home Assistant
treats them as two different add-ons, so the new one starts without the old one's finishes, engravings and earlier
versions. To take them along, **export** them from the old add-on before you remove it and **import** the file into
the new one: **Export and import** is at the foot of the device list
([how it works](control4_studio/DOCS.md#export-and-import)).

Don't add the bare repository URL: `main` is work in progress. To run a build of your own, copy the
`control4_studio/` folder to `/addons/` on the Home Assistant host, put a `#` in front of the `image:` line in the
copy's `config.yaml` (with it, Home Assistant downloads the released image instead of building your files), and
install it from Local apps.

</details>

## Good to know

- The LEDs are drawn from your current states, by the same rules the device's automation uses. What shows only for a
  moment isn't drawn: the pressed colour, and an alert that plays a few cycles. Night dim changes what a tap does, not
  an LED.
- A configurable keypad whose keycaps haven't been set in Zigbee2MQTT shows only the buttons its automation uses.
- **Recent** shows what Home Assistant still has a trace of: an automation's last 5 runs, a press or two. Studio keeps
  none itself.
- A copy onto other devices is saved at once, device by device. Each keeps the version it replaced under its
  **Earlier versions**; there is no single undo for the whole copy.
- An export holds what Studio keeps (finishes, engravings, earlier versions), not the automations: Home Assistant's
  own backup covers those.
- No device is shown as **Offline** unless `availability` is on in Zigbee2MQTT. If every device is Offline at once,
  look at Zigbee2MQTT itself.
- The device drawings are drawn from photos of each model, not copied from them. The remotes' keys are laid out from
  their key codes and product photos.
- No SR250 has been tried yet: its keys and screen follow recordings of what an SR250 sends.

## Blueprints and packages (with or without Studio)

This repository is also home to the Control4 **blueprints** and **packages** for Home Assistant: the `c4_device`,
`c4_remote` and `c4_kp_led_notify` (LED alerts) blueprints that Studio edits, the older blueprints for the SR250 and
SR260 remotes, and ready-made packages. You can use them without Studio. [docs/blueprints.md](docs/blueprints.md)
explains each one and how to install it.

## How it fits with control4-z2m

The Control4 setup is two projects:

| | [control4-z2m](https://github.com/home-controls/control4-z2m) | control4-studio (this one) |
| --- | --- | --- |
| **Its job** | Lets Zigbee2MQTT talk to Control4 devices | Decides what the devices do in Home Assistant |
| **What's in it** | The Zigbee2MQTT extension and converter | The blueprints, the packages and the Studio add-on |
| **Installed into** | Zigbee2MQTT | Home Assistant |

The blueprints depend on what control4-z2m promises: the model names, the events each device sends, and the
commands it accepts. Those promises are written down in one file, **the contract**. control4-z2m generates it, this
repository keeps a pinned copy (`contract/control4-z2m.json`), and the tests check every blueprint and package
against it. [docs/blueprints.md](docs/blueprints.md#what-they-can-rely-on-from-control4-z2m-the-contract) has the
details.

## Development

You need Node 22 or later. One by-hand tool, `tools/c4-scenarios.mjs`, needs Node 22.18 or later.

```sh
npm ci --ignore-scripts
npm run check         # lint, typecheck, tests, build
npm run smoke         # build, then use the page in a headless browser, against the demo house (needs Chrome or Edge)
npm run demo          # build, then serve a made-up demo house on http://127.0.0.1:8099
npm run dev           # the page with hot reload (http://localhost:5173), against npm run demo
npm run screenshots   # retake the screenshots in this README from the demo house (needs Chrome or Edge)
```

When control4-z2m adds something new, pick it up with `npm run sync-contract -- <tag>`.

Where things are:

| Folder | What's in it |
| --- | --- |
| `src/model/` | The models of a `c4_device` and a `c4_remote` automation, the device and remote profiles, the LED, LED alert and screen previews, moving a remote from the older blueprints, a run of `c4_device` read from its variables or a Home Assistant trace and put in words, a device's health, copying a set-up, the export file, and Getting started's steps. No I/O. |
| `src/server/` | The add-on's server: reading Home Assistant (`ha.ts`, `live.ts`), the device and remote inventory, the demo house, the API (`main.ts`), the routes that change something and their one guard (`routes.ts`), how a request is answered and a failed one logged (`answers.ts`), and what Studio keeps in `/data`: finishes and engravings, earlier versions, blueprint copies, and their export and import. |
| `web/` | The page (Preact). `web/src/kit/` is the Home Controls UI kit, copied in by its `tools/sync.mjs`: don't edit it here. |
| `control4_studio/` | The add-on. Its `app/` is the build, committed so its image is built without Node's build tools. CI fails if it's stale. |
| `blueprints/`, `packages/` | The Home Assistant blueprints and packages. Files that are generated say so at the top. |
| `contract/` | The pinned copy of control4-z2m's contract, and where it came from. Change it only with `npm run sync-contract`. |
| `test/` | The tests, including the blueprints rendered as Home Assistant would (`test/c4-device.ts`, `test/c4-remote.ts`). They run in Node; the page itself is run by the smoke test (`tools/smoke.mjs`). |
| `tools/` | The build, the contract sync, the blueprint generators, the smoke test and the screenshots (which share `browser.mjs`), the release workflow's checks, and the live Home Assistant tools. |
| `docs/` | The guides, the plans, and the README's screenshots (`docs/images/`). |

**Nothing personal goes in this repository**: no names of people, rooms or houses, no hostnames, IP addresses or
email addresses. The screenshots show only the demo house, whose names are made up. `node tools/privacy-check.mjs`
checks the tracked files against a private list of patterns (`~/.config/control4-z2m/private-patterns.txt` locally,
the `PRIVATE_PATTERNS` secret in CI).

## Contributing and releases

- [CONTRIBUTING.md](CONTRIBUTING.md): pull requests and the checks CI runs.
- [docs/CODE_STYLE.md](docs/CODE_STYLE.md): how code is written and checked.
- [docs/RELEASING.md](docs/RELEASING.md): releases (a tag on `main`, release candidates first).
- [SECURITY.md](SECURITY.md): reporting a security problem.

## Licence

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
