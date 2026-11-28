# Changelog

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
