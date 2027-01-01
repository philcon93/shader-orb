import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { cleanup, render } from 'vitest-browser-react'
import './style.css'

let shared: typeof import('./shared')
let App: (typeof import('./App'))['default']

beforeAll(async () => {
  // Disable ambient orbit through the real browser preference before the app reads it.
  await cdp().send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  })
  expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true)
  shared = await import('./shared')
  expect(shared.reducedMotion).toBe(true)
  App = (await import('./App')).default
})

afterAll(async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [] })
})

function resetScene() {
  shared.values.time = 0
  shared.values.flow = 0
  for (const ripple of shared.ripples) ripple.set(0, 1, 0, -100)
  shared.camera.position.set(0.9, 0.7, 4.6)
  shared.camera.zoom = 1
  shared.camera.up.set(0, 1, 0)
  shared.camera.lookAt(0, 0, 0)
  shared.camera.updateProjectionMatrix()
}

beforeEach(async () => {
  await page.viewport(390, 844)
  resetScene()
})

afterEach(async () => {
  await cleanup()
  await page.viewport(1200, 750)
})

async function mountOrb() {
  const before = shared.values.time
  await render(<App />)
  await expect.poll(() => document.querySelectorAll('canvas').length).toBe(2)
  await expect.poll(() => shared.values.time).toBeGreaterThan(before)
  const stage = document.querySelector('.stage')
  if (!(stage instanceof HTMLElement)) throw new Error('Missing stage')
  return stage
}

// Playwright mouse coordinates are in the outer browser viewport, not the test iframe.
// The frame can be scaled in the browser runner; avoid locator hover's stability wait
// while two live WebGL canvases render continuously.
function pointerAt(stage: HTMLElement, x: number, y: number) {
  const rect = stage.getBoundingClientRect()
  let point = { x: rect.left + x, y: rect.top + y }
  let view: Window = window
  while (view.frameElement) {
    const frame = view.frameElement.getBoundingClientRect()
    point = {
      x: frame.left + point.x * frame.width / view.innerWidth,
      y: frame.top + point.y * frame.height / view.innerHeight,
    }
    view = view.parent
  }
  return point
}

it('changes the camera pose only after a real drag with reduced motion', async () => {
  const stage = await mountOrb()
  const { camera, values } = shared
  const before = camera.position.clone()
  const orientation = camera.quaternion.clone()
  const start = values.time

  // At least a few rendered frames must elapse without drift.
  await expect.poll(() => values.time - start, { timeout: 5000 }).toBeGreaterThan(0.2)
  expect(camera.position.distanceTo(before)).toBeLessThan(0.001)
  expect(camera.quaternion.angleTo(orientation)).toBeLessThan(0.001)

  const x = stage.clientWidth * 0.25
  const y = stage.clientHeight * 0.5
  await userEvent.pointer([
    { coords: pointerAt(stage, x, y), keys: '[MouseLeft>]' },
    { coords: pointerAt(stage, x + 40, y) },
    { keys: '[/MouseLeft]' },
  ])

  await expect.poll(() => camera.position.distanceTo(before), { timeout: 5000 }).toBeGreaterThan(0.05)
  expect(camera.quaternion.angleTo(orientation)).toBeGreaterThan(0.01)
  // Orbit changes direction, not the distance from the ball.
  expect(camera.position.length()).toBeCloseTo(before.length(), 3)
})

it('accepts the same hover again after unmount and remount', async () => {
  const hover = async (stage: HTMLElement) => {
    // Move outside the orb first, so a real pointermove occurs even on a remount.
    await userEvent.pointer([
      { coords: pointerAt(stage, 16, 80) },
      { coords: pointerAt(stage, stage.clientWidth / 2 - 24, stage.clientHeight / 2) },
    ])
  }

  const latestRipple = () => Math.max(...shared.ripples.map((ripple) => ripple.w))
  await hover(await mountOrb())
  await expect.poll(latestRipple).toBeGreaterThan(-100)
  const lastStamp = latestRipple()
  await cleanup()

  // An actual remount retains the shared clock and existing ripples. Wait for the
  // cooldown to elapse; the same physical point must be eligible again.
  const remountedStage = await mountOrb()
  await expect.poll(() => shared.values.time - lastStamp, { timeout: 5000 }).toBeGreaterThan(0.22)
  await hover(remountedStage)
  await expect.poll(latestRipple).toBeGreaterThan(lastStamp)
  expect(shared.ripples.some((ripple) => ripple.w === lastStamp)).toBe(true)
})
