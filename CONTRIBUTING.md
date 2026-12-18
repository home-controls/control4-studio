# Contributing to Control4 Studio

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

- **Security problems:** report them privately, see [SECURITY.md](SECURITY.md). Never in a public issue.
- **Bugs and ideas:** open an issue with the matching template.
- **Which repository?** If a device won't pair, shows the wrong state in Zigbee2MQTT, or its buttons send the
  wrong thing, that's [control4-z2m](https://github.com/home-controls/control4-z2m). If a blueprint, a package or
  Studio does the wrong thing with what the device sends, that's here.

## How changes reach `main`

1. Branch from `main` (`fix-…`, `feature-…`, `docs-…`), or fork the repository.
2. Open a pull request against `main`. Fill in the template, especially **how you tested it**.
3. CI has to pass, every check the `main` ruleset requires: `Node: lint, types, tests, build` (Biome, `tsc`, the
   tests, and the committed build is this build), `Browser: the page opens and saves` (the smoke test: the page in
   headless Chrome, against the demo house), `Add-on: lint, base images`, `Image (amd64)` and `Image (aarch64)`
   (the image builds and starts), and `Repository: version, lint, workflows, privacy` (the version files, Ruff,
   zizmor, the privacy check). [docs/CODE_STYLE.md](docs/CODE_STYLE.md) has the rules and how to run each check.
4. Claude reviews it ([claude-review.yml](.github/workflows/claude-review.yml)): comments on the lines that need
   them, and a review that approves or asks for changes. A pull request into `main` from Claude or the maintainer
   that Claude approves merges on its own once CI passes (auto-merge, squash), unless it changes a
   [guarded path](.github/guarded-paths.txt): then it is labelled `needs-maintainer` and waits. Everything else, and
   every pull request from a fork, the maintainer reviews and merges.

Pull requests from forks run CI on GitHub's own runners, and only after the maintainer approves the run. Claude
doesn't review them: a fork's run has no secrets.

An issue labelled `claude-ready` Claude fixes itself ([claude-fix.yml](.github/workflows/claude-fix.yml)): a branch
`claude/fix-<n>`, a test that fails without the fix, and a pull request that goes through the same CI and review. When
the review asks for changes Claude takes another round, three at most; then it waits for the maintainer.

## Building and testing

Node 22 or later (one by-hand tool, `tools/c4-scenarios.mjs`, needs 22.18 or later).

```sh
npm ci --ignore-scripts
npm run check        # lint, typecheck, tests, build
npm run smoke        # build, then open the page in a headless browser and use it (needs Chrome or Edge)
npm run format       # Biome: format, sort imports and apply its safe fixes
npm run demo         # build, then serve the demo house on http://127.0.0.1:8099
npm run dev          # the page with hot reload (http://localhost:5173), against npm run demo
npm run screenshots  # retake the README's screenshots from the demo house (needs Chrome or Edge)
```

The README says where things are, and [docs/CODE_STYLE.md](docs/CODE_STYLE.md) how code is written and checked.
A few rules keep the repository honest:

- **Commit the build.** `control4_studio/app/` is what Home Assistant runs, committed so it needs no Node tools. Run
  `npm run build` and commit it with your change; CI fails if it's stale.
- **Change generators, not generated files.** Generated files say so at the top. Edit the generator and rerun it:
  - `blueprints/c4_device.yaml` comes from `tools/gen-c4-device.mjs`.
  - `blueprints/c4_remote.yaml` comes from `tools/gen-c4-remote.mjs`.
  - The other SR250, SR260 and keypad-LED blueprints are ported from the ZHA originals in `tools/zha-blueprints/` by
    `tools/port-zha-blueprints.mjs`.
  - `blueprints/c4_sr260_screen.yaml` is written by hand.

  Tests fail if a generated file doesn't match its generator.
- **Don't edit copies from elsewhere.** `contract/control4-z2m.json` comes from control4-z2m: update it with
  `npm run sync-contract -- <tag>`. `web/src/kit/` comes from the Home Controls UI kit: change it there and sync it.
- **Give what you add to the page a step in the smoke test.** The tests run in Node and never draw the page.
  `npm run smoke` does: it opens the demo house in a headless browser, uses it, and fails on a console error, an
  uncaught exception, a failed request or a part of the page that isn't drawn. The steps are a list in
  `tools/smoke.mjs`.
- **A rule the drawing copies gets a row.** The drawings' LEDs follow copies of the blueprints' rules
  (`src/model/led-preview.ts` for `c4_device`, `src/model/alert-preview.ts` for the LED alerts). Each rule copied
  has a row in `test/led-preview.test.ts` or `test/alert-preview.test.ts`, which renders the blueprint for the same
  case and compares. Add the row with the rule.
- **Retake the screenshots when the page changes.** The README shows the page in `docs/images/`. If your change
  shows there, run `npm run screenshots` and commit the new images with it. The demo house stands still for them, so
  two takes on one machine give the same images: an image that changes shows a change to the page.
- **Test new editor forms first.** Anything new the editor writes into `c4_device`'s inputs gets a test in
  `test/c4-device.test.ts` first, next to the rule that reads it.

### When you need something new from control4-z2m

A blueprint can only use what control4-z2m's contract promises: its models, events and `/set` keys. If you need
something it doesn't have yet, add it in control4-z2m, then run `npm run sync-contract -- <ref>` here (its branch is
fine while its pull request is open) and change the blueprint. The two pull requests can merge in either order: the
contract-follow workflow opens a pull request afterwards that moves the pin to control4-z2m's `main` or release.
[docs/blueprints.md](docs/blueprints.md) walks through it.

## Commits and privacy

One logical change per commit; the subject says what changed, the body why and how it was checked. Nothing personal
anywhere: no names of people or rooms, house names, hostnames, IP addresses or emails, in code, fixtures, screenshots,
commit messages or pull requests. `node tools/privacy-check.mjs` checks the files (CI checks the commits too).

## Releases

See [docs/RELEASING.md](docs/RELEASING.md).
