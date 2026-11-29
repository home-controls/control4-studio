# Control4 Studio

Set up Control4 wall devices in Home Assistant by clicking on a picture of them.

Control4 Studio is a Home Assistant add-on. It draws each keypad, dimmer, switch, fan controller and outlet as it
looks on the wall. Click a button to choose what it does, which LEDs it lights, and how it behaves at night. Studio
saves an ordinary Home Assistant automation, so you can still open and edit it in Home Assistant's own editor, and
Studio opens automations made there too.

This repository is also home to the **Control4 blueprints and packages** for Home Assistant: the `c4_device`
blueprint that Studio edits, blueprints for the SR250 and SR260 remotes and keypad LEDs, and ready-made packages. You
can use them with or without Studio: [docs/blueprints.md](docs/blueprints.md) explains each one and how to install
it.

## How it fits with control4-z2m

The Control4 setup is two projects:

| | [control4-z2m](https://github.com/home-controls/control4-z2m) | control4-studio (this one) |
|---|---|---|
| **Job** | Lets Zigbee2MQTT talk to Control4 devices | Decides what the devices do in Home Assistant |
| **Holds** | The Zigbee2MQTT extension and converter | The blueprints, the packages and the Studio add-on |
| **Installed into** | Zigbee2MQTT | Home Assistant |

You need control4-z2m on every Zigbee2MQTT instance first: it gives each device a **Control4 events** entity in
Home Assistant, which the blueprints listen to.

The blueprints rely on things control4-z2m promises: model names, the events each device sends, the commands it
accepts. Those promises are written down in one file, **the contract**. control4-z2m generates it from its code, and
this repository keeps a pinned copy (`contract/control4-z2m.json`). The tests check every blueprint and package
against it. When control4-z2m adds something new, this repository picks it up with `npm run sync-contract -- <tag>`.
[docs/blueprints.md](docs/blueprints.md#what-they-can-rely-on-from-control4-z2m-the-contract) has the details.

## What it can do

Version 0.5.3. Studio:

- lists every Control4 device the `c4_device` blueprint works with, drawn in its finish with its buttons, engravings
  and LEDs, by day and by night, with the LEDs following the house live;
- says, live, what each button controls and whether that is on now, on the device page and in the device list;
- edits what each button does on a tap, multi-tap and hold, its Scenes and LEDs, and the device-wide settings;
- finds a button: press it on the wall and it flashes on the drawing;
- shows a configurable keypad (C4-KC120277) with its real keycaps, and sets them;
- notices when Home Assistant's `c4_device` blueprint isn't the one Studio ships, and can install Studio's copy;
- keeps control4-z2m up to date on every Zigbee2MQTT instance: it shows the release each one runs, says when a newer
  one is out, and puts a release (or a release candidate) on an instance without restarting Zigbee2MQTT, undoing it
  if the instance doesn't prove it runs.

[control4_studio/DOCS.md](control4_studio/DOCS.md) is the add-on's own guide. [docs/plan.md](docs/plan.md) is the
plan it was built from.

## Install

1. In Home Assistant, open **Settings → Apps → App store**, then **⋮ → Repositories**, and add one of these:

   | Channel | Add | You get |
   | --- | --- | --- |
   | Releases | `https://github.com/home-controls/control4-studio#stable` | each release, once it has been tried as a release candidate |
   | Pre-releases | `https://github.com/home-controls/control4-studio#prerelease` | each release candidate as well (`0.5.0-rc3`), then the release; shown as **Control4 Studio (pre-releases)** |

2. Install **Control4 Studio** from that repository, start it, and turn on **Show in sidebar**. Home Assistant offers
   each new version on its channel as an update.

To move between channels, remove one repository and add the other, then install the add-on from it. Home Assistant
counts the two as different add-ons, so the new one starts without the old one's finishes and engravings
(`/data/appearance.json`) or its backups. The branches are made by the release workflow; `main` itself is work in
progress, so don't add the bare URL. For a build of your own, copy the `control4_studio/` folder to `/addons/` on the
Home Assistant host and install it from Local apps.

## Development

You need Node 22 or later.

```sh
npm ci --ignore-scripts
npm run check        # lint, typecheck, tests, build
npm run demo         # build, then serve a demo house on http://127.0.0.1:8099
npm run dev          # the page with hot reload (http://localhost:5173), against npm run demo
```

Where things are:

| Folder | What's in it |
|---|---|
| `src/model/` | The model of a `c4_device` automation, the device profiles and the LED preview. No I/O. |
| `src/server/` | The add-on's server: reading Home Assistant (`ha.ts`), the device inventory, the demo house, the API. |
| `web/` | The page (Preact). `web/src/kit/` is the Home Controls UI kit, copied in by its `tools/sync.mjs`: don't edit it here. |
| `control4_studio/` | The add-on. Its `app/` is the build, committed so Home Assistant needs no Node tools. CI fails if it's stale. |
| `blueprints/`, `packages/` | The Home Assistant blueprints and packages. Files that are generated say so at the top. |
| `contract/` | The pinned copy of control4-z2m's contract, and where it came from. Change it only with `npm run sync-contract`. |
| `test/` | The tests, including the blueprints rendered as Home Assistant would (`test/c4-device.ts`). |
| `tools/` | The build, the contract sync, the blueprint generators, and the live Home Assistant tools. |

The device drawings are drawn from photos of each model, not copied from them.

**Nothing personal goes in this repository**: no names of people, rooms or houses, no hostnames, IP addresses or
email addresses. `node tools/privacy-check.mjs` checks the tracked files against a private list of patterns
(`~/.config/control4-z2m/private-patterns.txt` locally, the `PRIVATE_PATTERNS` secret in CI).

## Contributing and releases

- [CONTRIBUTING.md](CONTRIBUTING.md): pull requests and the checks CI runs.
- [docs/CODE_STYLE.md](docs/CODE_STYLE.md): how code is written and checked.
- [docs/RELEASING.md](docs/RELEASING.md): releases (a tag on `main`, release candidates first).
- [SECURITY.md](SECURITY.md): reporting a security problem.

## Licence

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
