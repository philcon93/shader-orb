import { levaStore } from 'leva'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { cleanup, render } from 'vitest-browser-react'
import App from './App'
import { camera, colors, ripples, settings, values } from './shared'
import './style.css'

function resetClock() {
  values.time = 0
  values.flow = 0
}

function resetCamera() {
  camera.position.set(0.9, 0.7, 4.6)
  camera.zoom = 1
  camera.up.set(0, 1, 0)
  camera.lookAt(0, 0, 0)
  camera.updateProjectionMatrix()
}

beforeEach(async () => {
  await page.viewport(1200, 750)
  resetClock()
  resetCamera()
  values.density = 1
  values.swirl = 1
  values.ior = 1.25
  values.ripple = 1
  values.iridescence = 1
  settings.speed = 1
  settings.bloom = 0.25
  colors.outer.set('#0e8c8f')
  colors.inner.set('#ff4f2e')
  colors.core.set('#ffdf9e')
  for (const ripple of ripples) ripple.set(0, 1, 0, -100)
  levaStore.set(
    {
      density: 1,
      swirl: 1,
      speed: 1,
      refraction: 1.25,
      ripple: 1,
      iridescence: 1,
      bloom: 0.25,
      outer: '#0e8c8f',
      inner: '#ff4f2e',
      core: '#ffdf9e',
    },
    false,
  )
})

afterEach(async () => {
  await cleanup()
  resetClock()
  await page.viewport(1200, 750)
})

async function mountApp() {
  const screen = await render(<App />)
  await expect.poll(() => document.querySelectorAll('canvas').length).toBe(2)
  await expect.poll(() => document.querySelector('canvas')?.width ?? 0).toBeGreaterThan(0)
  return screen
}

function stageElement() {
  const stage = document.querySelector('.stage')
  if (!(stage instanceof HTMLElement)) throw new Error('No stage')
  return stage
}

/** Fires one pointer event. Callers must not loop this helper. */
function sendPointer(target: HTMLElement, type: string, clientX: number, clientY: number) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      clientX,
      clientY,
      buttons: type === 'pointerup' ? 0 : 1,
    }),
  )
}

function clickOrb() {
  const stage = stageElement()
  const rect = stage.getBoundingClientRect()
  // The divider sits on the midline, so click the GLSL half of the orb.
  // A live WebGL canvas never settles for Playwright's click, so send one pointerdown.
  sendPointer(stage, 'pointerdown', rect.left + rect.width * 0.35, rect.top + rect.height * 0.5)
}

function rectsDisjoint(a: DOMRect, b: DOMRect) {
  return a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom
}

function insideViewport(rect: DOMRect, width: number, height: number) {
  return rect.left >= 0 && rect.top >= 0 && rect.right <= width && rect.bottom <= height
}

function formatRect(rect: DOMRect) {
  return `left=${rect.left.toFixed(1)} top=${rect.top.toFixed(1)} right=${rect.right.toFixed(1)} bottom=${rect.bottom.toFixed(1)} width=${rect.width.toFixed(1)} height=${rect.height.toFixed(1)}`
}

function controlLooksCollapsed(label: string) {
  const nodes = [...document.querySelectorAll('div, label, span')].filter(
    (node) => node.textContent?.trim() === label,
  )
  const target = nodes.find((node) => node instanceof HTMLElement)
  if (!(target instanceof HTMLElement)) throw new Error(`Missing leva control ${label}`)

  const style = getComputedStyle(target)
  const rect = target.getBoundingClientRect()
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return true
  }
  if (rect.height < 1 || rect.width < 1) return true

  let parent: HTMLElement | null = target.parentElement
  while (parent) {
    const parentStyle = getComputedStyle(parent)
    const parentRect = parent.getBoundingClientRect()
    if (
      (parentStyle.overflow === 'hidden' || parentStyle.overflowY === 'hidden') &&
      parentRect.height < 1
    ) {
      return true
    }
    if (Number(parentStyle.opacity) === 0) return true
    parent = parent.parentElement
  }
  return false
}

it('mounts both canvases', async () => {
  await mountApp()
  const canvases = document.querySelectorAll('canvas')
  expect(canvases).toHaveLength(2)
  expect(canvases[0]).toBeInstanceOf(HTMLCanvasElement)
  expect(canvases[0]!.width).toBeGreaterThan(0)
  expect(canvases[1]!.width).toBeGreaterThan(0)
  expect(document.querySelector('[role="alert"]')).toBeNull()
})

it('shows the GLSL and TSL labels, divider and panel', async () => {
  const screen = await mountApp()
  await expect.element(screen.getByRole('button', { name: /GLSL/ })).toBeVisible()
  await expect.element(screen.getByRole('button', { name: /TSL/ })).toBeVisible()
  await expect.element(screen.getByRole('slider', { name: 'Share of the screen showing GLSL' })).toBeVisible()
  await expect.element(screen.getByText('Orb', { exact: true })).toBeVisible()
})

