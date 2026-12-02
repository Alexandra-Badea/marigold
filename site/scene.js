// The two 3D scenes on the page, drawn with gl.js.
// The opening: a marigold-glazed stoneware cup on its saucer, a heart in the latte, steam, and beans
// drifting round it. The scroll moves the camera through four moments: the cup, the beans, the pour
// (from above, the milk drawing the heart), and the cup ready to drink.
// Order ahead: a takeaway cup with the order written on its sleeve, which turns when the order changes.
import { Renderer, mat, lathe, tube, bean, quad, disc, linear, lerp, clamp, smooth, add, scale, norm, cross, sub } from './gl.js'

// ---------- The cup and saucer, turned on a lathe ----------
const wallR = (t) => 2.35 + 2.1 * (1 - Math.pow(1 - t, 2.4))
const wallY = (t) => 0.38 + t * 6.92
const RIM = wallY(1)
const COFFEE_Y = 6.8
const COFFEE_R = wallR((COFFEE_Y - 0.38) / 6.92) - 0.31
function cupProfiles() {
  const outer = [[0, 0.24], [1.7, 0.24], [1.8, 0.08], [1.92, 0], [2.18, 0], [2.3, 0.14], [2.35, 0.38]]
  for (let i = 1; i <= 44; i++) outer.push([wallR(i / 44), wallY(i / 44)])
  const rr = 0.15, cx = wallR(1) - rr
  for (let i = 1; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); outer.push([cx + rr * Math.cos(a), RIM + rr * Math.sin(a)]) }
  const inner = [[cx, RIM + rr]]
  for (let i = 1; i <= 8; i++) { const a = Math.PI / 2 + (i / 8) * (Math.PI / 2); inner.push([cx + rr * Math.cos(a), RIM + rr * Math.sin(a)]) }
  for (let i = 43; i >= 3; i--) inner.push([wallR(i / 44) - 0.3, wallY(i / 44)])
  inner.push([1.7, 0.84], [0.9, 0.8], [0, 0.8])
  return { outer, inner }
}
const SAUCER = [[0, 0.12], [2.3, 0.12], [2.42, 0.03], [2.52, 0], [2.78, 0], [2.88, 0.12], [3.6, 0.28], [4.8, 0.5], [6.2, 0.76], [6.95, 0.9], [7.2, 0.98], [7.29, 1.06], [7.25, 1.14], [7.12, 1.17], [6.9, 1.13], [6.1, 0.99], [4.9, 0.8], [3.7, 0.62], [3.05, 0.53], [2.85, 0.5], [2.6, 0.47], [0, 0.47]]
const SAUCER_TOP = 0.47
const bezier = (p0, p1, p2, p3) => (t) => {
  const u = 1 - t
  return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]).concat(0)
}
const HANDLE = bezier([4.12, 6.1], [7.7, 6.95], [7.0, 1.85], [3.42, 2.75])

// ---------- Colours and light ----------
const GLAZE = linear('#cc6616')
const GLAZE_SAUCER = linear('#c45f14')
const GLAZE_IN = linear('#f0e4d0')
const CLAY = linear('#b88d69')
const SPECK = linear('#3a2416')
const BEAN = linear('#5c331c')
const BG = linear('#140c08')
const base = {
  uClipTop: 1e5, uClipBottom: -1e5, uClayY: -1e5, uLift: 0, uSpeck: 0, uInnerAo: 0, uTex: 0, uWobble: 0,
  uFog: BG, uFogK: 0, uSpeckColor: SPECK, uClay: CLAY, uMapBox: [0, 1, 1, 0],
}

