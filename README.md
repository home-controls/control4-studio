# Control4 Studio

A Home Assistant add-on for setting up Control4 wall devices visually. It draws each keypad, dimmer, switch, fan
controller and outlet, lets you set up its buttons, LEDs and night behaviour by clicking on it, and saves a normal
Home Assistant automation from its c4_device blueprint. It works with the Control4 devices that
[control4-z2m](https://github.com/home-controls/control4-z2m) brings to Zigbee2MQTT.

The blueprint stays the engine: Studio only fills in its inputs. An automation Studio saves still opens in Home
Assistant's own editor, and one made there opens in Studio.

This repository is also the home of the Home Assistant side of control4-z2m: the c4_device blueprint, the SR250 /
SR260 remote and keypad-LED blueprints, and the packages. [docs/blueprints.md](docs/blueprints.md) says what each
does and how to install them without Studio.

## Status

0.3.0, phase 3 of [the plan](docs/plan.md) plus a speed and flow pass: it lists every Control4 device the blueprint works with, draws each one
with its buttons and LEDs (Day / Night), and edits it: what each button does, Scenes, multi-taps, LEDs and the
device-wide settings. Save writes the device's c4_device automation, or makes one. The drawings' LEDs follow the house
live.

## Install

Copy the `control4_studio/` folder to `/addons/` on the Home Assistant host, then in **Settings → Apps → App store**
check for updates, install **Control4 Studio** from Local apps, start it and turn on **Show in sidebar**.

## Development

Node 22 or later.

```sh
npm ci --ignore-scripts
npm run check        # lint, typecheck, tests, build
npm run demo         # build, then serve the demo house on http://127.0.0.1:8099
npm run dev          # the page with hot reload (http://localhost:5173), against npm run demo
```

- `src/model/`: the model of a c4_device automation, the device profiles and the LED preview (pure).
- `src/server/`: the add-on's server: Home Assistant reads (`ha.ts`), the inventory, the demo house, the API.
- `web/`: the page (Preact). `web/src/kit/` is the Home Controls UI kit, copied by its `tools/sync.mjs`; never edit
  it here.
- `control4_studio/`: the add-on. Its `app/` is the build (`npm run build`), committed so Home Assistant needs no
  Node build tools; CI fails when it is stale.

The device drawings are drawn from photos of each model, not copied from them.

- `blueprints/`, `packages/`: the Home Assistant blueprints and packages, tested in `test/` against Home Assistant's
  Jinja (`test/c4-device.ts`) and against control4-z2m's contract; generated ones say so at the top. See
  [docs/blueprints.md](docs/blueprints.md).
- `contract/control4-z2m.json`: what the blueprints may rely on from control4-z2m (models, event types, `/set` keys,
  real events), a copy at the version `contract/control4-z2m.source.json` names. Move to a newer one with
  `npm run sync-contract -- <tag>`; a test fails if the copy is edited by hand.

Nothing personal goes in this repo: no names of people, rooms or houses, hostnames, IP addresses or email addresses.
`node tools/privacy-check.mjs` checks the tracked files against the private pattern list
(`~/.config/control4-z2m/private-patterns.txt`, or the `PRIVATE_PATTERNS` secret in CI).

## Contributing and releases

[CONTRIBUTING.md](CONTRIBUTING.md) covers pull requests and the checks CI runs; [docs/RELEASING.md](docs/RELEASING.md)
covers releases (a tag on `main`, release candidates first). Security problems: [SECURITY.md](SECURITY.md).

## Licence

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
