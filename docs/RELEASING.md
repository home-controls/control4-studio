# Cutting a release

A release is a tag on `main`; GitHub Actions checks and publishes it after the maintainer approves it. Nothing is
built or uploaded by hand. Every release goes out as a **release candidate** first, and the candidate runs on a Home
Assistant for at least one evening before its release:

```
PR "Release x.y.z" (the changes + the version + the changelog) → merge
tag vx.y.z-rc1 → approve → pre-release → run it on a Home Assistant for an evening, a day into night
   (a fix? one PR with it, merge, tag vx.y.z-rc2 on the new main, and run that for an evening)
tag vx.y.z on the same commit as the last RC → approve → release
```

Three things stand between a tag and a release. Only the first is in the workflow:

- **A release candidate on the same commit.** The Release workflow refuses a release tag `vx.y.z` unless a tag
  `vx.y.z-rcN` is on the same commit. It checks where the tags are, not how long the candidate ran.
- **The evening.** A rule for the maintainer. Nothing times it: a release tagged a minute after its candidate passes
  the workflow's check.
- **The approval.** A setting of the repository, which no file here can make: see
  [Set up once](#set-up-once-the-approval). Where the setting is missing, a tag publishes at once.

The version files always say the version being prepared, a plain `x.y.z`: `control4_studio/config.yaml` (what Home
Assistant shows and compares) and `package.json` (what the page shows). The tag decides what is published.

## Set up once: the approval

The workflow's last job, Publish, runs in the `release` environment. The wait for approval is that environment's
protection rule. It is a setting of the repository, changed by someone with admin rights, and the workflow can't tell
whether it is there.

In the repository's Settings, Environments, `release`:

1. **Required reviewers:** tick it and add the maintainer. Leave **Prevent self-review** unticked: the maintainer
   pushes the tag and approves its run.
2. **Deployment branches and tags:** choose **Selected branches and tags** and add one rule, with the ref type **Tag**
   and the name pattern `v*`. Add no branch: only a `v*` tag may publish. A dry run never reaches Publish, so it needs
   no rule.
3. Save the protection rules.

Check it, before the first tag of a release:

```sh
gh api repos/home-controls/control4-studio/environments/release \
  --jq '{reviewers: [.protection_rules[].reviewers[]?.reviewer.login], tags_only: .deployment_branch_policy}'
gh api repos/home-controls/control4-studio/environments/release/deployment-branch-policies \
  --jq '[.branch_policies[] | {name, type}]'
```

Set up, the first prints the maintainer as the one reviewer and `"custom_branch_policies":true`, and the second
`[{"name":"v*","type":"tag"}]`.

**If it is missing,** the first prints `{"reviewers":[],"tags_only":null}` and the second answers 404. Then nothing
waits: a pushed tag is published as soon as its checks pass, a few minutes later, release candidate or release. Set it
up before tagging.

## 1. The release pull request

On a branch from `main`, with the changes themselves:

1. Check that `contract/control4-z2m.source.json` names a control4-z2m **release tag**. The contract-follow workflow
   opens a pull request that pins it to a release as soon as control4-z2m releases the same contract (merge it); if control4-z2m's release changed it,
   contract-follow has opened a pull request that syncs it: merge that first. The release workflow
   refuses to publish without a release tag, because the blueprints are only promised to work with a released
   control4-z2m.
2. Set the version in `control4_studio/config.yaml` and `package.json` (`npm version x.y.z --no-git-tag-version` sets
   `package.json` and `package-lock.json`).
3. Add `## x.y.z` to the top of `control4_studio/CHANGELOG.md`: Home Assistant shows it on the add-on's page.
   `python3 tools/release_info.py` checks the versions agree and the entry is there (CI's `repo` job runs it too;
   without Python installed, `uv run --python 3.12 tools/release_info.py`).
4. `npm run build` and commit `control4_studio/app/` (CI's `node` job fails if it is stale).
5. Open the PR, titled `Release x.y.z`.

## 2. Merge, then tag a release candidate

After the PR is merged, tag the merge commit as a release candidate:

```sh
git switch main && git pull
git tag vx.y.z-rc1 && git push origin vx.y.z-rc1
```

The Release workflow checks the tag against the files and that the commit is on `main`, runs CI on GitHub's hosted
runners, builds and pushes the add-on's images (see [Images](#images)), and waits for approval in the `release`
environment before it makes the GitHub release (a pre-release for an RC): approve it on the run's page (Review
deployments). Run by hand (Actions, Release, Run workflow), it is a dry run that publishes nothing, and it asks for no
release candidate.

It then moves the branches Home Assistant installs from, because its add-on store follows a branch, never a GitHub
release: `prerelease` gets every RC and release (with the add-on's version set to the RC's own, `x.y.z-rcN`, by
`tools/ha-channels.mjs`, so each RC shows as an update), and `stable` gets each release. A test Home Assistant with
`https://github.com/home-controls/control4-studio#prerelease` added as a repository is offered the RC as an update.

## 3. Run the candidate for an evening

Update a Home Assistant that follows `#prerelease` to the candidate, and leave it running for at least one evening:
from daylight, through the switch into night, until the house is in bed. Much of what Studio sets up shows only in
use: a press, a hold, the night look coming on.

Try at least this on it:

- Open the list, a device and a remote. A house that is set up shows no **Getting started** panel.
- Save a change, then load the earlier version back (**Earlier versions**).
- Press a button on the wall, and hold one. **Recent** on the device's page then says what each did, and **Trace**
  opens its trace.
- Watch the switch into night: the LEDs repaint, and the drawing's **Night** matches the wall.
- Update control4-z2m from the **Zigbee2MQTT** tab, if a release of it is out.

And what the release adds. For 0.8.0 that is what was built against the demo house and never seen on a real Home
Assistant (#83 has the whole list):

- **The image:** the candidate installs by pulling its image on an amd64 machine and on an aarch64 one, and an
  install of the release before updates to it.
- **The health check:** with **Watchdog** on, stop the server without stopping the container (from the host's shell,
  `docker exec <the add-on's container> sh -c 'kill -STOP "$(pidof node)"'`, as CI's `image` job does). Home Assistant
  restarts the add-on after about two minutes.
- **A blueprint put back:** from **Earlier copies**, put an earlier copy of c4_device back. Getting started shows the
  step again; install Studio's copy from it.
- **A device unplugged:** with `availability` on in Zigbee2MQTT, it says **Offline** under **Need attention** once
  Zigbee2MQTT gives it up (10 minutes for a mains device), and comes back when plugged in.
- **An LED alert** that is showing is drawn on its LEDs.
- **A copy:** a set-up copied to another device of the same model does there what it does on the first.
- **An export and an import:** export from the stable add-on and import the file into the pre-release one. The
  finishes, engravings and earlier versions arrive. Try the download and the file picker in the phone app too.
- **The log:** a request that fails (a save with the automation changed in Home Assistant meanwhile) is a line in the
  add-on's log.

Take a line off this second list once a release has shown it.

This is a rule for the maintainer, not something the workflow times. The workflow can't see a Home Assistant: all it
checks is that the release's commit has a release candidate tag.

Something wrong? Fix it in one pull request, merge it, and tag the new `main` as the next candidate (`vx.y.z-rc2`).
That candidate gets its own evening: the release is the commit that was tried.

## 4. Tag the release

When the candidate has had its evening, tag the commit it is on:

```sh
git tag vx.y.z "vx.y.z-rcN^{commit}" && git push origin vx.y.z
```

The workflow's first job looks for a `vx.y.z-rcN` tag on the commit of `vx.y.z` (`tools/release-candidate.mjs`).
With none there, or only on another commit, the job fails and nothing is published. Then tag the release's commit as
the next candidate, give it its evening, and re-run the failed run (Actions, the run, Re-run all jobs).

The release then waits for approval like the candidate did.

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
- **A release's image is built again.** It comes from the same commit and the same pinned base as its candidate's, but
  it is a new build, not the candidate's image under another tag. The Node that Alpine installs is not pinned, so it
  can be a newer one than the candidate ran.
- **Nothing is published without its images.** After the approval, and before it makes the GitHub release or moves a
  branch, the Publish job checks that both images can be pulled without signing in, the way Home Assistant pulls them.
- **A dry run** builds both images and pushes nothing.

### Once: make the two packages public

A new package on GitHub's registry starts private, and Home Assistant can't pull a private image. The first release
candidate with images (`v0.8.0-rc1`) creates the two packages when it pushes them, before its Publish job asks for
approval. So, with that run waiting for approval:

1. Open the organisation's **Packages**, then `amd64-control4-studio`: **Package settings**, **Change visibility**,
   **Public**. Do the same for `aarch64-control4-studio`. (The organisation's own package settings have to allow public
   packages.)
2. Then approve the run.

Approved too early, the Publish job fails at "Images are public", naming the image it could not pull. Nothing has been
published at that point: no GitHub release, no branch moved. Make the packages public, re-run the failed job and
approve it again.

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
`healthz`, from inside the container. Three misses or errors in a row, about two minutes, make the container
unhealthy, and Home Assistant restarts an unhealthy add-on whose **Watchdog** switch is on. CI's `image` job checks
that the health check leaves nothing in the log, then stops the server inside the image and checks that the container
turns unhealthy.

It is a `HEALTHCHECK` and not `watchdog:` in `config.yaml`, because Home Assistant's add-on linter (CI's `addon` job)
refuses `watchdog:` as obsolete, and Home Assistant's own add-ons use a `HEALTHCHECK`. Inside Home Assistant the server
answers only Ingress, except `healthz` asked from inside the container: it answers that with `ok` and writes nothing in
the log. (Until 0.8.4 the check asked `api/meta`, got a 403, took any answer for a running server, and left a 403 line
in the add-on's log every 30 seconds.)

## Base images

`control4_studio/build.yaml` names Home Assistant's base image by tag (Home Assistant's own build reads it);
`control4_studio/base-images.yaml` pins the same tags by digest, for CI and releases. To move to a newer base, change
the tag in `build.yaml` and paste the lines `sh tools/base_digest.sh <tag>` prints into `base-images.yaml`; CI checks
the two agree.
