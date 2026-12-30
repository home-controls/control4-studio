# Cutting a release

A release is a tag on `main`; GitHub Actions checks and publishes it once it is approved: a release candidate by
Claude, a release by the maintainer. Nothing is built or uploaded by hand. Every release goes out as a **release
candidate** first, and the candidate is out for at least a day before its release:

```
PR "Release x.y.z" (the version + the changelog + the build) → merge
tag vx.y.z-rc1 → Claude's candidate review approves → pre-release → out for a day, on a Home Assistant that follows #prerelease
   (a bug in it? the fix merges, then a new "Release x.y.z" PR, merge, tag vx.y.z-rc2 on it, another day)
tag vx.y.z on the same commit as the last RC → the maintainer approves (production) → release
```

## Who does what

**The release agent prepares and tags; Claude approves each candidate, and the maintainer each release.** A candidate
needs no one to be around, so a fix can reach #prerelease mid-week; what reaches #stable is still the maintainer's
call. The agent is
`.github/workflows/claude-release.yml`, and `tools/release-plan.mjs` decides its one next step on each run:

| The agent, on its own | The maintainer |
|---|---|
| Opens `Release x.y.z` when `main` has changes Home Assistant installs (anything under `control4_studio/`, `blueprints/` or `packages/`) since the last release, and lets it merge once CI passes | Tries the candidate (Claude's candidate review approved it), and re-runs that review if it held one they want out |
| Tags the merged release commit `vx.y.z-rcN` and starts Release | Files a `bug` issue that names the candidate (says "rc" or the version) if something is wrong with it |
| A day after the candidate's deployment, with no open `bug` issue filed since that names it, tags `vx.y.z` on the same commit and starts Release | Approves the release's deployment in `production` |
| Stops and opens an issue when the contract isn't pinned to a control4-z2m release | Merges what pins it (contract-follow opens that pull request) |

In more detail, the agent:

- **Runs** every day at 15:37 UTC. Only Monday's run starts a new version; the other days move one already under way
  along (a candidate, the release). By hand (Actions, Release agent, Run workflow) it starts a new version too, and it
  is a dry run unless **dry_run** is unticked: it writes in the run's summary what it would do, including the release
  commit and the changelog entry, and does nothing. A run from any branch but `main` is always a dry run.
- **Picks the version**: the last release's minor + 1 if a pull request merged since it is labelled `enhancement`,
  else its patch + 1. A version already under way keeps its number. A pull request titled `Release x.y.z…` that the
  maintainer merged with the version already raised counts as that version's release commit: the agent tags it as the
  next candidate.
- **Writes the release pull request** in plain steps, from `main`: the version in `control4_studio/config.yaml`,
  `package.json` and `package-lock.json`; the changelog entry, which Claude writes from the merged pull requests in the
  changelog's own voice (with a read-only token, as text); `npm run build`, in a job of its own that can write nothing,
  as npm runs packages' code. The commit may change only those files and `control4_studio/app/`, and passes the privacy
  check. `node tools/guarded-paths.mjs` allows a release pull request's version lines, so auto-merge goes on; anything
  else guarded labels it `needs-maintainer` and leaves auto-merge off.
  The pull request is opened with the workflow's own token, so GitHub holds its checks, and a pull request with held
  checks can't merge; the agent starts them itself (`tools/start-held-runs.mjs`). If that fails, the agent's run is
  red: open the pull request and press **Approve workflows to run**. If `main` moves on before it merges, the next
  run rebuilds it on the new `main`.
- **Tags** only what Release will take: the tag matches the version files and the changelog, the commit is on `main`,
  a release has its candidate on the same commit, the contract names a control4-z2m release, and the environment it
  deploys to is set up. It pushes the tag with a deploy key (below), which starts Release as a tag pushed by hand does.
- **Makes the next candidate** when a `bug` issue filed since the candidate's deployment, naming it, was closed as
  done and `main` has changed since: a new `Release x.y.z` pull request (the changelog entry rewritten with the fix),
  then `vx.y.z-rc(N+1)` on it. Anything else merged after a candidate waits for the next version: the release is the
  commit that was tried.

A candidate is approved by Release's own **Claude approves the release candidate** job, apart from the agent: it reads
all the candidate brings since the last release, earlier candidates included (each pull request approved by a
review, nothing that would break a house, the changelog, no open `bug` issue it leaves unfixed) and approves it or
holds it, saying why in the run's summary. Held, nothing is published: fix what it found and tag the next candidate,
whose review reads the held changes again, or re-run the job. A release waits for the maintainer in `production`: the
agent never approves one, and a tag can't be moved or deleted.

**By hand still works.** The steps below are what the agent does, and the maintainer can do any of them instead: open
the release pull request, push a tag. The agent picks up from wherever things are.

## Set up once

These are settings of the repository, changed by someone with admin rights. No file here can make them, and the
agent never changes them.

### The approvals: two environments

Release's Publish job runs in `release-candidate` for a `vx.y.z-rcN` tag and `production` for a `vx.y.z` tag. Both
let only `v*` tags deploy. `production` also has the maintainer as its required reviewer: that is the wait for a
release. `release-candidate` has no reviewer: a candidate's approval is Release's candidate review job, in the
workflow. Release's first job refuses a release whose environment has no required reviewer, and a candidate whose
environment isn't kept to tags, because GitHub would create a missing environment without either and publish at once.

```sh
me=$(gh api user --jq .id)   # run as the maintainer: the reviewer is you
printf '{"reviewers":[{"type":"User","id":%s}],"prevent_self_review":false,"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}' "$me" |
  gh api -X PUT "repos/home-controls/control4-studio/environments/production" --input -
printf '{"reviewers":[],"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}' |
  gh api -X PUT "repos/home-controls/control4-studio/environments/release-candidate" --input -
for env in release-candidate production; do
  gh api -X POST "repos/home-controls/control4-studio/environments/$env/deployment-branch-policies" \
    -f name='v*' -f type=tag
done
```

**Prevent self-review** stays off: the maintainer may push a tag by hand and approve its run. The old `release`
environment is no longer used; delete it once both new ones work
(`gh api -X DELETE repos/home-controls/control4-studio/environments/release`).

Check them, before the agent's first tag:

```sh
for env in release-candidate production; do
  gh api "repos/home-controls/control4-studio/environments/$env" \
    --jq '{name, reviewers: [.protection_rules[].reviewers[]?.reviewer.login], tags_only: .deployment_branch_policy}'
  gh api "repos/home-controls/control4-studio/environments/$env/deployment-branch-policies" \
    --jq '[.branch_policies[] | {name, type}]'
done
```

Set up, `release-candidate` prints no reviewer and `production` the maintainer as its one reviewer, each with
`"custom_branch_policies":true`, then `[{"name":"v*","type":"tag"}]`.

### The agent's tags: a deploy key

The ruleset `release-tags-admins-create` lets only admins create `v*` tags. GitHub doesn't let GitHub Actions be an
exception in a repository's ruleset, so the agent pushes its tags with a **deploy key** instead: a key with write
access to this repository alone, whose private half is the `RELEASE_TAG_KEY` secret of the `release-tagging`
environment. That environment lets only `main` use it, so only the tag step of `claude-release.yml` as merged on
`main` can read it. A push made with a deploy key starts Release, as a tag pushed by hand does.

Run as the maintainer, in a folder of your own (the key goes nowhere but GitHub):

```sh
ssh-keygen -t ed25519 -N "" -C "control4-studio release tags" -f release-tag-key
gh repo deploy-key add release-tag-key.pub -R home-controls/control4-studio --allow-write --title "Release agent: v* tags"
gh secret set RELEASE_TAG_KEY -R home-controls/control4-studio --env release-tagging < release-tag-key
rm release-tag-key release-tag-key.pub
```

The environment and the ruleset's exception for deploy keys (made once, by an admin):

```sh
echo '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}' |
  gh api -X PUT repos/home-controls/control4-studio/environments/release-tagging --input -
gh api -X POST repos/home-controls/control4-studio/environments/release-tagging/deployment-branch-policies \
  -f name=main -f type=branch
echo '{"name":"release-tags-admins-create","target":"tag","enforcement":"active",
  "conditions":{"ref_name":{"include":["refs/tags/v*"],"exclude":[]}},
  "rules":[{"type":"creation"}],
  "bypass_actors":[{"actor_id":5,"actor_type":"RepositoryRole","bypass_mode":"always"},
                   {"actor_type":"DeployKey","bypass_mode":"always"}]}' |
  gh api -X PUT repos/home-controls/control4-studio/rulesets/28321069 --input -
```

`release-tags-immutable` stays as it is: no tag, the agent's included, can be moved or deleted. The `main` ruleset
has no exception, so the key can't push to `main` either.

Why not the Claude GitHub App: the agents' Claude sessions act with its token and read text from the public, and the
fix agent runs code it wrote; with the app as the exception, a session talked into it could make a release tag. The
deploy key is read only by a plain step, on `main`. Either way nothing is published without the maintainer's
approval, and a stray tag costs a version number, not a release.

### The agent's secret

The changelog entry needs Claude: the `CLAUDE_CODE_OAUTH_TOKEN` secret (#122). Without it the agent still tags
candidates and releases, but opens no release pull request.

## 1. The release pull request

The agent opens it. By hand, on a branch from `main`, with the changes themselves:

1. Check that `contract/control4-z2m.source.json` names a control4-z2m **release tag**. The contract-follow workflow
   opens a pull request that pins it to a release as soon as control4-z2m releases the same contract (merge it); if
   control4-z2m's release changed it, contract-follow has opened a pull request that syncs it: merge that first. The
   release workflow refuses to publish without a release tag, because the blueprints are only promised to work with a
   released control4-z2m.
2. Set the version in `control4_studio/config.yaml` and `package.json` (`npm version x.y.z --no-git-tag-version` sets
   `package.json` and `package-lock.json`).
3. Add `## x.y.z` to the top of `control4_studio/CHANGELOG.md`: Home Assistant shows it on the add-on's page.
   `python3 tools/release_info.py` checks the versions agree and the entry is there (CI's `repo` job runs it too;
   without Python installed, `uv run --python 3.12 tools/release_info.py`).
4. `npm run build` and commit `control4_studio/app/` (CI's `node` job fails if it is stale).
5. Open the PR, titled `Release x.y.z` (or `Release x.y.z: what it brings`): the agent knows a release commit by that
   title.

## 2. Merge, then tag a release candidate

The agent tags the merged release commit on its next run. By hand:

```sh
git switch main && git pull
git tag vx.y.z-rc1 && git push origin vx.y.z-rc1
```

The push makes two runs of Release: a short one that starts the tag's release, and that release (Claude's review can't
run in a run a push started). The Release workflow checks the tag against the files and that the commit is on `main`, runs CI on GitHub's hosted
runners, builds and pushes the add-on's images (see [Images](#images)), and has Claude review the candidate before it
makes the GitHub release (a pre-release): its verdict is in the run's summary. Run by hand on a branch (Actions,
Release, Run workflow), it is a dry run that publishes nothing, and it asks for no release candidate. Run by hand on a
tag, it is that tag's release: also the way to try again on a tag whose release failed.

It then moves the branches Home Assistant installs from, because its add-on store follows a branch, never a GitHub
release: `prerelease` gets every RC and release (with the add-on's version set to the RC's own, `x.y.z-rcN`, by
`tools/ha-channels.mjs`, so each RC shows as an update), and `stable` gets each release. A test Home Assistant with
`https://github.com/home-controls/control4-studio#prerelease` added as a repository is offered the RC as an update.

## 3. Try the candidate

The agent waits a day after the candidate's deployment; what happens in that day is up to the maintainer. Update a
Home Assistant that follows `#prerelease` to the candidate, and leave it running for at least one evening: from
daylight, through the switch into night, until the house is in bed. Much of what Studio sets up shows only in use: a
press, a hold, the night look coming on. Found something? File a `bug` issue that says which candidate: the agent
holds the release until it is fixed or closed.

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

The workflows can't see a Home Assistant: the agent times the day, and Release checks only that the release's commit
has a release candidate tag. The last word is the maintainer's: the release's deployment waits for approval in
`production`, so a candidate that hasn't had its evening yet waits there.

Something wrong? Fix it in one pull request and merge it; the agent then opens a new release pull request and tags
its merge commit as the next candidate (`vx.y.z-rc2`), which gets its own day. That candidate is the release: the
release is the commit that was tried.

## 4. Tag the release

The agent tags the release a day after the candidate's deployment, with no open `bug` issue filed since that names it.
By hand, when the candidate has had its evening:

```sh
git tag vx.y.z "vx.y.z-rcN^{commit}" && git push origin vx.y.z
```

The workflow's first job looks for a `vx.y.z-rcN` tag on the commit of `vx.y.z` (`tools/release-candidate.mjs`).
With none there, or only on another commit, the job fails and nothing is published. Then tag the release's commit as
the next candidate, give it its evening, and re-run the failed run (Actions, the run, Re-run all jobs).

The release then waits for approval in `production`.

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
