## What and why

<!-- What does this change, and why? Link the issue: "Fixes #123". -->

## How it was tested

<!-- npm run check? The demo (npm run demo)? A real Home Assistant: which devices? -->

- [ ] `npm run check` passes
- [ ] Tried in the demo / on a real Home Assistant (devices: …) / not needed for this change

## Checklist

- [ ] `npm run build` run and `control4_studio/app/` committed with the change
- [ ] Users will notice → version raised in `control4_studio/config.yaml` and `package.json`, and a line in
      `control4_studio/CHANGELOG.md` (`python3 tools/release_info.py` checks them)
- [ ] A new form the editor writes into c4_device inputs is tested in test/c4-device.test.ts first
- [ ] Generated blueprints and packages changed only through their generator; `contract/` only through `npm run sync-contract`; `web/src/kit/` only through the kit's sync tool
- [ ] No names of people or rooms, house names, hostnames, IP addresses or emails in files, commits, screenshots or
      this description
