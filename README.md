# Control4 Studio

A Home Assistant add-on for setting up Control4 wall devices visually. It draws each keypad, dimmer, switch, fan
controller and outlet, lets you set up its buttons, LEDs and night behaviour by clicking on it, and saves a normal
Home Assistant automation from the c4_device blueprint of [control4-z2m](https://github.com/home-controls/control4-z2m).

The blueprint stays the engine: Studio only fills in its inputs. An automation Studio saves still opens in Home
Assistant's own editor, and one made there opens in Studio.

## Status

Early work. Phase 1 of [the plan](docs/plan.md) is built: the model of a c4_device automation and its mapping to
and from the automation's inputs (`src/model/`). There is no add-on or UI yet.

## Development

Node 22 or later.

```sh
npm ci
npm run check        # lint, typecheck, tests
```

`blueprints/c4_device.yaml` is a copy of control4-z2m's blueprint, at the version
`blueprints/c4_device.source.json` names. Move to a newer one with `npm run sync-blueprint -- <tag>`; a test fails
if the copy is edited by hand.

Nothing personal goes in this repo: no names of people, rooms or houses, hostnames, IP addresses or email addresses.
`node tools/privacy-check.mjs` checks the tracked files against the private pattern list
(`~/.config/control4-z2m/private-patterns.txt`, or the `PRIVATE_PATTERNS` secret in CI).

## Licence

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
