# Shader orb

A glass orb with a nebula churning inside it, written twice: once in GLSL and
once in TSL, the Three.js Shading Language. Both versions render at the same
time, and you drag a divider to compare them.

![The orb, split down the middle: GLSL on the left, TSL on the right](public/preview.png)

## Run it

```sh
pnpm install
pnpm dev
```

```sh
pnpm check           # lint, typecheck, tests and build
pnpm test            # unit and browser tests
pnpm screenshots     # 1280×800 and 390×844
```

Lint configs, the author hook and CI come from [philcon93/dev-config](https://github.com/philcon93/dev-config).

- Drag the divider to compare. Click **GLSL** or **TSL** to see only that one.
- Drag anywhere else to orbit, and scroll to zoom.
- Move over the orb or click it to send ripples across the glass.
- Open the panel at the top right to change density, swirl, refraction, colours
  and bloom.

## How it is made

Built with Vite, React, TypeScript, [React Three Fiber](https://r3f.docs.pmnd.rs),
three.js and [Leva](https://github.com/pmndrs/leva).

The orb is an ordinary sphere mesh. Everything inside it is drawn by the
fragment shader, which does this for each pixel:

1. **Ripple the surface.** Each touch stores a position and a time. The shader
   turns these into expanding rings that tilt the surface normal.
2. **Bend the view ray** into the glass with `refract`.
3. **March through the ball** in 44 steps. Each step samples a cloud made from
   four octaves of 3D noise, warped by more noise and twisted faster towards the
   centre. Colour depends on how close the gas is to the middle.
4. **Bend the ray back out** of the far side to pick up the stars behind.
5. **Add the glass**: two reflected studio lights, stronger at grazing angles,
   and a thin-film tint around the rim.

Bloom and ACES tone mapping are applied afterwards.

Two details keep it fast and clean. The noise is a small 64³ texture, so each
octave costs one texture read. The march also starts at a slightly different
depth for each pixel, which hides banding between steps.

| File | What it holds |
| --- | --- |
| `src/glsl/shader.ts` | The GLSL shader |
| `src/tsl/shader.ts` | The TSL shader |
| `src/glsl/GlslScene.tsx`, `src/tsl/TslScene.tsx` | A canvas, material and bloom for each |
| `src/shared.ts` | The camera, clock, noise, ripples and settings both versions read |
| `src/App.tsx` | The divider and controls |

## GLSL and TSL

GLSL is a shader language that you hand to three.js as a string. TSL is
JavaScript: you call functions that build a graph of nodes, and three.js compiles
that graph to WGSL for WebGPU or GLSL for WebGL 2.

Here is the same noise function in each. First GLSL:

```glsl
float noise(vec3 p) {
  vec3 cell = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return texture(uNoise, (cell + f + 0.5) / 64.0).r;
}
```

Then TSL:

```ts
const noise = Fn(([p]: [Vec3]) => {
  const cell = floor(p)
  const f = fract(p)
  const smooth = f.mul(f).mul(f.mul(-2).add(3))
  return texture3D(noiseTexture, cell.add(smooth).add(0.5).div(NOISE_SIZE), 0).r
})
```

| | GLSL | TSL |
| --- | --- | --- |
| Written as | A string | JavaScript or TypeScript functions |
| Renderer here | `WebGLRenderer` | `WebGPURenderer`, on WebGPU or WebGL 2 |
| Maths | Operators: `a * b + c` | Methods: `a.mul(b).add(c)` |
| Changing a variable | `sum += x` | `sum.addAssign(x)`, after `.toVar()` |
| Loops | `for (...) {}` | `Loop(count, ({ i }) => {})` |
| Uniforms | Declared in the shader and again in JavaScript | One `uniform(value)` |
| Mistakes found | When the shader compiles in the browser | Many by TypeScript, in the editor |
| Bloom | `EffectComposer` and `UnrealBloomPass` | `RenderPipeline` and `bloom()` |

GLSL is easier to read when a shader is mostly maths, and most existing examples
use it. TSL is easier to split up and reuse, and it is the way to target WebGPU
without writing WGSL by hand.

### Do they match?

Very nearly. With time frozen, screenshots of the two differed by an average of
0.2 out of 255 per colour channel.

The shaders matched first time, but the bloom did not: `UnrealBloomPass`
multiplies its strength by 3 internally and `BloomNode` does not.
`TslScene.tsx` makes up the difference.

## License

[MIT](LICENSE)
