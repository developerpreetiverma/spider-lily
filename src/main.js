import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { field, makeLilies } from './lily.js'
import { makeWords } from './words.js'
import { at, LINES } from './story.js'
import { clamp, mix, rng, smooth } from './util.js'

const $ = (id) => document.getElementById(id), canvas = $('scene'), WATER = -2.05
let renderer
try { renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' }) } catch (e) { $('fallback').hidden = false; throw e }
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; THREE.ColorManagement.enabled = false // colours below are screen colours
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80)
scene.background = new THREE.Color(0x060205)
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }))
composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.55, 0.22)); composer.addPass(new OutputPass())

await document.fonts.load("italic 500 46px 'Cormorant Garamond'")
const time = { value: 0 }, water = { value: WATER }
const own = { time, water, bloom: { value: 0 }, threads: { value: 0 }, leaves: { value: 0 }, red: { value: 1 }, glow: { value: 1 }, spread: { value: 0 }, shown: { value: 0 } }
const rest = { ...own, bloom: { value: 1 }, threads: { value: 1 }, glow: { value: 0.26 }, shown: { value: 1 } }
const ours = [[0, 0.62, 0, 0.62 - WATER, 0, 0.3]], others = field(120, WATER), words = makeWords(34)
for (const mirror of [true, false]) scene.add(makeLilies(others, 20, rest, mirror), makeLilies(ours, 48, own, mirror))
scene.add(words.mesh)

// Sparks that rise from the water
const r = rng(3), dots = new THREE.BufferGeometry(), N = 260
dots.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: N * 3 }, () => r()), 3))
const sparks = new THREE.Points(dots, new THREE.ShaderMaterial({
  uniforms: { time, on: { value: 0 }, green: { value: 0 }, px: { value: 1 } }, transparent: true, depthTest: false, blending: THREE.AdditiveBlending,
  vertexShader: `uniform float time, px; varying float a; void main() { float life = fract(position.x + time * (.03 + position.y * .05)); vec3 p = vec3((position.y - .5) * 13. + sin(time * .5 + position.z * 20.) * .3, ${WATER.toFixed(2)} + life * 5.4, (position.z - .75) * 8.); a = sin(life * 3.1416) * (.3 + .7 * position.z); vec4 e = modelViewMatrix * vec4(p, 1.); gl_PointSize = px * (.02 + position.x * .03) / -e.z; gl_Position = projectionMatrix * e; }`,
  fragmentShader: `uniform float on, green; varying float a; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(vec3(1., .3, .32), vec3(.5, 1., .72), green), (1. - smoothstep(0., 1., d)) * a * on); }`,
})); sparks.frustumCulled = false; scene.add(sparks)

function resize() {
  const w = innerWidth, h = innerHeight, k = Math.min(devicePixelRatio, 2.5)
  renderer.setPixelRatio(k); renderer.setSize(w, h, false); composer.setPixelRatio(k); composer.setSize(w, h)
  camera.aspect = w / h; camera.fov = 34 * Math.max(1, 1.1 / camera.aspect) ** 0.8; camera.updateProjectionMatrix()
  sparks.material.uniforms.px.value = (h * k) / (2 * Math.tan((camera.fov * Math.PI) / 360))
}
addEventListener('resize', resize); resize()

// Words on screen arrive letter by letter
const spans = LINES.map(([id, text]) => { const box = document.createElement('div'); box.ariaLabel = text; box.style.cssText = 'position:absolute;inset:auto 0 0'; box.append(...[...text].map((c) => { const s = document.createElement('span'); s.textContent = c; s.ariaHidden = 'true'; return s })); $(id).append(box); return [...box.children] })

let turn = 0, pushed = 0, grab = null
canvas.addEventListener('pointerdown', (e) => { grab = e.clientX; canvas.setPointerCapture(e.pointerId) })
canvas.addEventListener('pointermove', (e) => { if (grab !== null) { pushed += ((e.clientX - grab) / innerWidth) * 3; grab = e.clientX } })
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { grab = null })

function draw(t) {
  time.value = t; turn = mix(turn, pushed, 0.08)
  // a faint ember stays in the flower after it fades, so you can still see its shape beside the leaves
  own.shown.value = smooth(3.4, 4.6, t); own.bloom.value = at('bloom', t); own.threads.value = at('threads', t)
  own.leaves.value = at('leaves', t); own.red.value = 1 - 0.84 * at('fade', t); own.glow.value = 1 + 0.5 * Math.sin(clamp((t - 4.4) / 2) * Math.PI)
  own.spread.value = at('field', t) * 1.15
  const w = words.uniforms; w.time.value = t; w.gather.value = at('gather', t); w.ring.value = t > 10 ? at('ring', t) : 0; w.leave.value = at('leave', t)
  sparks.material.uniforms.on.value = smooth(5, 9, t); sparks.material.uniforms.green.value = at('leaves', t)
  spans.forEach((letters, i) => { const [, , a, b] = LINES[i]; letters.forEach((s, k) => { s.style.opacity = smooth(a + k * 0.045, a + k * 0.045 + 0.6, t) * (1 - smooth(b, b + 0.7, t)) }) })
  const close = smooth(3.5, 8, t) * (1 - smooth(10, 12.5, t)), far = at('field', t), low = at('leaves', t)
  rest.glow.value = 0.26 + low * 0.2
  const a = Math.sin(t * 0.16) * 0.35 + turn, d = 8.4 - close * 2.6 + far * 1.5 - low * 0.6
  camera.position.set(Math.sin(a) * d, 0.75 + close * 0.35 + far * 1.5 - low * 0.9, Math.cos(a) * d); camera.lookAt(0, 0.35 + close * 0.5 - far * 0.45 - low * 0.15, 0)
  composer.render()
}

let start = performance.now(), held = null
$('replay').addEventListener('click', () => { start = performance.now(); held = null; pushed = 0 })
window.film = { seek(t) { held = t } }
requestAnimationFrame(function loop(now) { draw(held ?? Math.max(0, (now - start) / 1000)); requestAnimationFrame(loop) })
