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

- **Automations** that use the c4_device blueprint, one device at a time, after checking nobody changed the
  automation since it was read. It keeps the version it replaced.
- **The c4_device blueprint** in Home Assistant, replaced with Studio's copy. It keeps the replaced file.
- **A configurable keypad's keycaps** in Zigbee2MQTT (its `button_layout` option).
- **control4-z2m on a Zigbee2MQTT instance**: the extension and converter files, saved through Zigbee2MQTT's own
  bridge requests over Home Assistant's MQTT integration. Studio downloads them only from control4-z2m's GitHub
  releases and uses them only if they match the release's SHA256SUMS. It keeps the update only when the instance's own
  status proves the new build runs, and otherwise saves back the files the instance had (or removes them again, on a
  first install).

## How releases are protected

Every release is checked by GitHub Actions on GitHub's own runners from a tag on `main`, which only reviewed pull
requests reach, and publishing waits for the maintainer's approval. Once the add-on is published as images, each image
comes with signed build provenance (`gh attestation verify oci://<image> --repo home-controls/control4-studio`).
