import { LinearFilter, RedFormat, RepeatWrapping } from 'three'
import { beforeAll, expect, it, vi } from 'vitest'

vi.stubGlobal('window', {
  matchMedia: () => ({ matches: false }),
})

let shared: typeof import('./shared')

beforeAll(async () => {
  shared = await import('./shared')
})

it('builds a seeded 64³ noise volume', () => {
  const first = shared.createNoiseTexture()
  const second = shared.createNoiseTexture()

  expect(first.image.width).toBe(shared.NOISE_SIZE)
  expect(first.image.height).toBe(shared.NOISE_SIZE)
  expect(first.image.depth).toBe(shared.NOISE_SIZE)
  expect(first.format).toBe(RedFormat)
  expect(first.minFilter).toBe(LinearFilter)
  expect(first.magFilter).toBe(LinearFilter)
  expect(first.wrapS).toBe(RepeatWrapping)
  expect(first.wrapT).toBe(RepeatWrapping)
  expect(first.wrapR).toBe(RepeatWrapping)

  const a = first.image.data as Uint8Array
  const b = second.image.data as Uint8Array
  expect(a).toHaveLength(shared.NOISE_SIZE ** 3)
  expect(first.unpackAlignment).toBe(1)
  expect(Array.from(a.slice(0, 16))).toEqual(Array.from(b.slice(0, 16)))

  first.dispose()
  second.dispose()
})

it('starts with the orb defaults both shaders read', () => {
  expect(shared.values.density).toBe(1)
  expect(shared.values.swirl).toBe(1)
  expect(shared.values.ior).toBe(1.25)
  expect(shared.values.ripple).toBe(1)
  expect(shared.values.iridescence).toBe(1)
  expect(shared.settings.speed).toBe(1)
  expect(shared.settings.bloom).toBe(0.25)
  expect(`#${shared.colors.outer.getHexString()}`).toBe('#0e8c8f')
  expect(`#${shared.colors.inner.getHexString()}`).toBe('#ff4f2e')
  expect(`#${shared.colors.core.getHexString()}`).toBe('#ffdf9e')
  expect(shared.ripples).toHaveLength(shared.RIPPLES)
  expect(shared.ripples.every((ripple) => ripple.x === 0 && ripple.y === 1 && ripple.z === 0 && ripple.w === -100)).toBe(
    true,
  )
})

it('keeps the shader constants laptop-friendly', () => {
  expect(shared.STEPS).toBe(44)
  expect(shared.NOISE_SIZE).toBe(64)
  expect(shared.RIPPLES).toBe(8)
  expect(shared.BLOOM_RADIUS).toBe(0.6)
  expect(shared.BLOOM_THRESHOLD).toBe(0.9)
})