it('lets the controls change the shared settings', async () => {
  await mountApp()
  levaStore.set({ density: 2.2, refraction: 1.6, bloom: 0.1, outer: '#112233' }, true)
  await expect.poll(() => values.density, { timeout: 10_000 }).toBe(2.2)
  await expect.poll(() => values.ior, { timeout: 10_000 }).toBe(1.6)
  await expect.poll(() => settings.bloom, { timeout: 10_000 }).toBe(0.1)
  await expect.poll(() => colors.outer.getHexString(), { timeout: 10_000 }).toBe('112233')
})

it('moves the divider with the GLSL and TSL buttons and arrow keys', async () => {
  const screen = await mountApp()
  const slider = screen.getByRole('slider', { name: 'Share of the screen showing GLSL' })
  await expect.element(slider).toHaveAttribute('aria-valuenow', '50')

  const glsl = screen.getByRole('button', { name: /GLSL/ })
  const glslButton = glsl.element()
  if (!(glslButton instanceof HTMLElement)) throw new Error('Missing GLSL button')
  glslButton.click()
  await expect.element(slider).toHaveAttribute('aria-valuenow', '100')
  await expect.element(glsl).toHaveAttribute('aria-pressed', 'true')

  glslButton.click()
  await expect.element(slider).toHaveAttribute('aria-valuenow', '50')

  const divider = slider.element()
  if (!(divider instanceof HTMLElement)) throw new Error('Missing divider')
  divider.focus()
  divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  await expect.element(slider).toHaveAttribute('aria-valuenow', '52')
})

it('stores a ripple when the orb is clicked', async () => {
  await mountApp()
  clickOrb()
  await expect.poll(() => ripples.some((ripple) => ripple.w > -100)).toBe(true)
})

it('keeps both canvases mounted at phone width', async () => {
  await page.viewport(390, 844)
  const screen = await mountApp()
  await expect.poll(() => document.querySelector('canvas')?.clientWidth ?? 0).toBeGreaterThan(300)
  await expect.element(screen.getByRole('button', { name: /GLSL/ })).toBeVisible()
  await expect.element(screen.getByRole('button', { name: /TSL/ })).toBeVisible()
})

it('keeps the phone labels off the divider handle', async () => {
  await page.viewport(390, 844)
  await mountApp()
  const left = document.querySelector('.label.left')
  const right = document.querySelector('.label.right')
  const handle = document.querySelector('.divider')
  if (!(left instanceof HTMLElement) || !(right instanceof HTMLElement) || !(handle instanceof HTMLElement)) {
    throw new Error('Missing labels or divider')
  }
  expect(rectsDisjoint(left.getBoundingClientRect(), right.getBoundingClientRect())).toBe(true)
  expect(rectsDisjoint(left.getBoundingClientRect(), handle.getBoundingClientRect())).toBe(true)
  expect(rectsDisjoint(right.getBoundingClientRect(), handle.getBoundingClientRect())).toBe(true)
})

it('keeps the default orbit camera and stage touch action', async () => {
  await mountApp()
  const stage = stageElement()
  expect(getComputedStyle(stage).touchAction).toBe('none')
  // Auto-rotate can nudge the camera after the first frames, so allow a small drift.
  expect(camera.position.distanceTo({ x: 0.9, y: 0.7, z: 4.6 })).toBeLessThan(1.2)
})

it('stores a ripple from a single hover pointermove', async () => {
  await mountApp()
  // lastRippleAt is private module state. afterEach resets values.time to 0, so a
  // leftover stamp can sit in the future and hide a hover. Advance the clock
  // past that stamp, then send one pointermove at the stage centre.
  values.time = Math.max(values.time, 1_000)
  const stage = stageElement()
  const rect = stage.getBoundingClientRect()
  sendPointer(stage, 'pointermove', rect.left + rect.width * 0.5, rect.top + rect.height * 0.5)
  await expect.poll(() => ripples.some((ripple) => ripple.w > -100)).toBe(true)
})

it('orbits the camera from a short drag without requiring a ripple', async () => {
  await mountApp()
  const stage = stageElement()
  const rect = stage.getBoundingClientRect()
  const startX = rect.left + rect.width * 0.35
  const startY = rect.top + rect.height * 0.5
  const before = camera.position.clone()
  sendPointer(stage, 'pointerdown', startX, startY)
  sendPointer(stage, 'pointermove', startX + 40, startY)
  sendPointer(document.documentElement, 'pointerup', startX + 40, startY)
  await expect.poll(() => camera.position.distanceTo(before)).toBeGreaterThan(0.05)
})

