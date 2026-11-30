# Plan: a release to rely on, and seven things the page can't do yet

**2026-11-29.** What a review of the repository at 0.7.1 recommended, as one release: 0.8.0. The four decisions under
"Settled" were made with the user on 2026-11-29. Tracking issue: #92.

## What the review found

The code is in good order. The rules live in one place (the c4_device, c4_remote and c4_kp_led_notify blueprints,
rendered in the tests as Home Assistant would), the model is pure and tested, 1,140 tests pass, and CI pins what it
runs. The gaps are around the code, and in what the page can't do yet.

### Releases

- **Release candidates go out and are released minutes apart.** `v0.7.0-rc1` and `v0.7.0` were published about two
  minutes apart. 0.7.1 then fixed real 0.7.0 bugs: **Move into Studio** offered to turn off automations it didn't
  replace. A candidate that had run for an evening would have met them.
- **The approval the docs describe isn't there.** docs/RELEASING.md says the Release workflow "waits for approval in
  the `release` environment". The environment has no protection rules, so a pushed tag publishes at once.
- **Home Assistant builds the add-on on each machine.** `control4_studio/config.yaml` names no `image:`, so every
  install and update runs a Docker build there. The release workflow can already build, sign and push both
  architectures; it only waits for the `image:` line.
- **No watchdog.** A server that hangs stays hung until someone restarts the add-on.

### Tests and errors

- **Nothing runs the page.** All 36 test files run in Node. `web/` is about 5,000 lines, and a component that throws
  when it draws passes `npm run check`.
- **Errors aren't logged.** `src/server/main.ts` answers 502 for whatever a route throws and writes nothing to the
  add-on's log. A body that is too large, or isn't JSON, is a 502 too.
- **No error boundary.** A component that throws leaves a blank panel.
- **Two routes guard themselves.** Installing a blueprint and updating control4-z2m check the `X-C4S` header in
  `main.ts`; the others go through `src/server/routes.ts`.
- **Blueprint backups pile up** in `/data/blueprint-backups` (automation backups keep 10), and are put back by hand.
  A save Home Assistant refuses still uses one of an automation's 10 backups.

### Not seen on a device

- A hand-pressed Smooth hold, a fan-speed hold, and the evening switch into Night Mode (all 0.7.0).
- The KP6-Z's button order and which half of the KC120277's split pair is up (docs/plan.md, DOCS.md).
- `tools/c4-scenarios.mjs` against real lights (docs/plans/c4-device-rules.md, step 9).
- Any SR250.

### What the page can't do yet

- **Say what a button did.** When a press does nothing, or the wrong thing, the answer is in Home Assistant's trace
  viewer. `readTrace` (`tools/c4-device-run.mjs`) already reads a trace as a run: which button, tap or hold, what it
  acted on, why it stopped.
- **Draw everything the wall shows.** The LED preview leaves out an LED alert that is showing, the fault colour, LED
  follow and Night Dim.
- **Copy a set-up.** Only the night entity and a button's LED colours can be put on more than one thing at once.
- **Carry its own data.** Finishes, engravings and earlier versions live in the add-on's `/data`. The README says
  switching between the stable and pre-release add-ons starts without them.
- **Say a device is in trouble.** "Needs attention" means no events entity, or two automations on one device. A device
  that is offline looks fine.
