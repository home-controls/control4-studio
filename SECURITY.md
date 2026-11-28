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
another site can't send. It writes only automations that use the c4_device blueprint, one device at a time, after
checking nobody changed the automation since it was read, and it keeps the version it replaced.

## How releases are protected

Every release is checked by GitHub Actions on GitHub's own runners from a tag on `main`, which only reviewed pull
requests reach, and publishing waits for the maintainer's approval. Once the add-on is published as images, each image
comes with signed build provenance (`gh attestation verify oci://<image> --repo home-controls/control4-studio`).
