# Agent instructions

Agent verification: [docs/agent-workflow.md](docs/agent-workflow.md).

Shared lint configs, commit-author checks, hooks and the reusable CI workflow come from [philcon93/dev-config](https://github.com/philcon93/dev-config). Keep `commit-authors.json` in this repo. Orb screenshots stay in `scripts/screenshots.mjs`.

## Releases

Include a Changesets note in each release-worthy product PR. Docs and test-only changes need no release note. The canonical version is the root `package.json`; Phil merges the generated version PR. GitHub releases run after main CI succeeds. Do not call `changeset publish` or change Vercel deploy-on-main.
