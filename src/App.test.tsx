import { levaStore } from 'leva'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { cleanup, render } from 'vitest-browser-react'
import App from './App'
import { colors, ripples, settings, values } from './shared'
import './style.css'

function resetClock() {
  values.time = 0
  values.flow = 0
}

beforeEach(async () => {
  await page.viewport(1200, 750)
  resetClock()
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

async function clickOrb() {
  const stage = document.querySelector('.stage')
  if (!(stage instanceof HTMLElement)) throw new Error('No stage')
  const rect = stage.getBoundingClientRect()
  // The divider sits on the midline, so click the GLSL half of the orb.
  await page.elementLocator(stage).click({
    force: true,
    position: { x: Math.round(rect.width * 0.35), y: Math.round(rect.height * 0.5) },
  })
}

function rectsDisjoint(a: DOMRect, b: DOMRect) {
  return a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom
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
  await clickOrb()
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