- **Try a button.** The only test is a walk to the wall (docs/plan.md's open question).
- **Lead a new user in.** The checks exist (the blueprint banner, the Zigbee2MQTT tab, a device's problems), each in a
  different corner.

Also found, smaller: DOCS.md has a heading "Phase 4", and docs/plan.md's status stops at 2026-11-28 with its open
questions unanswered. Both go into #91.

## Settled

1. **One release.** All of this is 0.8.0, not a reliability release then a features one.
2. **The release gate is added.** The `release` environment gets the maintainer as its required reviewer, so
   docs/RELEASING.md becomes true. The docs are not rewritten to match the setting.
3. **Ready-made images.** `image:` goes into `config.yaml`; the packages are made public once.
4. **Test a button is in**, behind a confirm that names the lights it will change.

## Proposed, open for review

5. **A release tag needs a release candidate on its commit**, checked by the Release workflow, and a candidate runs
   on a Home Assistant for an evening (a day into night) before its release. The evening is a rule in
   docs/RELEASING.md, not something the workflow times.
6. **One feature branch.** The work lands on `feature-after-review`, one pull request per issue. One pull request from
   it into `main` is the release, as `feature-one-stop` was.
7. **Test runs the real automation.** Studio never works out what a tap does (docs/plan.md, Settled 1). How the press
   reaches c4_device is settled in #89 before it is built: Home Assistant can't fire an event entity itself, so either
   Studio publishes the press on the device's Zigbee2MQTT topic as the device would, or control4-z2m gets a command
   that sends one (a control4-z2m issue and a contract entry).
8. **The LED preview stays a preview**, in `src/model/led-preview.ts`. Each rule it copies from c4_device gets a test
   that renders the blueprint for the same case (`test/c4-device.ts`), so the copy can't drift.
9. **Traces are read, not kept.** Studio shows what Home Assistant has (its last five runs by default) and says so.
10. **Export and import carry what Studio keeps**, not the automations: those are Home Assistant's, and its backup
    covers them. Devices are named by Zigbee address as well as by Home Assistant's id.
11. **The smoke test adds no dependency.** It drives a headless Chrome through the DevTools protocol against the demo
    house, as `tools/screenshots.mjs` does, on GitHub's hosted runners.

## Work

A release that can be relied on:

- [ ] #78 Release: a release candidate runs first, and a release waits for approval
- [ ] #79 Add-on: ready-made images, and a watchdog
- [ ] #80 CI: the page opens and saves in a browser
- [ ] #81 Errors that say what happened: the add-on's log, the answers, the page
- [ ] #82 Backups: blueprint copies kept to 10 and put back from the page
- [ ] #83 By hand: what 0.6.0 and 0.7.0 built but nobody has seen on a device

What the page can't do yet:

- [ ] #84 Studio: what a button last did, and why
- [ ] #85 Studio: draw LED alerts, the fault colour, LED follow and Night Dim
- [ ] #86 Studio: copy a button's or a device's set-up to another
- [ ] #87 Studio: export and import what Studio keeps (finishes, engravings, earlier versions)
- [ ] #88 Studio: a device that is offline, not heard from, or low on battery
- [ ] #89 Studio: Test a button from its page
- [ ] #90 Studio: Getting started, what is in place and what to do next

And:

- [ ] #91 Docs, screenshots and release 0.8.0

**Order:**

- #80 and #81 first, side by side. Every later piece adds a step to #80's smoke test. The pieces that add routes
  (#82, #84, #87, #89) build on #81's one table in `src/server/routes.ts`, so they go one after another.
- #84, #85, #86 and #89 all change `web/src/DevicePage.tsx`: in that order (#89 needs #84's Recent list).
- #88, then #90: both change `web/src/DeviceList.tsx`.
- #78, then #79: both change docs/RELEASING.md and no code, so they go beside anything.
- #83 is by hand, any time before #91. What it finds wrong becomes issues in this milestone.
- #91 last.

## What stays out

- **Translations.** The page is English only.
- **Home Assistant's own action editor** in place of the YAML box (docs/plan.md, Risks): it would mean a HACS panel,
  not an add-on.
- **Home Assistant Container.** No add-on there; the server still runs with a URL and a token, unsupported.
- **The SR260's `show_message` and `display_icon`**, and more than 6 menus (docs/plans/remotes.md's open questions).
- **Test for remotes.** #89 is wall devices only.

## Done when

- 0.8.0 is released with all of the above, from a release candidate that ran for an evening and a tag that waited for
  approval.
- A new Home Assistant installs it by pulling an image.
- Nothing in the README, DOCS.md or docs/plan.md says "not tried" or "by assumption" about something a device at hand
  could settle.
