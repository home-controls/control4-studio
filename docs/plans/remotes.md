# Plan: SR250 and SR260 remotes in Control4 Studio

**2026-11-29.** Design for setting up the C4-SR250 and C4-SR260 remotes in Studio the way the wall devices are set
up: click a key on a drawing of the remote, pick what it does, save. The four decisions under "Settled" were made
with the user on 2026-11-29. They replace the wall-device plan's "The SR250 / SR260 remote blueprints are out of
scope" ([plan.md](../plan.md), Settled 4). Tracking issue: #27.

## Status, 2026-11-29

Built, and going out in 0.6.0 (#35). Each piece of work went into `feature-remotes` in its own pull request:

| Work | Pull request |
|---|---|
| #28 c4_remote: keys, player presets and actions | #36 |
| #30 c4_remote: the screen | #37 |
| #31 Studio model: profiles, the c4_remote mapping, the screen preview | #38 |
| #32 Studio server: inventory, saving, blueprint check, Find, demo house | #39 |
| #33 Studio page: the drawings and the remote page | #40 |
| #29 c4_remote: menus | #41 |
| #34 Moving a remote from the older blueprints | #42 |

control4-z2m#80 (the tag) is in control4-z2m 0.5.0, and the contract is pinned to it. Proposals 5 to 7 below held as
written. As built, where it differs from the design below or settles it:

- **Menus:** 6 per remote and 8 items each. A sub-menu's tag names its entity (`levels:light.lamp`). An untouched
  list is closed after the menu timeout unless the remote's events entity changed since; the extension shows an open
  list again when the remote wakes, and closes it after a pick unless another list was shown since.
- **Repeating keys:** only the arrows, volume, channel, page, rewind and fast forward repeat while held.
- **Moving a remote:** the preset is the one that leaves the fewest commands to write, and a key that did nothing gets
  `none` where the preset would send something. A menu dispatcher another key's action still runs stays on. It was
  tested side by side, key by key, against the house's three automations (anonymized) and made-up SR250 setups.
- **Not done yet:** trying it all by hand on the house's SR260 (the release candidate's test), and checking the SR260's
  key layout against the real remote.

## Problem

