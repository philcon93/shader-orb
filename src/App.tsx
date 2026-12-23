import { addEffect } from '@react-three/fiber'
import { Leva, useControls } from 'leva'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import GlslScene from './glsl/GlslScene'
import { attachInput, colors, reducedMotion, settings, values } from './shared'
import TslScene from './tsl/TslScene'

function useOrbControls() {
  const orb = useControls({
    density: { value: 1, min: 0, max: 3, step: 0.01 },
    swirl: { value: 1, min: -3, max: 3, step: 0.01 },
    speed: { value: reducedMotion ? 0.15 : 1, min: 0, max: 4, step: 0.01 },
    refraction: { value: 1.25, min: 1.01, max: 2, step: 0.01 },
    ripple: { value: 1, min: 0, max: 3, step: 0.01 },
    iridescence: { value: 1, min: 0, max: 3, step: 0.01 },
    bloom: { value: 0.25, min: 0, max: 1.5, step: 0.01 },
    outer: '#0e8c8f',
    inner: '#ff4f2e',
    core: '#ffdf9e',
  })

  useEffect(() => {
    values.density = orb.density
    values.swirl = orb.swirl
    values.ior = orb.refraction
    values.ripple = orb.ripple
    values.iridescence = orb.iridescence
    settings.speed = orb.speed
    settings.bloom = orb.bloom
    colors.outer.set(orb.outer)
    colors.inner.set(orb.inner)
    colors.core.set(orb.core)
  }, [orb])
}

export default function App() {
  useOrbControls()
  const stage = useRef<HTMLDivElement>(null)
  // Percentage of the width showing GLSL. At 0 or 100 the hidden canvas stops rendering.
  const [split, setSplit] = useState(50)
  const [backend, setBackend] = useState('')

  useEffect(() => {
    const input = attachInput(stage.current!)
    let last = performance.now()
    // Runs once per frame, before either canvas draws.
    const stop = addEffect(() => {
      const now = performance.now()
      input.update((now - last) / 1000)
      last = now
    })
    return () => {
      stop()
      input.dispose()
    }
  }, [])

  const onDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const next = (event.clientX / window.innerWidth) * 100
    setSplit(next < 2 ? 0 : next > 98 ? 100 : next)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const next = {
      ArrowLeft: split - 2,
      ArrowRight: split + 2,
      Home: 0,
      End: 100,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setSplit(Math.min(100, Math.max(0, next)))
  }

  return (
    <main style={{ '--split': `${split}%` } as CSSProperties}>
      <div className="stage" ref={stage}>
        <div className="layer glsl">
          <GlslScene active={split > 0} />
        </div>
        <div className="layer tsl">
          <TslScene active={split < 100} onBackend={setBackend} />
        </div>
      </div>

      <div
        className="divider"
        role="slider"
        tabIndex={0}
        aria-label="Share of the screen showing GLSL"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(split)}
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={onDrag}
        onKeyDown={onKeyDown}
      />

      <button className="label left" aria-pressed={split === 100} onClick={() => setSplit(split === 100 ? 50 : 100)}>
        GLSL
        <small>WebGL 2</small>
      </button>
      <button className="label right" aria-pressed={split === 0} onClick={() => setSplit(split === 0 ? 50 : 0)}>
        TSL
        <small>{backend || 'Starting'}</small>
      </button>

      <Leva collapsed titleBar={{ title: 'Orb', filter: false }} />
    </main>
  )
}
