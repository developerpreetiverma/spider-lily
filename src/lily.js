import * as THREE from 'three'
import { rng } from './util.js'

const PETAL = 0, THREAD = 1, STEM = 2, LEAF = 3
const FLORETS = 6

// Every corner of every strip only knows who it belongs to. The shader works out where that is.
function strips(detail) {
  const r = rng(5), data = [], index = []
  const strip = (kind, a, b, rows, cols) => {
    const first = data.length / 6, seed = r()
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) data.push(kind, a, b, i / rows, (j / cols) * 2 - 1, seed)
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const q = first + i * (cols + 1) + j; index.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1) }
  }
  for (let f = 0; f < FLORETS; f++) {
    const a = (f / FLORETS) * Math.PI * 2
    for (let p = 0; p < 6; p++) strip(PETAL, a, (p - 2.5) * 0.92, detail, 6)
    for (let p = 0; p < 6; p++) strip(THREAD, a, (p - 2.5) / 2.5, detail, 1)
  }
  strip(STEM, 0, 0, 24, 1)
  for (let l = 0; l < 7; l++) strip(LEAF, (l / 7) * Math.PI * 2 + 0.4, 0.75 + r() * 0.4, detail, 4)
  const g = new THREE.InstancedBufferGeometry(), all = new THREE.InterleavedBuffer(new Float32Array(data), 6)
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(all, 3, 0)) // kind, floret, petal
  g.setAttribute('where', new THREE.InterleavedBufferAttribute(all, 3, 3)) // along, across, seed
  return g.setIndex(index)
}

const vertexShader = /* glsl */ `
  attribute vec3 where; attribute vec4 place; attribute vec2 own;
  uniform float time, bloom, threads, leaves, water, mirror, spread;
  varying vec3 vWhere; varying float vKind, vLight, vShow, vDepth;

  vec3 path(float kind, float a, float b, float s, float open) {
    vec3 outward = vec3(cos(a), 0., sin(a));
    if (kind == ${STEM}.) return vec3(sin(s * 2.6) * .07 * s, -s * place.w, 0.);
    if (kind == ${LEAF}.) { // long straps that arch over
      float h = b * 1.9 * leaves; return vec3(0., -place.w, 0.) + outward * (s * s * 1.15 + s * .1) * leaves * b + vec3(0., (s - s * s * .42) * h * 1.35, 0.);
    }
    // each small flower leans out from the top of the stem
    float lean = mix(1.42, .1, open);
    vec3 axis = outward * cos(lean) + vec3(0., sin(lean), 0.), top = -outward * sin(lean) + vec3(0., cos(lean), 0.), side = cross(axis, top);
    if (kind == ${THREAD}.) {
      vec3 d = normalize(axis + side * b * .62); float n = s * threads, far = 1. + .16 * sin(a * 5. + b * 9.); // out, then up
      return axis * .1 + far * (d * sin(n * 1.45) * 1.55 + vec3(0., (1. - cos(n * 1.75)) * .95 - n * .22, 0.));
    }
    // petals: the angle keeps growing along the petal, so the tip rolls back on itself
    float odd = fract(sin(a * 91.7 + b * 47.3) * 437.5) - .5; b += odd * .5; // no two petals are the same
    vec3 d = cos(b) * top + sin(b) * side; vec2 p = vec2(0.);
    for (int i = 0; i < 12; i++) { float q = s * (float(i) + .5) / 12., bend = open * (.12 + odd * .3 + (4.9 + odd * 1.6) * pow(q, 1.9)) + (1. - open) * .1; p += vec2(cos(bend), sin(bend)) * s / 12.; }
    float grown = .5 + (1.1 + odd * .5) * open;
    return axis * p.x * grown + d * p.y * grown;
  }
  void main() {
    float kind = position.x, s = where.x, u = where.y, wake = clamp((spread - own.x) * 3., 0., 1.);
    float open = smoothstep(0., 1., clamp(bloom * 1.35 - position.y * .055, 0., 1.)) * mix(1., wake, step(.001, own.x));
    vec3 here = path(kind, position.y, position.z, s, open), next = path(kind, position.y, position.z, s + .02, open), along = normalize(next - here + 1e-5);
    float light = 1.;
    if (kind == ${PETAL}. || kind == ${LEAF}.) {
      vec3 outward = vec3(cos(position.y), 0., sin(position.y));
      vec3 wide = normalize(cross(along, kind == ${LEAF}. ? outward + vec3(0., .2, 0.) : normalize(here + vec3(.01, .35, .02)))), face = cross(wide, along);
      float w = kind == ${PETAL}. ? 0.062 * pow(sin(3.1416 * pow(s, .8)), .75) : .06 * sqrt(max(0., 1. - s)) * leaves;
      here += wide * u * w + face * (u * u * .05 + sin(s * 34. + where.z * 40.) * u * u * .035 * s) * w * 9. * step(kind, .5);
      light = .45 + .55 * abs(face.z);
    }
    here.xz += vec2(sin(time * .7 + own.y * 6.), cos(time * .6 + own.y * 9.)) * .035 * (here.y + place.w) * .4; // a little wind
    vec3 world = here * vec3(own.x > 0. ? .8 : 1.) + place.xyz;
    if (mirror > .5) { world.y = 2. * water - world.y; world.x += sin(world.y * 13. + time * 1.6) * .035 * (water - world.y); }
    vec4 eye = modelViewMatrix * vec4(world, 1.);
    if (kind == ${THREAD}. || kind == ${STEM}.) { // thin lines always face the camera
      vec3 way = (modelViewMatrix * vec4(along * vec3(1., 1. - 2. * mirror, 1.), 0.)).xyz; vec2 n = normalize(vec2(-way.y, way.x) + 1e-5);
      eye.xy += n * u * (kind == ${THREAD}. ? .0075 + .016 * smoothstep(.965, .975, s) * smoothstep(1.001, .99, s) : .034);
    }
    vWhere = where; vKind = kind; vLight = light; vDepth = -eye.z; vShow = mix(1., wake, step(.001, own.x));
    gl_Position = projectionMatrix * eye;
  }`

