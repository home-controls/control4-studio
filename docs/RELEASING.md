# Cutting a release

A release is a tag on `main`; GitHub Actions checks and publishes it after the maintainer approves it. Nothing is
built or uploaded by hand. Every release goes out as a **release candidate** first:

```
PR "Release x.y.z" (the changes + the version + the changelog) → merge
tag vx.y.z-rc1 → approve → pre-release → try it on a test Home Assistant
   (a fix? one PR with it, merge, tag vx.y.z-rc2 on the new main)
tag vx.y.z on the same commit as the last RC → approve → release
```

The version files always say the version being prepared, a plain `x.y.z`: `control4_studio/config.yaml` (what Home
Assistant shows and compares) and `package.json` (what the page shows). The tag decides what is published.

## 1. The release pull request

On a branch from `main`, with the changes themselves:

1. Check that `contract/control4-z2m.source.json` names a control4-z2m **release tag**. The contract-follow workflow
   opens a pull request that pins it to a release as soon as control4-z2m releases the same contract (merge it); if control4-z2m's release changed it,
   contract-follow has opened a pull request that syncs it: merge that first. The release workflow
   refuses to publish without a release tag, because the blueprints are only promised to work with a released
   control4-z2m.
2. Set the version in `control4_studio/config.yaml` and `package.json`.
3. Add `## x.y.z` to the top of `control4_studio/CHANGELOG.md`: Home Assistant shows it on the add-on's page.
   `python3 tools/release_info.py` checks the versions agree and the entry is there (CI's `repo` job runs it too).
4. `npm run build` and commit `control4_studio/app/` (CI's `node` job fails if it is stale).
5. Open the PR, titled `Release x.y.z`.

## 2. Merge, then tag

After the PR is merged, tag the merge commit, first as a release candidate:

```sh
git switch main && git pull
git tag vx.y.z-rc1 && git push origin vx.y.z-rc1
```

The Release workflow checks the tag against the files and that the commit is on `main`, runs CI on GitHub's hosted
runners, and waits for approval in the `release` environment before it makes the GitHub release (a pre-release for an
RC). Run by hand (Actions, Release, Run workflow), it is a dry run that publishes nothing.

It then moves the branches Home Assistant installs from, because its add-on store follows a branch, never a GitHub
release: `prerelease` gets every RC and release (with the add-on's version set to the RC's own, `x.y.z-rcN`, by
`tools/ha-channels.mjs`, so each RC shows as an update), and `stable` gets each release. A test Home Assistant with
`https://github.com/home-controls/control4-studio#prerelease` added as a repository is offered the RC as an update.

When the RC is good, tag the same commit `vx.y.z` the same way.

## Images

Home Assistant doesn't build the add-on, it pulls a ready-made image. `control4_studio/config.yaml` names it:
`image: ghcr.io/home-controls/{arch}-control4-studio`, so `ghcr.io/home-controls/amd64-control4-studio` or
`ghcr.io/home-controls/aarch64-control4-studio`. The tag Home Assistant asks for is the version `config.yaml` states
on the branch it follows.

For every release candidate and release, the workflow builds both images, each on its own runner, from the base
images `base-images.yaml` pins. It pushes them to GitHub's registry with signed build provenance, before the approval.

- **The tag is the version being published.** A release candidate's image is tagged `x.y.z-rcN`, the version
  `tools/ha-channels.mjs` writes on `prerelease`. A release's is tagged `x.y.z`, which `stable` and `prerelease` both
  state, so both channels pull the same image. `latest` moves only on a release.
- **Nothing is published without its images.** After the approval, and before it makes the GitHub release or moves a
  branch, the Publish job checks that both images can be pulled without signing in, the way Home Assistant pulls them.
- **A dry run** builds both images and pushes nothing.

### Once: make the two packages public

A new package on GitHub's registry starts private, and Home Assistant can't pull a private image. So the first
release candidate with images (`v0.8.0-rc1`) pushes the two packages, and its Publish job then fails at "Images are
public", naming the image it could not pull. Nothing has been published at that point: no GitHub release, no branch
moved.

1. Open the organisation's **Packages**, then `amd64-control4-studio`: **Package settings**, **Change visibility**,
   **Public**. Do the same for `aarch64-control4-studio`. (The organisation's own package settings have to allow public
   packages.)
2. Re-run the failed Publish job and approve it again.

Later releases push to the same two packages, which stay public.

### Checking where an image came from

```sh
gh attestation verify oci://ghcr.io/home-controls/amd64-control4-studio:x.y.z --repo home-controls/control4-studio
```

It passes only for an image a workflow of this repository built, and prints the commit and the run. Add
`--signer-workflow home-controls/control4-studio/.github/workflows/release.yml` to accept only the Release workflow.

### A build of your own

With `image:` set, Home Assistant pulls an image for a copy in `/addons/` too. To have it build your files instead,
put a `#` in front of the `image:` line in the copy's `config.yaml`, as Home Assistant's
[Local app testing](https://developers.home-assistant.io/docs/apps/testing) says. It then builds the copy's
`Dockerfile` on the Home Assistant machine, with the base image `build.yaml` names.

## The watchdog

The image has a Docker `HEALTHCHECK` (`control4_studio/Dockerfile`): every 30 seconds Docker asks the server for
`api/meta`, from inside the container. Three misses in a row, about two minutes, make the container unhealthy, and
Home Assistant restarts an unhealthy add-on whose **Watchdog** switch is on. CI's `image` job stops the server inside
the image and checks that the container turns unhealthy.

It is a `HEALTHCHECK` and not `watchdog:` in `config.yaml`, because Home Assistant's add-on linter (CI's `addon` job)
refuses `watchdog:` as obsolete, and Home Assistant's own add-ons use a `HEALTHCHECK`. Inside Home Assistant the server
answers only Ingress, so the check gets a 403 there: any answer shows the server is running.

## Base images

`control4_studio/build.yaml` names Home Assistant's base image by tag (Home Assistant's own build reads it);
`control4_studio/base-images.yaml` pins the same tags by digest, for CI and releases. To move to a newer base, change
the tag in `build.yaml` and paste the lines `sh tools/base_digest.sh <tag>` prints into `base-images.yaml`; CI checks
the two agree.
