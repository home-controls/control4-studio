# Setting up an SR260 for a media player

How to make a C4-SR260 drive a TV or streamer through Home Assistant, with a lights menu on its List key and a screen
that follows what is playing. It takes one automation, from the `c4_remote` blueprint: set it up in Control4 Studio,
or from the blueprint's form in Home Assistant. Either way it is the same automation, editable in both.

Pair the remote first (control4-z2m's [Pairing](https://github.com/home-controls/control4-z2m/wiki/Pairing) page).
Once commissioned it shows the clock and its room, and Zigbee2MQTT lists it as a C4-SR260 with a "Control4 events"
entity: `c4_remote` hears the remote through that entity. The menus need control4-z2m 0.5.0 or later.

## In Control4 Studio

1. Open the remote from the **Devices** page. If Home Assistant doesn't have the `c4_remote` blueprint yet, a banner
   offers to install it.
2. Under **Player**, pick the **preset** for your player (the table below), the player's `remote.*` entity, and the
   `media_player` whose volume Vol +/− and Mute change. Every key now sends the preset's command; the drawing shows
   the keys that do nothing more quietly.
3. Click a key to change it: another command, an **action** (for Watch, `remote.turn_on` on the TV and
   `media_player.turn_on` on the player turns both on), or nothing.
4. For a lights menu, open **Menus**, set menu 1's **Shown by** to List, and pick what's in it:
   - **Entities:** pick the lights (and a fan). Each line shows its state; picking a dimmable light opens Off / 25 /
     50 / 75 / 100 %, picking a fan its speeds, and an on/off light or switch toggles.
   - or **Items of your own:** a label and an action each (`light.toggle` on a light, `fan.toggle` on a fan).
5. Click the screen for what it shows: **Now playing from** (the player whose app goes on line 2), the text colours
   for playing, paused and idle, the **Dark** entity and night level for night dimming, and **Alert entities** (a
   door left unlocked at night) that turn the text the alert colour. **Day** and **Night** under the drawing show
   both.
6. **Save.** Studio makes the automation and it runs at once.

**Already set up with the three older blueprints** (below)? Open the remote and click **Move to c4_remote**: Studio
brings every key, the menu and the screen over, shows what doesn't move, and turns the three automations off after
you save.

## In Home Assistant's form

Copy `blueprints/c4_remote.yaml` to `/config/blueprints/automation/control4-z2m/` (or import it), reload automations,
and make an automation from it. Its sections are the same settings as above: **Remote and player** first, then a
section per group of keys (each key's command and action), **Screen**, **Text colour (SR260)**, then **Menus** and a
section per menu (**Menu 1** to **Menu 6**). Leave a key's command blank for the preset's, or type `none` for nothing.

## Command strings

What each preset sends. With **Custom**, or to change one key, type the command in the spelling of the player's
integration.

| Key | Apple TV (`apple_tv`) | Android / Google TV (`androidtv_remote`) | Roku (`roku`) |
|---|---|---|---|
| Up / Down / Left / Right | `up` / `down` / `left` / `right` | `DPAD_UP` / `DPAD_DOWN` / `DPAD_LEFT` / `DPAD_RIGHT` | `Up` / `Down` / `Left` / `Right` |
| Select | `select` | `DPAD_CENTER` | `Select` |
| Play / Pause | `play` / `pause` | `MEDIA_PLAY` / `MEDIA_PAUSE` | `Play` (toggles) |
| Stop | `stop` | `MEDIA_STOP` | none |
| Skip ⏭ / ⏮ | `next` / `previous` | `MEDIA_NEXT` / `MEDIA_PREVIOUS` | none |
| Reverse / Forward | `skip_backward` / `skip_forward` | `MEDIA_REWIND` / `MEDIA_FAST_FORWARD` | `Rev` / `Fwd` |
| Cancel (back) | `menu` | `BACK` | `Back` |
| Control4 (home) | `home` | `HOME` | `Home` |
| Menu | `top_menu` | `MENU` | none |
| Info | none | `INFO` | `Info` |
| Channel + / − | `channel_up` / `channel_down` | `CHANNEL_UP` / `CHANNEL_DOWN` | `ChannelUp` / `ChannelDown` |
| Colour keys | none | `PROG_RED` / `PROG_GREEN` / `PROG_YELLOW` / `PROG_BLUE` | none |
| Digits | none | `0` … `9` | `Lit_0` … `Lit_9` |
| * / # | none | none | `Lit_*` / `Lit_#` |

The Apple TV column was set up and checked on an SR260 (arrows, Select, play / pause). The Android TV names are
Android key codes without their `KEYCODE_` prefix, as the integration takes them; they haven't been tried with an
SR260. An Apple TV's `media_player` has no mute in Home Assistant, so Mute does nothing there; volume up / down work
when the Apple TV controls the TV's volume.

## Night level from a dashboard

Create a Number helper (**Settings → Devices & services → Helpers**, 10-100, step 5, unit %), pick it as the **Night
level helper**, and add a tile with a slider for it. About 40 % is dim but readable. The remote has 8 levels of red
and green and 4 of blue, so not every 5 % step shows, and a colour never dims to black.

## What to expect

- Picking the remote up wakes it; the clock, the two lines and the text colour come back within a second, and so
  does a menu that was open.
- Only the arrows, volume, channel, page, Reverse and Forward repeat while held; every other key acts once per press.
- A menu closes at once on Cancel, and after the menu timeout (60 s) if nothing was pressed. A pick shows on line 2
  for a few seconds, then the app again.
- The screen sends only what the remote would show differently, so it costs no Zigbee frame while nothing changes.
- control4-z2m's [SR260 remote](https://github.com/home-controls/control4-z2m/wiki/SR260-remote) page describes the
  frames behind all of this.

## With the older blueprints

Before `c4_remote`, the same set-up took three automations, and they still work:

- **`c4_sr260_media_player`** for the keys: one command string per key (the table above), the volume target, and
  actions for Room Off, Watch, Listen, List, I / II / III, Prev and DVR.
- **`c4_sr260_menu_dispatcher`** for the menu: a title and up to eight items, each with an action. Leave **Show menu
  when…** at its default, and set the media player automation's **List** action to `automation.trigger` on it.
- **`c4_sr260_screen`** for the screen: the same colours, night dimming, alerts and line 2 as above.

Use either these or `c4_remote` on a remote, not both: a key press would run both. Studio's **Move to c4_remote**
moves the three over.
