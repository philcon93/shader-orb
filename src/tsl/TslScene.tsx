import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { pass } from 'three/tsl'
import { BackSide, NodeMaterial, RenderPipeline, WebGPURenderer } from 'three/webgpu'
import { BLOOM_RADIUS, BLOOM_THRESHOLD, camera, settings, values } from '../shared'
import { createShader } from './shader'

function Orb() {
  const { orb, sky, shader } = useMemo(() => {
    const shader = createShader()
    const orb = new NodeMaterial()
    orb.fragmentNode = shader.orbFragment
    const sky = new NodeMaterial()
    sky.fragmentNode = shader.skyFragment
    sky.side = BackSide
    sky.depthWrite = false
    return { orb, sky, shader }
  }, [])

  useEffect(
    () => () => {
      orb.dispose()
      sky.dispose()
      shader.noiseTexture.dispose()
    },
    [orb, sky, shader],
  )

  useFrame(() => {
    const u = shader.uniforms
    u.time.value = values.time
    u.flow.value = values.flow
    u.density.value = values.density
    u.swirl.value = values.swirl
    u.ior.value = values.ior
    u.ripple.value = values.ripple
    u.iridescence.value = values.iridescence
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

function webgpuRenderer(gl: object): WebGPURenderer {
  return gl as WebGPURenderer
}

function Effects() {
  const gl = webgpuRenderer(useThree((state) => state.gl))
  const scene = useThree((state) => state.scene)

  const { pipeline, glow } = useMemo(() => {
    const color = pass(scene, camera, { samples: 4 }).getTextureNode('output')
    const glow = bloom(color, 0, BLOOM_RADIUS, BLOOM_THRESHOLD)
    const pipeline = new RenderPipeline(gl, color.add(glow))
    return { pipeline, glow }
  }, [gl, scene])

  useEffect(() => () => pipeline.dispose(), [pipeline])

  // A positive priority takes over rendering from React Three Fiber.
  useFrame(() => {
    // UnrealBloomPass multiplies its strength by 3 internally; BloomNode does not.
    glow.strength.value = settings.bloom * 3
    pipeline.render()
  }, 1)

  return null
}

type Props = { active: boolean; onBackend: (name: string) => void }

export default function TslScene({ active, onBackend }: Props) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={active ? 'always' : 'never'}
      gl={async (props) => {
        const renderer = new WebGPURenderer({
          canvas: props.canvas as HTMLCanvasElement,
          antialias: false,
        })
        await renderer.init()
        // three.js falls back to WebGL 2 when the browser has no WebGPU.
        onBackend('isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2')
        return renderer
      }}
    >
      <Orb />
      <Effects />
    </Canvas>
  )
}
