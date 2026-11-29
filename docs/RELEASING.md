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

While `control4_studio/config.yaml` names no `image:`, Home Assistant builds the add-on from this repository's files,
and a release has no images. To publish images, add `image: ghcr.io/home-controls/{arch}-control4-studio` to
`config.yaml` in the release PR: the workflow then builds both architectures, each on its own runner, pushes them to
GitHub's registry with signed build provenance, and checks they can be pulled without signing in (make the packages
public once, after the first push).

## Base images

`control4_studio/build.yaml` names Home Assistant's base image by tag (Home Assistant's own build reads it);
`control4_studio/base-images.yaml` pins the same tags by digest, for CI and releases. To move to a newer base, change
the tag in `build.yaml` and paste the lines `sh tools/base_digest.sh <tag>` prints into `base-images.yaml`; CI checks
the two agree.
