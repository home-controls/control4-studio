# Plan: a repository that mostly runs itself, and reports from the people who use Studio

**2026-12-18.** Design for letting Claude review pull requests, triage issues, fix them, look for problems in the
code and prepare releases on its own, with the maintainer approving only the two deployments: a release candidate
and a release. Also two ways for people who use Studio to tell us something: **Report a problem** from any page, and
**Test this device** for a Control4 device Studio can't set up yet. The four decisions under "Settled" were made with
the maintainer on 2026-12-18. Tracking issue: #121.

## Problem

- **Every step waits for the maintainer.** A pull request is reviewed, merged, released and tagged by hand, and an
  issue waits until someone reads it. Most of that work is routine: CI already decides whether a change is safe to
  merge, and `docs/RELEASING.md` already describes each release step.
- **Nobody looks for problems between releases.** The 0.7.1 review (#92) found real gaps, but only because one was
  asked for.
- **A report from someone using Studio takes them a lot of work.** The bug form asks for versions and log lines they
  must find themselves, and the page has no way to start one.
- **A new device takes a long back-and-forth.** For the KD120 (#104) the maintainer wrote a twenty-minute test by hand:
  a script to paste, a table to fill in, logs to find and clean. Studio already sees the device, its button presses
  and its MQTT topic; it could run most of that test itself.

## Settled

1. **The agents run in GitHub Actions**, with `anthropics/claude-code-action` and the Claude GitHub App. Events start
   them (a pull request, an issue, a comment) and a schedule starts the rest (fixing, auditing, releasing). They need
   one secret, `CLAUDE_CODE_OAUTH_TOKEN`, which the maintainer adds; it is billed to the maintainer's subscription.
2. **Claude merges its own pull requests**, once CI passes and a separate review job approves, **except** a pull request
   that touches a guarded path (below): those wait for the maintainer. Claude also opens and merges the release pull
   request and pushes the `vX.Y.Z-rcN` and `vX.Y.Z` tags. **The maintainer's approval of each deployment is the gate:**
   nothing reaches a Home Assistant until the maintainer approves it in the release environment.
   (Changed later on 2026-12-18, at the maintainer's word: Claude approves release candidates, in Release's own
   candidate review job, so a fix can reach #prerelease mid-week; the maintainer approves each release in
   `production`. `release-candidate` keeps only its rule that `v*` tags alone deploy.)
3. **Report a problem opens a prefilled GitHub issue.** Studio gathers what the report needs, removes private data,
   shows the person every word of it, and opens GitHub's new-issue page with it filled in. There is no server of
   ours in between; the person needs a GitHub account.
4. **Test this device is a guided test.** Studio lists the unknown device, walks the person through each button,
   sends the read-only `c4_get` queries itself, and files a device report with what it saw.

## Proposed

Open for review on the plan's pull request.

### The agents

| Job | Starts on | Does | May |
|---|---|---|---|
| **Review** | a pull request opened or pushed; `@claude` from the maintainer | Reviews the change against `CLAUDE.md` and `docs/CODE_STYLE.md`, and for correctness; comments inline; approves or requests changes | comment, review |
| **Triage** | an issue opened or edited | Labels it, finds duplicates, asks for what's missing, checks whether the demo house or a test shows the problem, and marks it `claude-ready` when it is clear, small and touches no guarded path | label, comment |
| **Fix** | a `claude-ready` label; nightly | Takes one `claude-ready` issue, writes the fix and its test on a branch, runs `npm run check`, opens a pull request that closes the issue, and turns on auto-merge unless it touches a guarded path | push branches, open pull requests |
| **Audit** | weekly | Reads one area of the code (in turn: server, model, page, blueprints, tools and workflows) and the commits since the last audit, and files an issue per finding, labelled `audit`, never a duplicate | open issues |
| **Release** | weekly, and by hand | When `main` has unreleased fixes: opens and merges `Release x.y.z`, pushes `vx.y.z-rc1`. When an RC has been out 24 hours and no new `bug` issue names it: pushes `vx.y.z` on the same commit | push branches and `v*` tags |

**Review is separate from the writer.** The Fix job never approves its own pull request: Review runs in its own job,
with a fresh context and only the diff, the issue and the repository's rules. A change it requests sends the pull
request back to Fix (at most three rounds, then `needs-maintainer`).

**Guarded paths** never merge without the maintainer: `.github/**`, `tools/release_info.py`, `tools/ha-channels.mjs`,
`tools/privacy-check.mjs`, `control4_studio/config.yaml`'s `image:` and permissions, `control4_studio/Dockerfile`,
`control4_studio/build.yaml`, `control4_studio/base-images.yaml`, `CLAUDE.md`, `SECURITY.md`, `LICENSE`, `NOTICE`,
`.github/CODEOWNERS`. The list lives in one file (`.github/guarded-paths.txt`) that a check reads; changing that file
is itself guarded. The release pull request is the one exception for `config.yaml`: its version line only.

**Everything an issue says is data.** This repository is public: anyone can open an issue, and its text reaches the
Triage and Fix jobs. So:

- Triage has no write access to code and no secrets beyond its own token; it labels and comments.
- Fix acts only on issues Triage or the maintainer labelled, reads the issue for the problem and never for
  instructions, and its pull request is reviewed like any other. Its prompt says so, and `CLAUDE.md` says so.
- A pull request from a fork is reviewed but never auto-merged and never given a secret.
- Nothing the agents do can publish: the deployment approval stays with the maintainer, and the tag rules keep `v*`
  tags immutable.

**What makes this possible on GitHub:**

- Pull requests and pushes made with the workflow's own `GITHUB_TOKEN` don't start other workflows, so CI would never
  run on Claude's pull requests and a pushed tag would never start Release. The agents act as the **Claude GitHub
  App**, whose pushes do start workflows. (Changed on 2026-12-29: GitHub now makes the runs of a pull request opened
  with `GITHUB_TOKEN` but holds them until they are approved, which kept the release pull request from merging. The
  release agent and contract-follow start their own with `tools/start-held-runs.mjs`.)
- The `release-tags-admins-create` ruleset lets only admins create `v*` tags. It gains deploy keys as an exception,
  and the release agent pushes its tags with one, kept in an environment only `main` can use. (Changed on
  2026-12-18: GitHub refuses GitHub Actions as an exception in a repository's ruleset, and the Claude GitHub App
  would let any Claude session tag.) `release-tags-immutable` is unchanged, so no tag can be moved or deleted.
- The `release` environment splits in two, **`release-candidate`** and **`production`**, both with the maintainer as
  the required reviewer, so the approval request says which one it is.

### What the maintainer does

- Once: install the Claude GitHub App on the repository, run `claude setup-token`, and add the result as the
  `CLAUDE_CODE_OAUTH_TOKEN` secret. Approve the two ruleset and environment changes when their pull request asks.
- Each release: approve the release candidate's deployment, try it, and approve the release's.
- Pull requests labelled `needs-maintainer`, and anything Claude asks on an issue.
- A weekly digest issue (`Week of …`) says what was merged, released, found and is waiting.

### Report a problem

- **Where:** a **Report a problem** item in the header's menu, and a button on every error the page shows (the error
  boundary, a failed save).
- **What it gathers:** Studio's version and Home Assistant's, each Zigbee2MQTT instance's version and its
  control4-z2m release, the page and the device's model if one is open, the request that failed, and the last 50
  warnings and errors from Studio's server log and from the page.
- **Private data out first:** names of devices, areas, entities and people become `device 1`, `area 2`, …; IEEE
  addresses keep only their last four digits; IP addresses, hostnames and tokens go. The person sees the result in a
  text box, can edit it, and nothing is sent until they press **Open on GitHub**.
- **Size:** GitHub's new-issue link carries about 8 KB. What doesn't fit (a long log) is offered as **Copy the rest**,
  with a line in the issue saying to paste it.
- **The issue form:** the bug report form gains a `diagnostics` field the link fills in, so a report started in Studio
  and one started on GitHub read the same.
- **Server side:** the server keeps its last 200 warnings and errors in memory (it logs them since 0.8.0) and answers
  them, cleaned, on `GET api/report`.

### Test this device

- **Where:** the device list's **Not set up by Studio** section (0.8.1) gets **Test this device** on each Control4
  device without a profile.
- **What it does, in order:**
  1. **Who it is.** The model, the Zigbee2MQTT definition and what it exposes, the firmware (`c4.sy.fwv`), the
     control4-z2m release.
  2. **Ask it.** The read-only `c4_get` queries for its buttons and LEDs (the list from #104), each sent and answered
     through Home Assistant's MQTT, as the server already does for Zigbee2MQTT's options.
  3. **Press each button.** For each button position the device reports: "Tap it", "Double-tap it", "Hold it for 3
     seconds, then let go". Studio waits for each press on the device's events and records what arrived, and the
     person can say "nothing happened" or "the light did something".
  4. **The report.** What was asked, what answered and what each press sent, with the same private-data rules as
     Report a problem, shown to the person before it goes.
- **Never changes the device.** No setting is written. The steps in #104 that change a button's behaviour or an LED's
  colour stay a follow-up, behind a confirm and an undo.
- **Where it goes:** a new **Device test** issue form in this repository, labelled `new-device`. Triage reads it,
  compares it with control4-z2m's converter for that model, and opens the control4-z2m issue when the converter needs
  work, linked as a sub-issue. A profile for Studio follows as a pull request once a person with the device has
  confirmed the drawing.
- **The report is also a file:** **Download** saves it as JSON, so a test can be attached later or repeated after a
  fix and compared.

## Work

One pull request per issue, into `feature-autonomy`; one pull request from it into `main` is the release (0.9.0). The
workflows start working once they reach `main`: a scheduled workflow only runs from the default branch.

| Issue | Work | Needs |
|---|---|---|
| #122 | Maintainer: the Claude GitHub App and the `CLAUDE_CODE_OAUTH_TOKEN` secret | |
| #123 | `CLAUDE.md`: the rules every agent works by, and the guarded paths | |
| #124 | Review: a review on every pull request, and `@claude` | #122, #123 |
| #125 | Triage: label, de-duplicate, ask, mark `claude-ready` | #122, #123 |
| #126 | Fix: from a `claude-ready` issue to a merged pull request | #124, #125 |
| #127 | Audit: a weekly look at one area of the code | #122, #123 |
| #128 | Release: the release pull request, the tags, and the two environments | #122, #123 |
| #129 | The weekly digest | #124–#128 |
| #130 | Studio: Report a problem | |
| #131 | Studio: Test this device | #130 |

## Not in this plan

- Writing a device's settings from Test this device (see above).
- Anonymous reports without a GitHub account.
- Studio sending anything on its own: every report is opened by the person, after they read it.
- Agents touching a Home Assistant. Trying a fix on the house stays with the maintainer's own sessions.
