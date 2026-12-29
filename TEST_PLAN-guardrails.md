# Guardrails test plan

This plan is for the next engineer. Implement these tests on a branch from
`chore/guardrails`. The app already has a first unit suite and a first browser
suite. Do not change the shaders unless a test proves a real bug.

The current browser suite waits on canvas count and size, then asserts labels,
leva writes, divider keys and a click ripple. Those checks are enough to keep
`pnpm check` honest. The cases below close the remaining gaps around shader
inputs, orbit, ripples and the 390×844 phone layout.

## Readiness signal

Wait until both canvases exist and have a non-zero drawing buffer before
sending input:

```ts
async function mountApp() {
  const screen = await render(<App />)
  await expect.poll(() => document.querySelectorAll('canvas').length).toBe(2)
  await expect.poll(() => document.querySelector('canvas')?.width ?? 0).toBeGreaterThan(0)
  return screen
}
```

Do not treat `values.time > 0` as readiness: the shared clock can tick before
either canvas has drawn. If a later change adds `data-orb-ready`, wait for that
instead and keep the canvas assertions in the mount test itself.

## Unit tests still to add

`src/shared.test.ts` already covers the seeded noise volume, default colours
and the march / ripple / noise constants. Add:

1. `createNoiseTexture()` writes `NOISE_SIZE ** 3` bytes and sets
   `unpackAlignment` to `1`.
2. Ripple slots start at `(0, 1, 0, -100)` so an unused ripple cannot flash on
   the first frame.
3. `src/glsl/shader.ts` and `src/tsl/shader.ts` stay twins: both mention the
   same `STEPS`, `RIPPLES` and `NOISE_SIZE`, and both expose density, swirl,
   refraction, ripple and iridescence.
4. Reduced motion: stub `matchMedia('(prefers-reduced-motion: reduce)')` to
   `{ matches: true }` before importing `shared`, then assert
   `reducedMotion === true`. Restore the stub afterwards so other files keep
   the default.

Keep these as `*.test.ts` files so they stay in the Node unit project.

## Browser tests still to add

`src/App.test.tsx` already mounts the split view, writes leva values, moves the
divider and checks a 390×844 layout. Add:

1. **Orbit defaults.** After `mountApp()`, the shared camera should still sit
   near `(0.9, 0.7, 4.6)` and the stage should keep `touch-action: none`. If
   you export the live `OrbitControls` from `attachInput`, assert
   `enableDamping === true`, `enablePan === false`, `minDistance === 2.2` and
   `maxDistance === 9`.
2. **Hover ripple.** Send one `pointermove` at the stage centre, then poll
   until some ripple `w` is greater than `-100`. Send the event once. Do not
   dispatch from inside `expect.poll`.
3. **Divider drag.** Pointer-down on the slider, move to 25% of
   `window.innerWidth`, pointer-up. Assert `aria-valuenow` is near `25`, and
   that Home / End jump to `0` and `100`.
4. **TSL-only and GLSL-only.** Click **TSL** and assert the slider is `0`.
   Click **GLSL** and assert the slider is `100`. Click the active label again
   and assert the split returns to `50`.
5. **Control ranges.** Write leva values at the published min and max
   (`density` 0 and 3, `swirl` -3 and 3, `refraction` 1.01 and 2, `bloom` 0
   and 1.5) and assert `values` / `settings` follow.

Reset `values.time`, `values.flow`, the leva store and every ripple in
`beforeEach`. Pulse and ripple timing uses `values.time`. A leftover clock
from the previous test can hide a click.

## Phone layout at 390×844

Set the viewport to 390×844 **before** `mountApp()`. Then assert:

- Both canvases stay mounted and the GLSL / TSL labels stay visible.
- The leva panel starts collapsed. The title `Orb` may show; the density,
  swirl and colour controls should not be expanded. Compare
  `getBoundingClientRect()` and computed `display` / `visibility` rather than
  looking for missing DOM, because leva keeps collapsed rows in the tree.
- `.label.left`, `.label.right` and `.divider` do not overlap. Their
  rectangles must be disjoint.
- The labels and the divider handle stay inside the viewport: each
  `getBoundingClientRect()` satisfies `left >= 0`, `top >= 0`,
  `right <= 390` and `bottom <= 844`.
- The divider handle is still wide enough to grab (`width >= 24`).

The current phone test already checks that the two labels and the divider do
not overlap. Keep that assertion and add the collapsed-panel and in-viewport
checks.

## Pointer events

Hover, click and drag tests must send each event once, then assert:

1. Wait until `mountApp()` reports ready.
2. Send a single `pointermove` or `pointerdown` at the stage centre.
3. Poll only the assertion, for example that some ripple `w` is greater than
   `-100`.
4. For a drag that should orbit rather than ripple, send `pointerdown`, one
   `pointermove` about 40 px away, and `pointerup`. Assert the camera moved
   and do not require a new ripple if the drag left the orb.

`sendPointer` should stay a helper that fires one event. It should not loop.

## Repeat script

`package.json` already has `test:repeat`, which defaults to five runs of
`pnpm test`. Point a browser flake check at the browser project when you
touch those tests:

```bash
pnpm test:repeat 5 test:browser
```

The suite must exit non-zero on the first failure. Do not fold
`pnpm screenshots` into this script or into `pnpm check`.

## Screenshots

```bash
pnpm screenshots
```

This reads `scripts/screenshots.config.json` and captures `/` at 1280×800 and
390×844 into `screenshots/` (gitignored). The repo uses `scripts/screenshots.mjs`
because a live WebGL canvas can fail Playwright's full-page capture after a
resize. Check both widths after UI work.
Do not assert exact pixel colours: headless WebGL and a real GPU will not
match, and the nebula animates every frame.

## Out of scope

- Do not add screenshot capture to the Vitest browser project.
- Do not weaken ESLint or Stylelint rules to land a test.
- `pnpm check` should keep running lint, typecheck, tests and build.

## Shared tooling

Author checks, hooks, lint fixtures and lint-guardrail tests live in
[philcon93/dev-config](https://github.com/philcon93/dev-config). This repo
keeps `commit-authors.json` and the orb tests above.
