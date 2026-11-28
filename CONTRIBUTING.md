# Contributing to Control4 Studio

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

- **Security problems:** report them privately, see [SECURITY.md](SECURITY.md). Never in a public issue.
- **Bugs and ideas:** open an issue with the matching template.
- **A Control4 device in Zigbee2MQTT** (pairing, LEDs, buttons, the c4_device blueprint's behaviour) belongs to
  [control4-z2m](https://github.com/home-controls/control4-z2m).

## How changes reach `main`

1. Branch from `main` (`fix-…`, `feature-…`, `docs-…`), or fork the repository.
2. Open a pull request against `main`. Fill in the template, especially **how you tested it**.
3. CI has to pass: lint, types, tests and the committed build; the version, workflow and privacy checks; the add-on
   linter; and the image for both architectures, which must start.
4. The maintainer reviews it and merges it.

Pull requests from forks run CI on GitHub's own runners, and only after the maintainer approves the run.

## Building and testing

Node 22 or later.

```sh
npm ci --ignore-scripts
npm run check        # lint, typecheck, tests, build
npm run demo         # build, then serve the demo house on http://127.0.0.1:8099
npm run dev          # the page with hot reload (http://localhost:5173), against npm run demo
```

The README says where things are. Three rules keep the repository honest:

- `control4_studio/app/` is the build, committed so Home Assistant needs no Node build tools: run `npm run build` and
  commit it with your change. CI fails when it is stale.
- `blueprints/c4_device.yaml` is control4-z2m's blueprint; change it only with `npm run sync-blueprint -- <tag>`.
  `web/src/kit/` is the Home Controls UI kit; change it in its own repository and sync it.
- A new form the editor writes into c4_device inputs gets a test in control4-z2m first, next to the rule that reads it.

## Commits and privacy

One logical change per commit; the subject says what changed, the body why and how it was checked. Nothing personal
anywhere: no names of people or rooms, house names, hostnames, IP addresses or emails, in code, fixtures, screenshots,
commit messages or pull requests. `node tools/privacy-check.mjs` checks the files (CI checks the commits too).

## Releases

See [docs/RELEASING.md](docs/RELEASING.md).
