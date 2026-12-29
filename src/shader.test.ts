import { beforeAll, expect, it, vi } from 'vitest'
import glslSource from './glsl/shader.ts?raw'
import tslSource from './tsl/shader.ts?raw'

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

it('keeps the GLSL and TSL shaders as twins', () => {
  for (const token of ['STEPS', 'RIPPLES', 'NOISE_SIZE'] as const) {
    expect(glslSource).toContain(token)
    expect(tslSource).toContain(token)
  }

  for (const input of ['density', 'swirl', 'ripple', 'iridescence'] as const) {
    expect(glslSource.toLowerCase()).toContain(input)
    expect(tslSource.toLowerCase()).toContain(input)
  }

  // Both shaders name the refraction index `ior` / `uIor`.
  expect(glslSource).toMatch(/uIor|ior/)
  expect(tslSource).toMatch(/uIor|ior/)
})
