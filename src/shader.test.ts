import { beforeAll, expect, it, vi } from 'vitest'

vi.stubGlobal('window', {
  matchMedia: () => ({ matches: false }),
})

let glsl: typeof import('./glsl/shader')
let shared: typeof import('./shared')

beforeAll(async () => {
  shared = await import('./shared')
  glsl = await import('./glsl/shader')
})

it('bakes the shared march, ripple and noise sizes into the GLSL orb', () => {
  expect(glsl.orbFragment).toContain(`uRipples[${shared.RIPPLES}]`)
  expect(glsl.orbFragment).toContain(`i < ${shared.STEPS}`)
  expect(glsl.orbFragment).toContain(`/ ${shared.NOISE_SIZE}.0`)
  expect(glsl.orbFragment).toContain('uniform float uDensity')
  expect(glsl.orbFragment).toContain('uniform float uSwirl')
  expect(glsl.orbFragment).toContain('uniform float uIor')
  expect(glsl.orbFragment).toContain('uniform float uRipple')
  expect(glsl.orbFragment).toContain('uniform float uIridescence')
  expect(glsl.orbFragment).toContain('uniform vec3 uOuter')
  expect(glsl.orbFragment).toContain('uniform vec3 uInner')
  expect(glsl.orbFragment).toContain('uniform vec3 uCore')
})

it('keeps the GLSL sky and vertex shaders wired to world position', () => {
  expect(glsl.vertexShader).toContain('vWorld = world.xyz')
  expect(glsl.skyFragment).toContain('sky(normalize(vWorld - cameraPosition))')
})