const fragmentShader = /* glsl */ `
  uniform float time, bloom, threads, leaves, mirror, red, glow, shown;
  varying vec3 vWhere; varying float vKind, vLight, vShow, vDepth;
  void main() {
    float s = vWhere.x, u = vWhere.y, a; vec3 c;
    if (vKind < .5) { // fibres and a bright rim
      float fibre = pow(.5 + .5 * sin(u * 23. + sin(s * 7. + vWhere.z * 9.) * 1.6), 3.), rim = smoothstep(.72, 1., abs(u));
      c = mix(vec3(.75, .02, .09), vec3(1., .3, .38), s * .8 + rim * .4); a = (.1 + fibre * .26 + rim * .5 + .2 * smoothstep(.75, 1., s)) * smoothstep(-.05, .3, s) * vLight * red;
      c = mix(vec3(.42, .3, .36), c, clamp(red * 1.2, 0., 1.));
    } else if (vKind < 1.5) { float tip = smoothstep(.965, .975, s); c = mix(vec3(1., .16, .24), vec3(1., .82, .55), tip); a = (.42 + tip * .4) * step(.01, threads) * red; }
    else if (vKind < 2.5) { float round = sqrt(max(0., 1. - u * u)); c = mix(vec3(.03, .2, .14), vec3(.2, .62, .43), round * round); a = (.2 + .42 * round) * smoothstep(1.05, .6, s); }
    else { float vein = exp(-u * u * 18.); c = mix(vec3(.08, .5, .32), vec3(.55, 1., .74), vein * .6 + s * .3); a = (.16 + vein * .4 + smoothstep(.7, 1., abs(u)) * .3) * vLight * smoothstep(0., .1, leaves) * smoothstep(-.1, .35, s); }
    float far = exp(-max(0., vDepth - 9.) * .085);
    gl_FragColor = vec4(c * a * glow * shown * vShow * far * mix(1., .3, mirror), 1.);
  }`

// One flower, or a whole field of them. "mirror" draws the same thing again upside down in the water.
export function makeLilies(places, detail, uniforms, mirror) {
  const g = strips(detail)
  g.instanceCount = places.length
  g.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(places.flatMap((p) => p.slice(0, 4))), 4))
  g.setAttribute('own', new THREE.InstancedBufferAttribute(new Float32Array(places.flatMap((p) => p.slice(4))), 2))
  const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...uniforms, mirror: { value: mirror ? 1 : 0 } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, side: THREE.DoubleSide })
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false
  return mesh
}

// Where the other lilies stand: thicker towards the back, with a gap around ours.
export function field(count, water) {
  const r = rng(21), out = []
  while (out.length < count) {
    const z = -0.6 - r() * 15, x = (r() * 2 - 1) * (3.2 - z * 0.6), stem = 0.8 + r() * 1.3
    if (Math.abs(x) < 1.1 + z * 0.03) continue
    out.push([x, water + stem * 0.8, z, stem, 0.08 + (Math.hypot(x, z) / 18) * 0.6 + r() * 0.12, r()])
  }
  return out
}
