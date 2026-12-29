import * as THREE from 'three'
import { rng } from './util.js'

// "Until we meet again", or the nearest everyday goodbye, in 20 languages.
export const GOODBYES = ['until we meet again', 'फिर मिलेंगे', "jusqu'à la prochaine", 'また会う日まで', 'hasta que nos volvamos a ver', '다시 만날 때까지', 'arrivederci', 'আবার দেখা হবে', 'auf Wiedersehen', 'மீண்டும் சந்திப்போம்',
  '后会有期', 'до новой встречи', 'پھر ملیں گے', 'até nos vermos de novo', 'ફરી મળીશું', 'tekrar görüşmek üzere', 'पुन्हा भेटू', 'ਫਿਰ ਮਿਲਾਂਗੇ', 'tot ziens', 'see you again']
const ROW = 72, WIDE = 1024, RADIUS = 2.15

export function makeWords(count) {
  const c = document.createElement('canvas'); c.width = WIDE; c.height = ROW * GOODBYES.length
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = "italic 500 46px 'Cormorant Garamond', Georgia, 'Kohinoor Devanagari', serif"
  const widths = GOODBYES.map((w, i) => { g.fillText(w, 8, ROW * (i + 0.5)); return Math.min(WIDE, g.measureText(w).width + 16) })
  const map = new THREE.CanvasTexture(c); map.anisotropy = 8; map.generateMipmaps = true
  const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1, 24, 1), r = rng(9), row = [], seed = []
  geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv); geo.instanceCount = count
  let used = 0; const lens = Array.from({ length: count }, (_, i) => widths[i % GOODBYES.length] / ROW * 0.24 + 0.3), total = lens.reduce((a, b) => a + b)
  for (let i = 0; i < count; i++) { const k = i % GOODBYES.length; row.push(1 - (k + 1) / GOODBYES.length, widths[k] / WIDE, widths[k] / ROW, (used + lens[i] / 2) / total); used += lens[i]; seed.push(r(), r(), r(), r()) }
  geo.setAttribute('row', new THREE.InstancedBufferAttribute(new Float32Array(row), 4)); geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 4))
  const uniforms = { map: { value: map }, time: { value: 0 }, gather: { value: 0 }, ring: { value: 0 }, leave: { value: 0 }, turns: { value: total / (Math.PI * 2 * RADIUS) } }
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 row, seed; uniform float time, gather, ring, leave, turns; varying vec2 vUv; varying float vA, vRed;
      void main() {
        vUv = vec2(uv.x * row.y, row.x + uv.y / ${GOODBYES.length}.);
        float size = mix(.17 + seed.z * .13, .24, step(.0001, ring)), len = row.z * size;
        // 1. drifting past, each at its own speed, then pulled into the bud
        float pull = smoothstep(seed.w * .45, seed.w * .45 + .55, gather), dir = seed.x > .5 ? 1. : -1.;
        vec3 mid = vec3((fract(seed.y + time * (.035 + seed.z * .05) * dir) - .5) * 9., (fract(row.w * 7.31) - .5) * 5., (seed.w - .5) * 3.);
        float stretch = 1. + 3. * sin(pull * 3.1416);
        vec3 a = mix(mid, vec3(0., .75, 0.), pull * pull) + vec3(position.x * len * stretch, position.y * size, 0.) * (1. - pull * .92);
        // 2. a slow spiral around the flower. The words bend with it.
        float th = -row.w * 6.2832 * turns + time * .32, R = ${RADIUS} + leave * (1.5 + seed.y * 5.), h = (row.w - .5) * 3.3 + .55 + leave * seed.z * 2.5;
        th += -position.x * len * .8 / R; vec3 b = vec3(sin(th) * -R, h + position.y * size * .8, cos(th) * R);
        float on = step(.0001, ring);
        vec3 p = mix(a, mix(vec3(0., .75, 0.), b, smoothstep(0., 1., ring)), on);
        float front = .5 + .5 * cos(th);
        vA = mix((1. - pull) * (.35 + seed.z * .5) * smoothstep(0., .5, time), ring * (1. - leave) * (.08 + .8 * front * front), on); vRed = mix(pull, 0., on);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; varying vec2 vUv; varying float vA, vRed;
      void main() { gl_FragColor = vec4(mix(vec3(1., .86, .86), vec3(1., .2, .3), vRed), texture2D(map, vUv).a * vA); }`,
  }))
  mesh.frustumCulled = false
  return { mesh, uniforms }
}