- **Studio stops at the wall.** It lists and edits the c4_device models only. A remote is set up in Home Assistant's
  form, from the eight remote blueprints in `blueprints/` ([blueprints.md](../blueprints.md#sr250-and-sr260-remotes)).
- **One remote takes several automations.** The house's SR260 has three: its keys (`c4_sr260_media_player`), a
  lights menu (`c4_sr260_menu_dispatcher`) and its screen (`c4_sr260_screen`). The keys automation opens the menu
  with an `automation.trigger` on the menu automation, so the setup only works if the user wires that up.
- **Two automations can claim the same key, and nothing says so.** On an SR250, `c4_sr250_media_player` has actions
  for Watch, Listen, List and the colour keys, and `c4_sr250_menu` and `c4_sr250_color_menus` put menus behind the
  same keys. Set up all three and a press runs both.
- **The forms are long and abstract.** The SR260 media player form has 42 inputs (`page_up_command`, `on_iii`), and
  every command string is typed by hand in the spelling of the player's integration: Select is `select` on an Apple
  TV, `DPAD_CENTER` on Android TV and `Select` on a Roku.
- **The blueprints don't agree with each other.** They are ports of control4-zha-quirks' ZHA blueprints, with three
  run modes between them (parallel, restart, queued), and the remote input isn't always called the same thing
  (`remote`, `sr260_device`).

## Settled

1. **A new blueprint, `c4_remote`: one automation per remote**, for the SR250 and the SR260. It is generated like
   c4_device (`tools/gen-c4-remote.mjs` writes `blueprints/c4_remote.yaml`) and tested by rendering it as Home
   Assistant would (`test/c4-remote.ts`). Studio edits its inputs as it edits c4_device's: the blueprint is the only
   place the rules live, an automation Studio saves still opens in Home Assistant's own editor, and the form can set
   up a remote without Studio.
2. **One release**, 0.6.0, with everything in this plan in it.
3. **The SR250 and the SR260 together.** There is no SR250 in the house to test on. Its drawing is drawn from product
   photos, its tests replay the contract's recorded SR250 runs, and the docs say it hasn't been tried on a real
   remote until someone does.
4. **This plan, plus GitHub issues:** a tracking issue (#27) with one sub-issue per piece of work, the `remotes`
   label and the `0.6.0` milestone.

Proposed with this plan. They aren't settled yet, so change them in review if they're wrong:

5. **The eight remote blueprints stay as they are, and keep working.** New setups use c4_remote. Studio offers to move
   a remote's existing automations to c4_remote. It turns the old automations off and never deletes them.
6. **The work lands on a `feature-remotes` branch**, one pull request per issue into it. CI runs on every pull
   request, whatever its base. One pull request then takes `feature-remotes` into `main`, and that is the release
   pull request. Until then `main` can still ship 0.5.x fixes. Merge `main` into `feature-remotes` as it moves.
7. **One small change to control4-z2m comes first:** `show_list` takes a `tag` of the caller's choosing, and
   `menu_select` and `menu_cancel` send it back. c4_remote tags every list it shows, so a pick says which list it came
   from, sub-menus included (below). The extension already keeps the open list (`Remote.menu` in
   `src/devices/remote.ts` there); it keeps the tag with it, through paging and a wake. Then sync the contract here
   (`npm run sync-contract`).

## The two remotes

From the contract (`contract/control4-z2m.json`, control4-z2m v0.4.2):

| | SR250 (`C4-SR250B`, also `C4-SR250`) | SR260 (`C4-SR260`) |
| --- | --- | --- |
| Keys | 47 | 50 |
| Keys only it has | `rewind`, `fast_forward`, `mute` | `reverse`, `forward`, `volume_mute`, `i`, `ii`, `iii` |
| Screen | Room name, line 2, lists | The same, plus text colour (`text_color`) and `show_message` |
| Events | Press, long press (repeats while held), release; `motion_wake`; `menu_select`, `menu_cancel` | The same |

Both take `room_name`, `active_source`, `set_room_info`, `show_list`, `close_list`, `display_message`,
`display_icon` and the `gi_*` keys on `/set`. c4_remote names a key by what it does, so the keys with different names
on each remote share one input: `rewind` is the SR260's `reverse`, `fast_forward` its `forward`, and `mute` its
`volume_mute`. `i`, `ii` and `iii` are on the SR260 only. That makes 50 keys.

## How c4_remote works

### One automation, and no waiting for the user

An automation has one run mode. The remote blueprints use three: parallel, so a held key's repeats each run; restart,
for a menu that waits for a pick; and restart again, for the screen. c4_remote runs in parallel mode
(`max_exceeded: silent`, `max` sized for held keys and screen updates; c4_device uses 30), and no run waits for the
user:

- **A key press** sends its command or runs its action, then ends. Each repeat of a held key is a run of its own, as
  it is today.
- **A key that shows a menu** sends `show_list` with that menu's title, items and tag (`menu_2`, say), then ends.
- **A pick** (`menu_select`) is a run of its own. It carries the tag of the list it came from and the picked
  `selected_index` (items are matched by position, so a name the screen cuts short still works). c4_remote runs that
  menu's item. A pick that opens a sub-menu (a light's levels, a fan's speeds, a thermostat's modes, as the colour
  keys do today) shows it with a tag naming the entity (`levels:light.reading_lamp`), so the next pick needs no memory
  of the first. A pick from a list the remote is no longer showing comes with no tag, and runs nothing.
- **Why not the title?** The extension already puts the open list's title in a pick, and that would do for flat menus
  with different titles. A sub-menu's title is an entity's name, which can be the same as another menu's title or
  change under it, so the tag is the safer key.
- **A menu nobody picks from.** First find out whether the remote or the extension closes a list on its own after a
  while. If neither does, the run that showed the menu waits out the menu's timeout, then sends `close_list`, but only
  if the remote's events entity has had no event since (the entity's state is the time of its last event).
- **The screen** runs when the player, the Dark entity or an alert changes. It works out what the remote should show
  and sends only what differs from the remote's own `text.*` entities, as `c4_sr260_screen` does. Each run reads the
  states as they are when it runs, so runs that overlap still end on the latest.

### Inputs

Grouped into sections like c4_device's. The remote, player and key inputs are built (#28, `tools/gen-c4-remote.mjs`);
the menu and screen inputs below are still a sketch.

- **Remote:** the device, limited to the two model ids Home Assistant shows (`C4-SR250B`, `C4-SR260`).
- **Player:** a **preset** (Apple TV, Android / Google TV, Roku, Custom), the `remote.*` entity that key commands go
  to, and the `media_player` that the volume keys and Mute go to. The preset gives every key its command, from the
  table in [guides/sr260-media-player.md](../guides/sr260-media-player.md#command-strings), so most remotes need no
  command typed at all. **Transport keys** can go to a `media_player` instead (play, pause, stop and the skips), as
  `c4_sr250_media_player` does.
- **Keys**, one section per group (arrows and Select, transport, volume, channel and page, colour keys, digits, the
  rest). Each key has a **command** (left blank, it sends the preset's; `none` sends nothing) and an **action** (when
  set, it runs instead of the command, once per press). Only the arrows, Volume, Channel, Page, Rewind and Fast
  forward repeat while held; every other key acts once per press, so a held 5 doesn't type 5555 (settled on #28; the
  SR260 media player blueprint also repeats digits, colour keys, transport and menu keys).
- **Activity keys** (Room off, Watch, Listen, List, I, II, III): an action, or a menu.
- **Menus**, up to 6. Each has the key that shows it, a title, and what's in it:
  - **Custom:** up to 8 items, each a label and an action (what `c4_sr260_menu_dispatcher` does). They are 8 label
    inputs and 8 action inputs per menu, not one `object` input (settled on #28): Home Assistant can't run an action
    list held in a variable, and pairs keep its own action editor in the form.
  - **Sources:** a media player's sources, opening on the current one (Watch and Listen in `c4_sr250_menu`).
  - **Entities:** entities with their state on each line. A switch toggles, a scene or script runs, a dimmable light
    opens its levels, a fan its speeds, a thermostat its modes (the red, green and yellow keys in
    `c4_sr250_color_menus`).
  - **Rooms:** switches the remote to another room, kept in an `input_text` helper; the Entities menus then list that
    room's devices (the blue key there).
- **Screen:** the room name (from the Home Assistant area, or typed: `c4_sr250_room_display`); line 2, the player's
  app (`c4_sr250_now_playing`); on an SR260, the text colour for each player state, night dimming and alerts
  (`c4_sr260_screen`).

What c4_remote does with each input is tested in `test/c4-remote.test.ts`, next to the rule that reads it.

### What it takes from the remote blueprints

Their behaviour, ported rather than copied wholesale: the command tables, `c4_sr260_screen`'s colour steps and night
dimming, the menus of `c4_sr250_menu` and `c4_sr250_color_menus`, and the two fixes the port makes (Mute goes only to
a player that can mute; pressing a menu's key while the menu is up shows it again at once). What it can send and hear
comes from the contract, as for every blueprint here.

## Studio

### Model (`src/model/`, no I/O)

- **`profiles.ts`:** a `remote` kind, and SR250 and SR260 profiles: each key's name, its group and its place on the
  drawing.
- **`remote-config.ts`:** c4_remote's inputs to the editor's model and back, by c4_device's rules: an automation
  comes back exactly as it went in, an input the user never touched isn't written, and a test fails when the blueprint
  gains an input the mapping neither edits nor passes through.
- **`screen-preview.ts`:** what the remote's screen shows right now (room, line 2, the SR260's text colour by day and
  by night), worked out from live states, as `led-preview.ts` does for LEDs.
- **`remote-migration.ts`:** the remote blueprints' inputs to c4_remote's.

### Server (`src/server/`)

- **Inventory:** remotes, room by room, each with its c4_remote automation, its events entity and its problems: set
  up with the older remote blueprints; more than one automation uses this remote; no events entity.
- **Saving:** the stale check, backups, the write and the read-back, made to work for both blueprints. A new
  automation's id is `c4_remote_<slug>`.
- **Blueprint check:** c4_remote is checked and installed like c4_device.
- **Find a key:** a remote's key press becomes a `press` event.
- **Demo house:** an SR250 and an SR260 with made-up setups.

### Page (`web/`)

- **Drawings** of the SR250 and the SR260, drawn from photos rather than copied, with the screen showing the live
  preview.
- **Devices page:** a card for each remote.
- **Remote page:** click a key to choose what it does (send to the player, run an action, show a menu, or nothing),
  with the preset's command shown. Click the screen for the Screen panel. The Menus and Player settings are below.
  Find works as it does on a keypad. Day and Night repaint the SR260's text colour.

### Moving a remote from the older blueprints

- Studio reads every automation from the remote blueprints that names the remote, and maps them:
  - The media player's commands and actions go to the keys.
  - A key action that runs `automation.trigger` on a menu dispatcher becomes that key showing the menu.
  - `c4_sr250_menu` and `c4_sr250_color_menus` become menus on their keys.
  - Room display, now playing and screen go to the Screen inputs.
- Before saving, it lists what can't move (a menu dispatcher's own show trigger, an action of a shape it doesn't know),
  and the user decides. It saves the new automation, then turns the old ones off. Nothing is deleted.
- Tested with the house's three remote automations, anonymized, and with made-up SR250 setups.

## Work

One issue each, in the `0.6.0` milestone, and one pull request each into `feature-remotes` (0 is control4-z2m's):

0. **home-controls/control4-z2m#80: `show_list` takes a tag, and picks send it back.** Released in control4-z2m,
   then the contract synced here.
1. **#28 c4_remote: keys, player presets and actions.** The input catalogue (settled first), the generator, the
   harness, every key on both remotes.
2. **#29 c4_remote: menus.** Menus on keys, sub-menus, routing picks by tag, closing an untouched menu.
3. **#30 c4_remote: the screen.** Room name, line 2, the SR260's colours, night dimming, alerts.
4. **#31 Studio model.** Remote profiles, the c4_remote mapping, the screen preview.
5. **#32 Studio server.** Inventory, saving, blueprint check, Find, demo house.
6. **#33 Studio page.** Drawings, Devices page cards, the remote page.
7. **#34 Moving remotes from the older blueprints.**
8. **#35 Docs, screenshots and release 0.6.0.**

Order: 0 and 1 first, side by side. 2 after 0 and 1, and 3 after 1, in either order. 4 once 1's inputs are settled. 5
after 4, and 6 after 5. 7 after 4 and 5. 8 last, and it needs a control4-z2m release with 0 in it (a release here
needs the contract pinned to a control4-z2m release tag).

## Testing

- **c4_remote**, rendered as Home Assistant would (`test/c4-remote.ts`, minijinja-js as for c4_device), replaying the
  contract's recorded runs (`remoteRuns`): a press, a hold and a release, a wake, the Watch menu, a pick from a list.
  Tests cover every key on both remotes, a pick running the right menu's item, a pick from a sub-menu, a pick with no
  tag running nothing, Mute sending nothing to a player that can't mute, and the screen sending only what changed.
- **`tools/ha-validate-blueprints.mjs`** checks c4_remote against a live Home Assistant.
- **Studio:** unit tests at the interface (the mapping's round trip, the move from the older blueprints, the screen
  preview), the demo house, and `/supermatt:qa` in the browser.
- **By hand, on the house's SR260:** every group of keys, a pick from a menu, the screen's colours by day and by night,
  and moving its three automations. No SR250 (Settled 3).

## Risks

- **A pick the extension can't place.** If it forgets which list is up (Zigbee2MQTT restarted while a list was on the
  screen), the pick comes with no tag and does nothing, so the user picks again.
- **Waiting on control4-z2m.** The tag (work item 0) has to be in a control4-z2m release before 0.6.0 can ship. While
  its pull request is open, `npm run sync-contract -- <branch>` lets the work here go ahead.
- **A long form.** About 150 inputs. Home Assistant's form folds the sections away, and Studio is the easy way in.
- **Screen runs that overlap.** Each run reads the latest states and checks the remote's own entities, so the last run
  wins. The "back to the app after a menu pick" delay must check that the pick is still the latest before it puts the
  app back.
- **The SR250 isn't tried on a real remote:** product photos and recorded runs only.
- **Old and new together.** An older automation and c4_remote on the same remote both run on a press. The inventory
  says so, and the move turns the old ones off.
- **A long-lived branch.** Merge `main` into it often. The committed build (`control4_studio/app/`) will conflict: run
  `npm run build` again instead of merging it by hand.

## Open questions

- Are 6 menus per remote and 8 items per menu right? (Custom items as label and action pairs make each menu about 21
  inputs.) Built that way; revisit if a remote needs more.
- Retire the eight older remote blueprints in a later release, or keep them for good?
- The SR260's `show_message` and `display_icon`: use them now (a message on the screen), or later?
- Finishes: both remotes come in black only, as far as is known, so no finish picker or engravings.