it('drags the divider to 25% and jumps with Home and End', async () => {
  const screen = await mountApp()
  const slider = screen.getByRole('slider', { name: 'Share of the screen showing GLSL' })
  const divider = slider.element()
  if (!(divider instanceof HTMLElement)) throw new Error('Missing divider')

  const rect = divider.getBoundingClientRect()
  const startX = rect.left + rect.width / 2
  const startY = rect.top + rect.height / 2
  const targetX = window.innerWidth * 0.25

  divider.setPointerCapture = () => undefined
  sendPointer(divider, 'pointerdown', startX, startY)
  Object.defineProperty(divider, 'hasPointerCapture', { configurable: true, value: () => true })
  sendPointer(divider, 'pointermove', targetX, startY)
  sendPointer(divider, 'pointerup', targetX, startY)

  await expect.poll(() => Number(slider.element().getAttribute('aria-valuenow'))).toBeGreaterThan(20)
  await expect.poll(() => Number(slider.element().getAttribute('aria-valuenow'))).toBeLessThan(30)

  divider.focus()
  divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
  await expect.element(slider).toHaveAttribute('aria-valuenow', '0')
  divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
  await expect.element(slider).toHaveAttribute('aria-valuenow', '100')
})

it('lets the TSL and GLSL labels toggle a full-screen split', async () => {
  const screen = await mountApp()
  const slider = screen.getByRole('slider', { name: 'Share of the screen showing GLSL' })
  const tsl = screen.getByRole('button', { name: /TSL/ })
  const glsl = screen.getByRole('button', { name: /GLSL/ })
  const tslButton = tsl.element()
  const glslButton = glsl.element()
  if (!(tslButton instanceof HTMLElement) || !(glslButton instanceof HTMLElement)) {
    throw new Error('Missing labels')
  }

  tslButton.click()
  await expect.element(slider).toHaveAttribute('aria-valuenow', '0')
  glslButton.click()
  await expect.element(slider).toHaveAttribute('aria-valuenow', '100')
  glslButton.click()
  await expect.element(slider).toHaveAttribute('aria-valuenow', '50')
})

it('follows leva values at the published control ranges', async () => {
  await mountApp()

  levaStore.set({ density: 0, swirl: -3, refraction: 1.01, bloom: 0 }, true)
  await expect.poll(() => values.density, { timeout: 10_000 }).toBe(0)
  await expect.poll(() => values.swirl, { timeout: 10_000 }).toBe(-3)
  await expect.poll(() => values.ior, { timeout: 10_000 }).toBe(1.01)
  await expect.poll(() => settings.bloom, { timeout: 10_000 }).toBe(0)

  levaStore.set({ density: 3, swirl: 3, refraction: 2, bloom: 1.5 }, true)
  await expect.poll(() => values.density, { timeout: 10_000 }).toBe(3)
  await expect.poll(() => values.swirl, { timeout: 10_000 }).toBe(3)
  await expect.poll(() => values.ior, { timeout: 10_000 }).toBe(2)
  await expect.poll(() => settings.bloom, { timeout: 10_000 }).toBe(1.5)
})

it('keeps the phone layout usable at 390x844', async () => {
  await page.viewport(390, 844)
  const screen = await mountApp()

  expect(document.querySelectorAll('canvas')).toHaveLength(2)
  await expect.element(screen.getByRole('button', { name: /GLSL/ })).toBeVisible()
  await expect.element(screen.getByRole('button', { name: /TSL/ })).toBeVisible()
  await expect.element(screen.getByText('Orb', { exact: true })).toBeVisible()

  expect(controlLooksCollapsed('density')).toBe(true)
  expect(controlLooksCollapsed('swirl')).toBe(true)
  expect(controlLooksCollapsed('outer')).toBe(true)

  const left = document.querySelector('.label.left')
  const right = document.querySelector('.label.right')
  const handle = document.querySelector('.divider')
  if (!(left instanceof HTMLElement) || !(right instanceof HTMLElement) || !(handle instanceof HTMLElement)) {
    throw new Error('Missing labels or divider')
  }

  const leftRect = left.getBoundingClientRect()
  const rightRect = right.getBoundingClientRect()
  const handleRect = handle.getBoundingClientRect()

  expect(
    rectsDisjoint(leftRect, rightRect),
    `BUG: phone labels overlap. left ${formatRect(leftRect)}; right ${formatRect(rightRect)}`,
  ).toBe(true)
  expect(
    rectsDisjoint(leftRect, handleRect),
    `BUG: left label overlaps divider. left ${formatRect(leftRect)}; divider ${formatRect(handleRect)}`,
  ).toBe(true)
  expect(
    rectsDisjoint(rightRect, handleRect),
    `BUG: right label overlaps divider. right ${formatRect(rightRect)}; divider ${formatRect(handleRect)}`,
  ).toBe(true)

  expect(insideViewport(leftRect, 390, 844), `BUG: left label outside 390x844: ${formatRect(leftRect)}`).toBe(true)
  expect(insideViewport(rightRect, 390, 844), `BUG: right label outside 390x844: ${formatRect(rightRect)}`).toBe(true)
  expect(insideViewport(handleRect, 390, 844), `BUG: divider outside 390x844: ${formatRect(handleRect)}`).toBe(true)
  expect(handleRect.width, `BUG: divider handle too narrow: ${formatRect(handleRect)}`).toBeGreaterThanOrEqual(24)
})
