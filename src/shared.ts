import {
  Color,
  Data3DTexture,
  LinearFilter,
  PerspectiveCamera,
  Ray,
  RedFormat,
  RepeatWrapping,
  Sphere,
  Vector2,
  Raycaster,
  Vector3,
  Vector4,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

/**
 * Everything both renderers read. Each canvas has its own GPU context, but they
 * share one camera, one clock and one set of values, so any visible difference
 * comes from the shader and not from its inputs.
 */

export const STEPS = 44
export const RIPPLES = 8
export const NOISE_SIZE = 64

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Plain numbers, copied into each renderer's uniforms every frame. */
export const values = {
  time: 0, // seconds, drives ripples
  flow: 0, // time scaled by the speed control, drives the gas
  density: 1,
  swirl: 1,
  ior: 1.25,
  ripple: 1,
  iridescence: 1,
}

/** Not shader uniforms: used by the clock and the bloom passes. */
export const settings = { speed: 1, bloom: 0.25 }
export const BLOOM_RADIUS = 0.6
export const BLOOM_THRESHOLD = 0.9

export const colors = {
  outer: new Color('#0e8c8f'),
  inner: new Color('#ff4f2e'),
  core: new Color('#ffdf9e'),
}

/** xyz = where the orb was touched, w = when. */
export const ripples = Array.from({ length: RIPPLES }, () => new Vector4(0, 1, 0, -100))

/** Tiling random volume. The GPU's linear filter turns it into 3D value noise. */
export function createNoiseTexture() {
  const data = new Uint8Array(NOISE_SIZE ** 3)
  let seed = 1337
  for (let i = 0; i < data.length; i++) {
    // mulberry32: seeded, so both canvases get the same volume
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    data[i] = (t ^ (t >>> 14)) & 255
  }
  const texture = new Data3DTexture(data, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE)
  texture.format = RedFormat
  texture.minFilter = texture.magFilter = LinearFilter
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return texture
}

export const camera = new PerspectiveCamera(35, 1, 0.1, 100)
camera.position.set(0.9, 0.7, 4.6)

const orb = new Sphere(new Vector3(), 1)
const raycaster = new Raycaster()
const pointer = new Vector2()
const hit = new Vector3()
let nextRipple = 0

/** Hooks orbiting and ripples up to one element that covers both canvases. */
export function attachInput(element: HTMLElement) {
  const controls = new OrbitControls(camera, element)
  controls.enableDamping = true
  controls.enablePan = false
  controls.minDistance = 2.2
  controls.maxDistance = 9
  controls.autoRotate = !reducedMotion
  controls.autoRotateSpeed = 0.6

  // Ripple throttling belongs to this input attachment, not to the previous mount.
  const lastHit = new Vector3(9, 9, 9)
  let lastRippleAt = -100

  function touchOrb(ray: Ray, force: boolean) {
    if (!ray.intersectSphere(orb, hit)) return
    const tooSoon = values.time - lastRippleAt < 0.22 || hit.distanceTo(lastHit) < 0.25
    if (tooSoon && !force) return
    ripples[nextRipple].set(hit.x, hit.y, hit.z, values.time)
    nextRipple = (nextRipple + 1) % RIPPLES
    lastRippleAt = values.time
    lastHit.copy(hit)
  }

  const onPointer = (event: PointerEvent) => {
    const rect = element.getBoundingClientRect()
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
    )
    raycaster.setFromCamera(pointer, camera)
    touchOrb(raycaster.ray, event.type === 'pointerdown')
  }
  element.addEventListener('pointermove', onPointer)
  element.addEventListener('pointerdown', onPointer)

  const resize = new ResizeObserver(() => {
    camera.aspect = element.clientWidth / Math.max(1, element.clientHeight)
    // Keep the whole orb in view on portrait screens.
    camera.zoom = Math.min(1, camera.aspect)
    camera.updateProjectionMatrix()
  })
  resize.observe(element)

  return {
    update(delta: number) {
      const dt = Math.min(delta, 0.1)
      values.time += dt
      values.flow += dt * settings.speed
      controls.update(dt)
      camera.updateMatrixWorld()
    },
    dispose() {
      controls.dispose()
      resize.disconnect()
      element.removeEventListener('pointermove', onPointer)
      element.removeEventListener('pointerdown', onPointer)
    },
  }
}
