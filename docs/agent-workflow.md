# Agent workflow

Read the [shared agent workflow](https://raw.githubusercontent.com/philcon93/dev-config/main/docs/agent-workflow.md) first. This file holds only what differs in this repo.

## Screenshots

`pnpm screenshots` captures `/` at 1280×800 and 390×844 into `screenshots/` (gitignored), using this repo's own script and `scripts/screenshots.config.json`. It waits until both canvases have a drawing buffer, then takes a viewport screenshot.
