import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { BackSide, HalfFloatType, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import {
  BLOOM_RADIUS,
  BLOOM_THRESHOLD,
  camera,
  colors,
  createNoiseTexture,
  ripples,
  settings,
  values,
} from '../shared'
import { orbFragment, skyFragment, vertexShader } from './shader'

function Orb() {
  const { orb, sky, noise } = useMemo(() => {
    const noise = createNoiseTexture()
    const uNoise = { value: noise }
    const orb = new ShaderMaterial({
      vertexShader,
      fragmentShader: orbFragment,
      uniforms: {
        uNoise,
        uTime: { value: 0 },
        uFlow: { value: 0 },
        uDensity: { value: 0 },
        uSwirl: { value: 0 },
        uIor: { value: 0 },
        uRipple: { value: 0 },
        uIridescence: { value: 0 },
        uOuter: { value: colors.outer },
        uInner: { value: colors.inner },
        uCore: { value: colors.core },
        uRipples: { value: ripples },
      },
    })
    const sky = new ShaderMaterial({
      vertexShader,
      fragmentShader: skyFragment,
      uniforms: { uNoise },
      side: BackSide,
      depthWrite: false,
    })
    return { orb, sky, noise }
  }, [])

  useEffect(
    () => () => {
      orb.dispose()
      sky.dispose()
      noise.dispose()
    },
    [orb, sky, noise],
  )

  useFrame(() => {
    const u = orb.uniforms
    u.uTime.value = values.time
    u.uFlow.value = values.flow
    u.uDensity.value = values.density
    u.uSwirl.value = values.swirl
    u.uIor.value = values.ior
    u.uRipple.value = values.ripple
    u.uIridescence.value = values.iridescence
  })

  return (
    <>
      <mesh material={orb}>
        <sphereGeometry args={[1, 128, 96]} />
      </mesh>
      <mesh material={sky}>
        <sphereGeometry args={[40, 32, 16]} />
      </mesh>
    </>
  )
}

function Effects() {
  const { gl, scene, size, viewport } = useThree()

  const { composer, bloom } = useMemo(() => {
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 })
    const composer = new EffectComposer(gl, target)
    const bloom = new UnrealBloomPass(new Vector2(1, 1), 0, BLOOM_RADIUS, BLOOM_THRESHOLD)
    composer.addPass(new RenderPass(scene, camera))
    composer.addPass(bloom)
    composer.addPass(new OutputPass())
    return { composer, bloom }
  }, [gl, scene])

  useEffect(() => {
    composer.setPixelRatio(viewport.dpr)
    composer.setSize(size.width, size.height)
  }, [composer, size.width, size.height, viewport.dpr])

  useEffect(
    () => () => {
      composer.passes.forEach((pass) => pass.dispose())
      composer.dispose()
    },
    [composer],
  )

  // A positive priority takes over rendering from React Three Fiber.
  useFrame(() => {
    bloom.strength = settings.bloom
    composer.render()
  }, 1)

  return null
}

export default function GlslScene({ active }: { active: boolean }) {
  return (
    <Canvas dpr={[1, 1.5]} frameloop={active ? 'always' : 'never'} gl={{ antialias: false }}>
      <Orb />
      <Effects />
    </Canvas>
  )
}
