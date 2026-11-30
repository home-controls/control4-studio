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
2. Set the version in `control4_studio/config.yaml` and `package.json`.
3. Add `## x.y.z` to the top of `control4_studio/CHANGELOG.md`: Home Assistant shows it on the add-on's page.
   `python3 tools/release_info.py` checks the versions agree and the entry is there (CI's `repo` job runs it too).
4. `npm run build` and commit `control4_studio/app/` (CI's `node` job fails if it is stale).
5. Open the PR, titled `Release x.y.z`.

## 2. Merge, then tag a release candidate

After the PR is merged, tag the merge commit as a release candidate:

```sh
git switch main && git pull
git tag vx.y.z-rc1 && git push origin vx.y.z-rc1
```

The Release workflow checks the tag against the files and that the commit is on `main`, runs CI on GitHub's hosted
runners, and waits for approval in the `release` environment before it makes the GitHub release (a pre-release for an
RC): approve it on the run's page (Review deployments). Run by hand (Actions, Release, Run workflow), it is a dry run
that publishes nothing, and it asks for no release candidate.

It then moves the branches Home Assistant installs from, because its add-on store follows a branch, never a GitHub
release: `prerelease` gets every RC and release (with the add-on's version set to the RC's own, `x.y.z-rcN`, by
`tools/ha-channels.mjs`, so each RC shows as an update), and `stable` gets each release. A test Home Assistant with
`https://github.com/home-controls/control4-studio#prerelease` added as a repository is offered the RC as an update.

## 3. Run the candidate for an evening

Update a Home Assistant that follows `#prerelease` to the candidate, and leave it running for at least one evening:
from daylight, through the switch into night, until the house is in bed. Much of what Studio sets up shows only in
use: a press, a hold, the night look coming on.

Try at least this on it:

- Open the list, a device and a remote.
- Save a change, then load the earlier version back (**Earlier versions**).
- Press a button on the wall, and hold one.
- Watch the switch into night.
- Update control4-z2m from the **Zigbee2MQTT** tab, if a release of it is out.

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
