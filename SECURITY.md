# Security

Found a security problem in Control4 Studio? Please report it privately: on GitHub, open the **Security** tab of this
repository and choose **Report a vulnerability**. Please don't open a public issue for it.

You'll get a first answer within a week, usually much sooner, and a fixed release with a note in the changelog once it
is fixed. Reporters are credited in the advisory unless they'd rather not be.

## Supported versions

Only the latest release gets security fixes. Please update the add-on before reporting.

## What the add-on can do

Control4 Studio runs inside Home Assistant as an add-on with Home Assistant API access. It answers only Home
Assistant's Ingress proxy, so it is reached through Home Assistant's own sign-in, and its saves need a header a page on
another site can't send. What it changes, and only when you press the button for it:

- **Automations** that use the c4_device, c4_remote or c4_kp_led_notify blueprint (a device's, a remote's, an LED
  alert's), each after checking nobody changed the automation since it was read. It keeps the version it replaced. A
  copy of a set-up saves several devices' automations in one go, each the same way. An LED alert only one device
  shows can be deleted; Studio keeps a copy.
- **Other automations**, only to turn one off: one you tick when its work moves into Studio, and a remote's older
  automations when it moves to c4_remote. None is changed or deleted.
- **The c4_device, c4_remote and c4_kp_led_notify blueprints** in Home Assistant, replaced with Studio's copy or with
  an earlier copy Studio kept. It keeps the replaced file.
- **A device's own settings**, the ones Zigbee2MQTT exposes for it in Home Assistant, each as you change it.
- **A configurable keypad's keycaps** in Zigbee2MQTT (its `button_layout` option).
- **control4-z2m on a Zigbee2MQTT instance**: the extension and converter files, saved through Zigbee2MQTT's own
  bridge requests over Home Assistant's MQTT integration. Studio downloads them only from control4-z2m's GitHub
  releases and uses them only if they match the release's SHA256SUMS. It keeps the update only when the instance's own
  status proves the new build runs, and otherwise saves back the files the instance had (or removes them again, on a
  first install).
- **What Studio keeps for itself** in the add-on's `/data`: finishes, engravings, earlier versions and blueprint
  copies. An import adds to them from a file Studio exported. It changes nothing in Home Assistant, but an earlier
  version from a file can be loaded into the editor and saved like one of your own, so import only a file you know.

It reads, and never changes, Home Assistant's registries and states, every automation's config (to find the ones that
use a device), and the traces of the automations it edits (for **Recent**). The add-on's log has a line for each
request that failed, without what the request carried.

## How releases are protected

Every release is checked by GitHub Actions on GitHub's own runners from a tag on `main`, which only reviewed pull
requests reach. A release needs a release candidate on the same commit first, and publishing waits for the
maintainer's approval (a setting of the repository: [docs/RELEASING.md](docs/RELEASING.md) says how to check it is
there). Home Assistant pulls the add-on as an image from GitHub's registry, and each image comes with signed build
provenance (`gh attestation verify oci://<image> --repo home-controls/control4-studio`).