function orbit(target, az, el, dist) {
  return [target[0] + dist * Math.cos(el) * Math.sin(az), target[1] + dist * Math.sin(el), target[2] + dist * Math.cos(el) * Math.cos(az)]
}
// the lights move with the camera, so the cup is always lit like a product photo
function lights(eye, at) {
  const f = norm(sub(at, eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f)
  const dir = (x, y, z) => norm(add(add(scale(r, x), scale(u, y)), scale(f, z)))
  return {
    uL1: dir(-0.7, 0.75, -0.35), uC1: [3.3, 2.95, 2.55],
    uL2: dir(0.85, 0.35, 0.75), uC2: [3.4, 1.85, 0.6],
    uL3: dir(0.6, -0.1, -0.6), uC3: [0.28, 0.32, 0.42],
  }
}
// A screen offset: the projection moved so the cup sits where the layout wants it (x and y from -1 to 1)
const shift = (p, x, y) => { const o = new Float32Array(p); o[8] -= x; o[9] -= y; return o }

// ---------- The opening ----------
// Keyframes for the scroll (s from 0 at the top to 1 at the end of the story)
const KEYS = [
  { s: 0.0, az: -0.42, el: 0.4, dist: 31, ty: 4.3, spin: 0.0 },
  { s: 0.3, az: 0.55, el: 0.14, dist: 37, ty: 4.6, spin: 1.6 },
  { s: 0.6, az: 0.15, el: 1.12, dist: 25, ty: 5.8, spin: 2.4 },
  { s: 0.9, az: -0.75, el: 0.24, dist: 27, ty: 4.4, spin: 3.9 },
  { s: 1.0, az: -0.75, el: 0.24, dist: 27, ty: 4.4, spin: 3.9 },
]
function key(s) {
  let i = 0
  while (i < KEYS.length - 2 && s > KEYS[i + 1].s) i++
  const a = KEYS[i], b = KEYS[i + 1]
  const k = smooth(a.s, b.s, s)
  const o = {}
  for (const n of ['az', 'el', 'dist', 'ty', 'spin']) o[n] = lerp(a[n], b[n], k)
  return o
}
// beans: where each one floats, how fast it turns
const BEANS = Array.from({ length: 20 }, (_, i) => {
  const r = (n) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x) }
  return { a: (i / 20) * Math.PI * 2 + r(1) * 0.6, rad: 8 + r(2) * 6.5, y: -1 + r(3) * 12.5, spin: 0.25 + r(4) * 0.5, tilt: [r(5) * 6, r(6) * 6, r(7) * 6], size: 1.35 + r(8) * 0.6, dir: r(9) > 0.5 ? 1 : -1 }
})

