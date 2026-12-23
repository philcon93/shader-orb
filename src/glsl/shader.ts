import { NOISE_SIZE, RIPPLES, STEPS } from '../shared'

/** The twin of `../tsl/shader.ts`: same functions, same names, same order. */

export const vertexShader = /* glsl */ `
varying vec3 vWorld;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const common = /* glsl */ `
precision highp sampler3D;

uniform sampler3D uNoise;
varying vec3 vWorld;

// Value noise: smooth the lattice fraction, let the texture unit interpolate.
float noise(vec3 p) {
  vec3 cell = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return texture(uNoise, (cell + f + 0.5) / ${NOISE_SIZE}.0).r;
}

// Petrol-blue gradient.
vec3 backdrop(vec3 d) {
  return mix(vec3(0.002, 0.007, 0.011), vec3(0.006, 0.034, 0.042), smoothstep(-0.7, 0.9, d.y));
}

// The backdrop plus one randomly placed star per grid cell.
vec3 sky(vec3 d) {
  vec3 p = d * 26.0;
  vec3 cell = floor(p);
  vec3 spot = vec3(noise(cell), noise(cell + 17.0), noise(cell + 31.0)) * 0.7 + 0.15;
  float star = 1.0 - smoothstep(0.0, 0.1, length(fract(p) - spot));
  float brightness = noise(cell + 47.0);
  return backdrop(d) + vec3(1.0, 0.9, 0.78) * star * star * brightness * brightness * 2.5;
}
`

export const skyFragment = /* glsl */ `
${common}

void main() {
  gl_FragColor = vec4(sky(normalize(vWorld - cameraPosition)), 1.0);
}
`

export const orbFragment = /* glsl */ `
${common}

uniform float uTime;
uniform float uFlow;
uniform float uDensity;
uniform float uSwirl;
uniform float uIor;
uniform float uRipple;
uniform float uIridescence;
uniform vec3 uOuter;
uniform vec3 uInner;
uniform vec3 uCore;
uniform vec4 uRipples[${RIPPLES}];

// Four octaves, each drifting so the detail never looks frozen.
float fbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += noise(p) * amp;
    p = p * 2.03 + vec3(1.7, 9.2, 4.1) + uFlow * 0.08;
    amp *= 0.5;
  }
  return sum;
}

// A rectangular studio light, projected onto the direction sphere.
float softbox(vec3 d, vec3 axis, vec2 size) {
  vec3 side = normalize(cross(axis, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(side, axis);
  float facing = dot(d, axis);
  vec2 q = abs(vec2(dot(d, side), dot(d, up)) / max(facing, 0.001)) - size;
  float edge = max(q.x, q.y);
  return (1.0 - smoothstep(-0.08, 0.08, edge)) * step(0.0, facing);
}

// Bends the surface normal outwards along each expanding ring.
vec3 rippleNormal(vec3 n) {
  vec3 offset = vec3(0.0);
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec3 away = n - uRipples[i].xyz;
    float age = uTime - uRipples[i].w;
    float dist = length(away);
    float ring = dist - age * 0.75;
    float wave = sin(ring * 26.0) * exp(-ring * ring * 26.0) * exp(-age * 1.5);
    offset += away / max(dist, 0.001) * wave;
  }
  return normalize(n + offset * uRipple * 0.28);
}

// rgb = emitted light, a = how much gas is here.
vec4 nebula(vec3 p) {
  float r = length(p);

  // Differential rotation: the middle turns further than the edge.
  float angle = uSwirl * (1.0 - r) * 3.2 + uFlow * 0.12;
  float c = cos(angle);
  float s = sin(angle);
  vec3 q = vec3(c * p.x - s * p.z, p.y * 1.35, s * p.x + c * p.z) * 2.6;

  // Domain warp pulls the clouds into filaments.
  float warp = noise(q * 0.8 + vec3(0.0, uFlow * 0.15, 0.0));
  q += (warp - 0.5) * 2.4;

  float cloud = fbm(q);
  float shell = 1.0 - smoothstep(0.55, 0.98, r);
  float gas = smoothstep(0.44, 0.72, cloud) * shell;

  float heat = clamp(1.15 - r * 1.5 + (warp - 0.5) * 1.3, 0.0, 1.0);
  vec3 col = mix(uOuter, uInner, smoothstep(0.15, 0.65, heat));
  col = mix(col, uCore, smoothstep(0.7, 1.0, heat));
  return vec4(col * (0.5 + heat * 2.2), gas);
}

void main() {
  vec3 rd = normalize(vWorld - cameraPosition);
  vec3 p0 = normalize(vWorld);
  vec3 n = rippleNormal(p0);
  float facing = clamp(dot(n, -rd), 0.0, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 5.0);

  // Refract into the ball. In a unit sphere the chord length is a dot product.
  vec3 dir = refract(rd, n, 1.0 / uIor);
  float chord = max(-2.0 * dot(dir, p0), 0.0);
  float stepSize = chord / ${STEPS}.0;

  // Interleaved gradient noise hides the banding between steps.
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

  vec3 light = vec3(0.0);
  float through = 1.0;
  for (int i = 0; i < ${STEPS}; i++) {
    vec3 p = p0 + dir * (float(i) + jitter) * stepSize;
    vec4 gas = nebula(p);
    float alpha = 1.0 - exp(-gas.a * uDensity * 7.0 * stepSize);
    light += gas.rgb * alpha * through;
    // A small star at the centre, dimmed by whatever is in front of it.
    light += uCore * exp(-dot(p, p) * 60.0) * through * stepSize * 9.0;
    through *= 1.0 - alpha;
  }

  // Leave through the far side and pick up the backdrop.
  vec3 exitPoint = p0 + dir * chord;
  vec3 outDir = refract(dir, -normalize(exitPoint), uIor);
  outDir = dot(outDir, outDir) < 0.001 ? dir : outDir;
  vec3 inside = light + sky(outDir) * through;

  vec3 bounce = reflect(rd, n);
  vec3 studio = backdrop(bounce);
  studio += vec3(1.0, 0.93, 0.84) * softbox(bounce, normalize(vec3(-0.7, 0.75, 0.5)), vec2(0.3, 0.5)) * 9.0;
  studio += vec3(0.5, 0.85, 1.0) * softbox(bounce, normalize(vec3(0.9, -0.25, -0.35)), vec2(0.2, 0.9)) * 4.0;

  // Thin-film colour gathers at the rim.
  vec3 film = 0.5 + 0.5 * cos(6.28318 * (facing * 1.6 + vec3(0.0, 0.33, 0.67)));
  float rim = pow(1.0 - facing, 3.0) * smoothstep(0.0, 0.25, facing);

  vec3 col = mix(inside, studio, fresnel) + film * rim * uIridescence * 0.3;
  gl_FragColor = vec4(col, 1.0);
}
`
