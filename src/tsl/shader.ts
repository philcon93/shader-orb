import {
  Fn,
  Loop,
  abs,
  cameraPosition,
  clamp,
  cos,
  cross,
  dot,
  exp,
  float,
  floor,
  fract,
  length,
  max,
  mix,
  normalize,
  positionWorld,
  pow,
  reflect,
  refract,
  screenCoordinate,
  select,
  sin,
  smoothstep,
  step,
  texture3D,
  uniform,
  uniformArray,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import type { Node } from 'three/webgpu'
import { NOISE_SIZE, RIPPLES, STEPS, colors, createNoiseTexture, ripples, values } from '../shared'

/** The twin of `../glsl/shader.ts`: same functions, same names, same order. */

type Float = Node<'float'>
type Vec2 = Node<'vec2'>
type Vec3 = Node<'vec3'>
type Vec4 = Node<'vec4'>

/** TSL colour uniforms are vec3 nodes at runtime; the published types disagree. */
function shaderVec3(node: object): Vec3 {
  return node as Vec3
}

function shaderVec4(node: object): Vec4 {
  return node as Vec4
}

export function createShader() {
  const noiseTexture = createNoiseTexture()

  const u = {
    time: uniform(values.time),
    flow: uniform(values.flow),
    density: uniform(values.density),
    swirl: uniform(values.swirl),
    ior: uniform(values.ior),
    ripple: uniform(values.ripple),
    iridescence: uniform(values.iridescence),
  }
  // The types keep colors and vec3s apart; the shader does not.
  const outer = shaderVec3(uniform(colors.outer))
  const inner = shaderVec3(uniform(colors.inner))
  const core = shaderVec3(uniform(colors.core))
  const rippleArray = uniformArray<'vec4'>(ripples, 'vec4')

  // Value noise: smooth the lattice fraction, let the texture unit interpolate.
  const noise = Fn(([p]: [Vec3]) => {
    const cell = floor(p)
    const f = fract(p)
    const smooth = f.mul(f).mul(f.mul(-2).add(3))
    // An explicit level is needed because this is sampled inside a loop.
    return texture3D(noiseTexture, cell.add(smooth).add(0.5).div(NOISE_SIZE), 0).r
  })

  // Petrol-blue gradient.
  const backdrop = Fn(([d]: [Vec3]) =>
    mix(vec3(0.002, 0.007, 0.011), vec3(0.006, 0.034, 0.042), smoothstep(-0.7, 0.9, d.y)),
  )

  // The backdrop plus one randomly placed star per grid cell.
  const sky = Fn(([d]: [Vec3]) => {
    const p = d.mul(26).toVar()
    const cell = floor(p).toVar()
    const spot = vec3(noise(cell), noise(cell.add(17)), noise(cell.add(31))).mul(0.7).add(0.15)
    const star = smoothstep(0, 0.1, length(fract(p).sub(spot))).oneMinus()
    const brightness = noise(cell.add(47))
    const glow = star.mul(star).mul(brightness).mul(brightness).mul(2.5)
    return backdrop(d).add(vec3(1, 0.9, 0.78).mul(glow))
  })

  // Four octaves, each drifting so the detail never looks frozen.
  const fbm = Fn(([start]: [Vec3]) => {
    const p = vec3(start).toVar()
    const sum = float(0).toVar()
    const amp = float(0.5).toVar()
    Loop(4, () => {
      sum.addAssign(noise(p).mul(amp))
      p.assign(p.mul(2.03).add(vec3(1.7, 9.2, 4.1)).add(u.flow.mul(0.08)))
      amp.mulAssign(0.5)
    })
    return sum
  })

  // A rectangular studio light, projected onto the direction sphere.
  const softbox = Fn(([d, axis, size]: [Vec3, Vec3, Vec2]) => {
    const side = normalize(cross(axis, vec3(0, 1, 0)))
    const up = cross(side, axis)
    const facing = dot(d, axis)
    const q = abs(vec2(dot(d, side), dot(d, up)).div(max(facing, 0.001))).sub(size)
    const edge = max(q.x, q.y)
    return float(1).sub(smoothstep(-0.08, 0.08, edge)).mul(step(0, facing))
  })

  // Bends the surface normal outwards along each expanding ring.
  const rippleNormal = Fn(([n]: [Vec3]) => {
    const offset = vec3(0).toVar()
    Loop(RIPPLES, ({ i }) => {
      const ripple = shaderVec4(rippleArray.element(i))
      const away = n.sub(ripple.xyz)
      const age = u.time.sub(ripple.w)
      const dist = length(away)
      const ring = dist.sub(age.mul(0.75))
      const wave = sin(ring.mul(26))
        .mul(exp(ring.mul(ring).mul(-26)))
        .mul(exp(age.mul(-1.5)))
      offset.addAssign(away.div(max(dist, 0.001)).mul(wave))
    })
    return normalize(n.add(offset.mul(u.ripple).mul(0.28)))
  })

  // rgb = emitted light, a = how much gas is here.
  const nebula = Fn(([p]: [Vec3]) => {
    const r = length(p)

    // Differential rotation: the middle turns further than the edge.
    const angle = u.swirl.mul(r.oneMinus()).mul(3.2).add(u.flow.mul(0.12))
    const c = cos(angle)
    const s = sin(angle)
    const q = vec3(c.mul(p.x).sub(s.mul(p.z)), p.y.mul(1.35), s.mul(p.x).add(c.mul(p.z)))
      .mul(2.6)
      .toVar()

    // Domain warp pulls the clouds into filaments.
    const warp = noise(q.mul(0.8).add(vec3(0, u.flow.mul(0.15), 0))).toVar()
    q.addAssign(warp.sub(0.5).mul(2.4))

    const cloud = fbm(q)
    const shell = smoothstep(0.55, 0.98, r).oneMinus()
    const gas = smoothstep(0.44, 0.72, cloud).mul(shell)

    const heat = clamp(float(1.15).sub(r.mul(1.5)).add(warp.sub(0.5).mul(1.3)), 0, 1)
    const warm = mix(outer, inner, smoothstep(0.15, 0.65, heat))
    const col = mix(warm, core, smoothstep(0.7, 1, heat))
    return vec4(col.mul(heat.mul(2.2).add(0.5)), gas)
  })

  const skyFragment = Fn(() => vec4(sky(normalize(positionWorld.sub(cameraPosition))), 1))()

  const orbFragment = Fn(() => {
    const rd = normalize(positionWorld.sub(cameraPosition)).toVar()
    const p0 = normalize(positionWorld).toVar()
    const n = rippleNormal(p0).toVar()
    const facing = clamp(dot(n, rd.negate()), 0, 1).toVar()
    const fresnel = pow(facing.oneMinus(), 5).mul(0.96).add(0.04)

    // Refract into the ball. In a unit sphere the chord length is a dot product.
    const dir = refract(rd, n, float(1).div(u.ior)).toVar()
    const chord = max(dot(dir, p0).mul(-2), 0).toVar()
    const stepSize = chord.div(STEPS).toVar()

    // Interleaved gradient noise hides the banding between steps.
    const jitter = fract(
      fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189),
    ).toVar()

    const light = vec3(0).toVar()
    const through = float(1).toVar()
    Loop(STEPS, ({ i }) => {
      const p = p0.add(dir.mul(float(i).add(jitter)).mul(stepSize)).toVar()
      const gas = nebula(p).toVar()
      const alpha = exp(gas.a.mul(u.density).mul(-7).mul(stepSize)).oneMinus().toVar()
      light.addAssign(gas.rgb.mul(alpha).mul(through))
      // A small star at the centre, dimmed by whatever is in front of it.
      light.addAssign(core.mul(exp(dot(p, p).mul(-60))).mul(through).mul(stepSize).mul(9))
      through.mulAssign(alpha.oneMinus())
    })

    // Leave through the far side and pick up the backdrop.
    const exitPoint = p0.add(dir.mul(chord))
    const bent = refract(dir, normalize(exitPoint).negate(), u.ior).toVar()
    const outDir = select(dot(bent, bent).lessThan(0.001), dir, bent)
    const inside = light.add(sky(outDir).mul(through))

    const bounce = reflect(rd, n).toVar()
    const key = softbox(bounce, normalize(vec3(-0.7, 0.75, 0.5)), vec2(0.3, 0.5))
    const fill = softbox(bounce, normalize(vec3(0.9, -0.25, -0.35)), vec2(0.2, 0.9))
    const studio = backdrop(bounce)
      .add(vec3(1, 0.93, 0.84).mul(key).mul(9))
      .add(vec3(0.5, 0.85, 1).mul(fill).mul(4))

    // Thin-film colour gathers at the rim.
    const film = cos(vec3(0, 0.33, 0.67).add(facing.mul(1.6)).mul(6.28318)).mul(0.5).add(0.5)
    const rim: Float = pow(facing.oneMinus(), 3).mul(smoothstep(0, 0.25, facing))

    const col = mix(inside, studio, fresnel).add(film.mul(rim).mul(u.iridescence).mul(0.3))
    return vec4(col, 1)
  })()

  return { uniforms: u, orbFragment, skyFragment, noiseTexture }
}