export function heroScene(canvas, { keep = false } = {}) {
  const gl = new Renderer(canvas, { keep })
  const { outer, inner } = cupProfiles()
  const m = {
    outer: gl.mesh(lathe(outer, 120)),
    inner: gl.mesh(lathe(inner, 120)),
    saucer: gl.mesh(lathe(SAUCER, 120)),
    handle: gl.mesh(tube(HANDLE, 48, 24, 0.34, 0.42)),
    coffee: gl.mesh(disc(120)),
    bean: gl.mesh(bean()),
    quad: gl.mesh(quad()),
    stream: gl.mesh(lathe([[0, 0], [0.22, 0], [0.19, 16], [0, 16]], 24)),
  }
  return {
    // t: seconds; s: the story's progress; layout: where the cup sits on screen
    frame(t, s, { width, height, dpr, x = 0, y = 0, zoom = 1 }) {
      gl.size(width, height, dpr)
      gl.clear()
      const k = key(s)
      const at = [0, k.ty, 0]
      const eye = orbit(at, k.az + Math.sin(t * 0.25) * 0.04, k.el + Math.sin(t * 0.21) * 0.015, k.dist / zoom)
      const view = mat.lookAt(eye, at)
      const proj = shift(mat.perspective(0.52, width / height, 1, 200), x, y)
      const u = { ...base, ...lights(eye, at), uView: view, uProj: proj, uEye: eye, uTime: t }
      // the cup turns slowly by itself, and further with the scroll
      const spin = k.spin + t * 0.08
      const cupM = mat.model([0, SAUCER_TOP, 0], [0, spin, 0])
      const glaze = { uColor: GLAZE, uRough: 0.16, uSpec: 1, uSpeck: 0.9, uClayY: 0.36 }
      gl.draw(m.saucer, 'surface', { ...u, ...glaze, uColor: GLAZE_SAUCER, uRough: 0.24, uSpec: 0.6, uClayY: 0.07, uModel: mat.model([0, 0, 0], [0, spin * 0.6, 0]) })
      gl.draw(m.outer, 'surface', { ...u, ...glaze, uModel: cupM })
      gl.draw(m.handle, 'surface', { ...u, ...glaze, uClayY: -1e5, uModel: cupM })
      gl.draw(m.inner, 'surface', { ...u, uColor: GLAZE_IN, uRough: 0.14, uSpec: 1, uSpeck: 0.5, uInnerAo: 1, uRimY: RIM, uModel: cupM })
      // the pour: the old heart melts away while the camera rises, then the milk draws a new one
      const art = s < 0.38 ? 1 : s < 0.46 ? 1 - smooth(0.38, 0.46, s) : smooth(0.49, 0.64, s)
      const pouring = smooth(0.46, 0.49, s) * (1 - smooth(0.64, 0.69, s))
      gl.draw(m.coffee, 'coffee', { ...u, uArt: art, uRipple: pouring, uModel: mat.model([0, SAUCER_TOP + COFFEE_Y, 0], [0, k.az, 0], COFFEE_R) })
      if (pouring > 0) {
        // the stream comes down from above and, at the end, its tail leaves the cup
        const head = 16 * (1 - smooth(0.46, 0.49, s))
        const tail = 16 * smooth(0.64, 0.69, s)
        gl.draw(m.stream, 'surface', { ...u, uColor: linear('#fbf5ea'), uRough: 0.4, uSpec: 0.3, uLift: 0.75, uWobble: 1, uClipBottom: head, uClipTop: 16 - tail, uModel: mat.model([0.15, SAUCER_TOP + COFFEE_Y - 0.1, 0.35], [0, 0, 0]) })
      }
      // in the last moment the cup is seen close up from the side: the beans keep out of its way
      const clear = smooth(0.72, 0.86, s)
      const flat = Math.hypot(eye[0], eye[2]) || 1
      for (const [i, b] of BEANS.entries()) {
        const swirl = s * 2.6 * b.dir
        const a = b.a + t * 0.05 * b.dir + swirl
        const pull = 1 - 0.22 * smooth(0.1, 0.3, s) * (1 - smooth(0.4, 0.55, s))
        const p = [Math.cos(a) * b.rad * pull, b.y + Math.sin(t * 0.6 + i) * 0.35, Math.sin(a) * b.rad * pull]
        const r = [b.tilt[0] + t * b.spin, b.tilt[1] + t * b.spin * 0.7, b.tilt[2]]
        // a bean that comes too close to the camera shrinks away, and they all drift in when the page opens
        const near = smooth(10, 15, Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]))
        const arrive = smooth(0.3 + i * 0.03, 1.5 + i * 0.03, t)
        // a bean between the camera and the cup or its handle shrinks away (front: towards the camera
        // from the cup's middle; side: how far off to one side the camera sees it)
        const front = (p[0] * eye[0] + p[2] * eye[2]) / flat
        const side = Math.abs(p[0] * eye[2] - p[2] * eye[0]) / flat
        const away = 1 - clear * smooth(-1, 2, front) * (1 - smooth(8, 11, side))
        const size = b.size * near * away * (0.4 + 0.6 * arrive)
        if (size < 0.05) continue
        p[1] += (1 - arrive) * 9
        gl.draw(m.bean, 'surface', { ...u, uColor: BEAN, uRough: 0.46, uSpec: 0.55, uFogK: 0.035, uModel: mat.model(p, r, size) })
      }
      // the soft shadow under the saucer, and the cup's on the saucer
      gl.draw(m.quad, 'shadow', { ...u, uAlpha: 0.75, uModel: mat.model([0, SAUCER_TOP + 0.02, 0], [0, 0, 0], 3.3) }, { blend: true })
      gl.draw(m.quad, 'shadow', { ...u, uAlpha: 0.35, uModel: mat.model([0.5, SAUCER_TOP + 0.03, -0.4], [0, 0, 0], 5.6) }, { blend: true })
      gl.draw(m.quad, 'shadow', { ...u, uAlpha: 0.7, uModel: mat.model([0, 0.01, 0], [0, 0, 0], 9.6) }, { blend: true })
      // steam, which fades as the camera looks down into the cup
      const steam = (1 - smooth(0.45, 0.85, k.el)) * 0.75
      if (steam > 0.01) for (const [i, dx] of [-0.9, 0.2, 1.1].entries()) {
        gl.draw(m.quad, 'steam', { ...u, uCenter: [dx, SAUCER_TOP + COFFEE_Y + 0.2, 0.3 * i - 0.3], uSize: [3.2, 10], uSeed: i * 7.3, uAlpha: steam }, { blend: true })
      }
    },
  }
}

// ---------- Order ahead: the takeaway cup ----------
const paperR = (y) => 2.55 + 0.9 * (y / 9)
const PAPER = [[0, 0.06], [2.45, 0.06], [2.55, 0], [2.58, 0.15]].concat(Array.from({ length: 16 }, (_, i) => [paperR(0.4 + (i / 15) * 8.6), 0.4 + (i / 15) * 8.6]), [[3.56, 9.05], [3.62, 9.15], [3.56, 9.27], [3.44, 9.22], [0, 9.22]])
const LID = [[0, 9.62], [2.55, 9.62], [2.7, 9.56], [2.95, 9.5], [3.12, 9.62], [3.22, 9.86], [3.36, 9.92], [3.52, 9.86], [3.66, 9.62], [3.72, 9.38], [3.72, 9.2], [3.64, 9.12], [3.5, 9.16], [0, 9.16]]
const SLEEVE = Array.from({ length: 12 }, (_, i) => { const y = 2.7 + (i / 11) * 3.7; return [paperR(y) + 0.07, y] })

export function cupScene(canvas, { keep = false } = {}) {
  const gl = new Renderer(canvas, { keep })
  const m = {
    paper: gl.mesh(lathe(PAPER, 96)),
    lid: gl.mesh(lathe(LID, 96)),
    sleeve: gl.mesh(lathe(SLEEVE, 96)),
    quad: gl.mesh(quad()),
  }
  const art = document.createElement('canvas')
  art.width = 1024
  art.height = 256
  const tex = gl.texture(art)
  // turns already made (so a new one starts from wherever the cup is), and when the last one began
  let turned = 0
  let turnFrom = -10
  const draw = (drink, milk) => {
    const c = art.getContext('2d')
    c.fillStyle = '#e8892b'
    c.fillRect(0, 0, 1024, 256)
    // paper fibres
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(90,40,0,${Math.random() * 0.06})`; c.fillRect(Math.random() * 1024, Math.random() * 256, 1 + Math.random() * 3, 1) }
    c.fillStyle = '#2a1a10'
    c.fillRect(0, 0, 1024, 10)
    c.fillRect(0, 246, 1024, 10)
    for (const x0 of [0, 512]) {
      c.save()
      c.translate(x0 + 256, 0)
      c.textAlign = 'center'
      c.fillStyle = '#2a1a10'
      c.font = '800 58px "Marigold Display", Georgia, serif'
      c.fillText('Marigold', 0, 104)
      c.font = '600 30px "Bricolage Grotesque Variable", system-ui, sans-serif'
      c.fillStyle = '#fffaf2'
      c.fillText(drink.toUpperCase(), 0, 160)
      c.font = '500 24px "Bricolage Grotesque Variable", system-ui, sans-serif'
      c.fillStyle = 'rgba(42,26,16,.75)'
      c.fillText(milk, 0, 200)
      c.restore()
    }
    gl.update(tex, art)
  }
  return {
    // the order on the sleeve; turn(t) gives the cup a full turn starting at t, to show it
    label(drink, milk) { draw(drink, milk) },
    turn(t) { turned += smooth(0, 1.1, t - turnFrom) * Math.PI * 2; turnFrom = t },
    frame(t, { width, height, dpr }) {
      gl.size(width, height, dpr)
      gl.clear()
      const at = [0, 4.9, 0]
      const eye = orbit(at, 0, 0.2, 25)
      const view = mat.lookAt(eye, at)
      const proj = mat.perspective(0.55, width / height, 1, 100)
      const u = { ...base, ...lights(eye, at), uView: view, uProj: proj, uEye: eye, uTime: t }
      // a full turn when the order changes, then a slow sway
      const turn = smooth(0, 1.1, t - turnFrom)
      const spin = -0.5 + Math.sin(t * 0.5) * 0.35 + turned + turn * Math.PI * 2
      const M = mat.model([0, 0, 0], [0, spin, 0])
      gl.draw(m.paper, 'surface', { ...u, uColor: linear('#f6eee1'), uRough: 0.55, uSpec: 0.45, uLift: 0.06, uModel: M })
      gl.draw(m.sleeve, 'surface', { ...u, uColor: linear('#e8892b'), uRough: 0.6, uSpec: 0.4, uTex: 1, uMap: tex, uMapBox: [0, 1, 2, 0], uModel: M })
      gl.draw(m.lid, 'surface', { ...u, uColor: linear('#2a1a10'), uRough: 0.28, uSpec: 0.9, uModel: M })
      gl.draw(m.quad, 'shadow', { ...u, uAlpha: 0.55, uModel: mat.model([0, 0.01, 0], [0, 0, 0], 5.2) }, { blend: true })
    },
  }
}
