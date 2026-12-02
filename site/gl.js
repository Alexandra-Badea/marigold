// A small WebGL renderer for the Marigold page, with no library: matrices, meshes made in code (turned
// on a lathe, swept along a curve, a bean), and the shaders that light them. three.js would be 600 KB of
// script for what this page needs; this is a few KB.

// ---------- Matrices (column-major, like WebGL expects) ----------
export const mat = {
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2)
    const nf = 1 / (near - far)
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0])
  },
  lookAt(eye, at, up = [0, 1, 0]) {
    const z = norm(sub(eye, at))
    const x = norm(cross(up, z))
    const y = cross(z, x)
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1])
  },
  mul(a, b) {
    const o = new Float32Array(16)
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
    return o
  },
  // translate, then rotate (y, then x, then z), then scale
  model(t = [0, 0, 0], r = [0, 0, 0], s = 1) {
    const [x, y, z] = r
    const cy = Math.cos(y), sy = Math.sin(y), cx = Math.cos(x), sx = Math.sin(x), cz = Math.cos(z), sz = Math.sin(z)
    // R = Ry * Rx * Rz
    const m00 = cy * cz + sy * sx * sz, m01 = -cy * sz + sy * sx * cz, m02 = sy * cx
    const m10 = cx * sz, m11 = cx * cz, m12 = -sx
    const m20 = -sy * cz + cy * sx * sz, m21 = sy * sz + cy * sx * cz, m22 = cy * cx
    return new Float32Array([m00 * s, m10 * s, m20 * s, 0, m01 * s, m11 * s, m21 * s, 0, m02 * s, m12 * s, m22 * s, 0, t[0], t[1], t[2], 1])
  },
}
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const lerp = (a, b, t) => a + (b - a) * t
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
// colours are written as in CSS (sRGB) and lit in linear light
export const linear = (hex) => [1, 3, 5].map((i) => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2))

// ---------- Meshes ----------
// Turned on a lathe: a profile of [radius, height] points, from the middle of the base outwards, up the
// outside, over the rim and down the inside. A point given twice makes a sharp edge there.
export function lathe(profile, segments = 96, { ao = () => 1 } = {}) {
  const n = profile.length
  const normals2d = profile.map((p, i) => {
    const prev = profile[i - 1]
    const next = profile[i + 1]
    const seg = (a, b) => { const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l] }
    const same = (a, b) => a && b && Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6
    if (!prev || same(prev, p)) return next ? seg(p, same(next, p) ? profile[i + 2] : next) : [0, 1]
    if (!next || same(next, p)) return seg(prev, p)
    const a = seg(prev, p), b = seg(p, next), l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]
  })
  let length = 0
  const along = profile.map((p, i) => (i ? (length += Math.hypot(p[0] - profile[i - 1][0], p[1] - profile[i - 1][1])) : 0))
  const pos = [], nor = [], uv = [], occ = [], idx = []
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= segments; j++) {
      const a = (j / segments) * Math.PI * 2
      const c = Math.cos(a), s = Math.sin(a)
      const [r, y] = profile[i]
      pos.push(r * c, y, r * s)
      nor.push(normals2d[i][0] * c, normals2d[i][1], normals2d[i][0] * s)
      uv.push(j / segments, along[i] / (length || 1))
      occ.push(ao(r, y, a))
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < segments; j++) {
    const a = i * (segments + 1) + j, b = a + segments + 1
    idx.push(a, b, a + 1, b, b + 1, a + 1)
  }
  return { pos, nor, uv, ao: occ, idx }
}

// Swept along a curve in the x-y plane: a cup's handle. The cross-section is an ellipse, a wide and b deep.
export function tube(curve, steps, around, a, b) {
  const pos = [], nor = [], uv = [], occ = [], idx = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const p = curve(t)
    const q = curve(Math.min(1, t + 1e-3)), o = curve(Math.max(0, t - 1e-3))
    const T = norm(sub(q, o))
    const B = [0, 0, 1]
    const N = cross(B, T)
    // the ends taper a little into the cup's wall
    const k = 1 - 0.18 * Math.pow(Math.abs(t - 0.5) * 2, 6)
    for (let j = 0; j <= around; j++) {
      const f = (j / around) * Math.PI * 2
      const c = Math.cos(f), s = Math.sin(f)
      pos.push(p[0] + N[0] * a * k * c, p[1] + N[1] * a * k * c, p[2] + b * k * s)
      nor.push(...norm([N[0] * c / a + B[0] * s / b, N[1] * c / a + B[1] * s / b, B[2] * s / b]))
      uv.push(t, j / around)
      occ.push(1)
    }
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < around; j++) {
    const p = i * (around + 1) + j, q = p + around + 1
    idx.push(p, q, p + 1, q, q + 1, p + 1)
  }
  return { pos, nor, uv, ao: occ, idx }
}

// A roasted coffee bean: domed on one side, flat with an S-shaped groove on the other
export function bean(lat = 22, lon = 30) {
  const A = 0.62, Bw = 0.43, top = 0.27, flat = 0.13
  const pos = [], occ = [], idx = []
  pos.push(0, top, 0); occ.push(1)
  for (let i = 1; i < lat; i++) {
    const th = (i / lat) * Math.PI
    for (let j = 0; j < lon; j++) {
      const ph = (j / lon) * Math.PI * 2
      const sx = Math.sin(th) * Math.cos(ph), sy = Math.cos(th), sz = Math.sin(th) * Math.sin(ph)
      let x = Bw * sx, z = A * sz, y = sy > 0 ? top * sy : flat * sy
      let o = 1
      if (sy < 0.15) {
        const x0 = 0.07 * Math.sin((z / A) * Math.PI)
        const d = (x - x0) / Bw
        const g = Math.exp(-Math.pow(d / 0.11, 2)) * (1 - smooth(0.55, 0.95, Math.abs(sz)))
        y += 0.1 * g
        o = 1 - 0.55 * g
      }
      const bump = 1 + 0.035 * Math.sin(ph * 3 + th * 2) + 0.02 * Math.sin(ph * 7 - th * 5)
      pos.push(x * bump, y, z * bump); occ.push(o)
    }
  }
  pos.push(0, -flat, 0); occ.push(1)
  const ring = (i, j) => 1 + (i - 1) * lon + (j % lon)
  for (let j = 0; j < lon; j++) idx.push(0, ring(1, j + 1), ring(1, j))
  for (let i = 1; i < lat - 1; i++) for (let j = 0; j < lon; j++) {
    const a = ring(i, j), b = ring(i, j + 1), c = ring(i + 1, j), d = ring(i + 1, j + 1)
    idx.push(a, b, c, b, d, c)
  }
  const last = pos.length / 3 - 1
  for (let j = 0; j < lon; j++) idx.push(last, ring(lat - 1, j), ring(lat - 1, j + 1))
  return { pos, nor: normalsOf(pos, idx), uv: new Array((pos.length / 3) * 2).fill(0), ao: occ, idx }
}

function normalsOf(pos, idx) {
  const n = new Array(pos.length).fill(0)
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]
    const e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]]
    const e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]]
    const f = cross(e1, e2)
    for (const v of [a, b, c]) { n[v] += f[0]; n[v + 1] += f[1]; n[v + 2] += f[2] }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1
    // the bean is drawn from both sides, so only the direction matters: point it away from the middle
    const s = n[i] * pos[i] + n[i + 1] * pos[i + 1] + n[i + 2] * pos[i + 2] < 0 ? -1 : 1
    n[i] = (s * n[i]) / l; n[i + 1] = (s * n[i + 1]) / l; n[i + 2] = (s * n[i + 2]) / l
  }
  return n
}

// A flat square, x and z from -1 to 1 (for the coffee, the shadow and the steam)
export const quad = () => ({ pos: [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], nor: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], uv: [0, 0, 1, 0, 1, 1, 0, 1], ao: [1, 1, 1, 1], idx: [0, 2, 1, 0, 3, 2] })
// A flat disc, for the coffee's surface
export function disc(segments = 96) {
  const pos = [0, 0, 0], nor = [0, 1, 0], uv = [0.5, 0.5], ao = [1], idx = []
  for (let j = 0; j <= segments; j++) {
    const a = (j / segments) * Math.PI * 2
    pos.push(Math.cos(a), 0, Math.sin(a)); nor.push(0, 1, 0); uv.push(0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2); ao.push(1)
    if (j) idx.push(0, j + 1, j)
  }
  return { pos, nor, uv, ao, idx }
}

// ---------- Shaders ----------
const COMMON = `
precision highp float;
uniform vec3 uEye;
uniform vec3 uL1; uniform vec3 uC1;
uniform vec3 uL2; uniform vec3 uC2;
uniform vec3 uL3; uniform vec3 uC3;
uniform vec3 uFog; uniform float uFogK;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
// a photographer's studio, seen in reflections: a big soft box above, a tall strip on the left, a warm
// light behind on the right, and a dark room
vec3 studio(vec3 r, float rough) {
  float w = 0.04 + rough * 0.7;
  vec3 c = mix(vec3(0.012, 0.008, 0.006), vec3(0.05, 0.034, 0.024), smoothstep(-0.4, 0.5, r.y));
  c += vec3(1.0, 0.93, 0.84) * 1.7 * smoothstep(0.66 - w, 0.86, r.y) * smoothstep(-0.9, -0.2, r.z + 0.3);
  c += vec3(1.0, 0.95, 0.88) * 1.7 * smoothstep(0.32 + w, 0.18, abs(r.y - 0.15)) * smoothstep(-0.62 + w * 0.5, -0.86, r.x);
  c += vec3(1.0, 0.55, 0.2) * 1.5 * smoothstep(0.35 + w, 0.05, abs(r.y + 0.05)) * smoothstep(0.55 - w * 0.5, 0.9, r.x) * smoothstep(0.2, -0.6, r.z);
  return c;
}
vec3 aces(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 finish(vec3 c, vec3 world) {
  float f = 1.0 - exp(-uFogK * max(0.0, length(world - uEye) - 18.0));
  c = mix(c, uFog, f);
  return pow(aces(c), vec3(1.0 / 2.2));
}
float ggx(float nh, float a) { float a2 = a * a; float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }
float vis(float nv, float nl, float a) { float k = a * 0.5; return 0.25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k)); }
vec3 light(vec3 n, vec3 v, vec3 l, vec3 lc, vec3 albedo, float rough, float spec) {
  vec3 h = normalize(l + v);
  float nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 1e-3), nh = max(dot(n, h), 0.0), vh = max(dot(v, h), 0.0);
  float a = max(rough * rough, 0.002);
  float F = 0.04 + 0.96 * pow(1.0 - vh, 5.0);
  return (albedo * (1.0 - F) / 3.14159 + spec * ggx(nh, a) * vis(nv, nl, a) * F) * lc * nl;
}
vec3 shade(vec3 n, vec3 v, vec3 world, vec3 albedo, float rough, float spec, float ao) {
  vec3 c = light(n, v, uL1, uC1, albedo, rough, spec) + light(n, v, uL2, uC2, albedo, rough, spec) + light(n, v, uL3, uC3, albedo, rough, spec);
  // the room's light on everything, and its reflection
  c += albedo * mix(vec3(0.02, 0.014, 0.01), vec3(0.1, 0.075, 0.06), n.y * 0.5 + 0.5) * ao;
  float nv = max(dot(n, v), 0.0);
  float F = 0.04 + (max(1.0 - rough, 0.04) - 0.04) * pow(1.0 - nv, 5.0);
  c += studio(reflect(-v, n), rough) * F * spec * ao;
  return c * mix(1.0, ao, 0.85);
}
`
const VERT = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aUv; attribute float aAo;
uniform mat4 uModel; uniform mat4 uView; uniform mat4 uProj;
uniform float uTime; uniform float uWobble;
varying vec3 vWorld; varying vec3 vNor; varying vec3 vObj; varying vec3 vObjNor; varying vec2 vUv; varying float vAo;
void main() {
  vec3 p = aPos;
  // the milk stream sways a little as it pours
  p.xz += uWobble * vec2(sin(p.y * 1.7 + uTime * 9.0), cos(p.y * 1.3 + uTime * 7.0)) * 0.06;
  vec4 w = uModel * vec4(p, 1.0);
  vWorld = w.xyz; vNor = (uModel * vec4(aNor, 0.0)).xyz; vObj = aPos; vObjNor = aNor; vUv = aUv; vAo = aAo;
  gl_Position = uProj * uView * w;
}
`
// Glazed stoneware, beans, paper, plastic: one surface shader with a few switches
const SURFACE = COMMON + `
varying vec3 vWorld; varying vec3 vNor; varying vec3 vObj; varying vec3 vObjNor; varying vec2 vUv; varying float vAo;
uniform vec3 uColor; uniform float uRough; uniform float uSpec;
uniform float uSpeck; uniform vec3 uSpeckColor;
uniform float uClayY; uniform vec3 uClay;
uniform float uInnerAo; uniform float uRimY;
uniform float uTex; uniform sampler2D uMap; uniform vec4 uMapBox;
uniform float uClipTop; uniform float uClipBottom; uniform float uLift;
void main() {
  if (vObj.y > uClipTop || vObj.y < uClipBottom) discard;
  vec3 n = normalize(vNor);
  vec3 v = normalize(uEye - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  vec3 albedo = uColor;
  float rough = uRough, spec = uSpec, ao = vAo;
  // a handmade glaze: a little uneven, with dark specks of iron in the clay
  albedo *= 0.9 + 0.18 * noise(vObj * 1.7);
  if (uSpeck > 0.0) {
    float s = smoothstep(0.84, 0.9, noise(vObj * 23.0)) * uSpeck;
    albedo = mix(albedo, uSpeckColor, s);
    rough += s * 0.2;
  }
  // the foot is bare clay, where the glaze stopped running
  float edge = uClayY + 0.09 * (noise(vec3(atan(vObj.z, vObj.x) * 4.0, 0.0, 0.0)) - 0.5);
  if (vObj.y < edge) { albedo = uClay * (0.85 + 0.3 * noise(vObj * 31.0)); rough = 0.92; spec = 0.25; }
  // inside the cup, it's darker the deeper you look
  if (uInnerAo > 0.0) ao *= mix(0.22, 1.0, smoothstep(uRimY - 3.6, uRimY - 0.1, vObj.y));
  if (uTex > 0.0 && vUv.y > uMapBox.x && vUv.y < uMapBox.y) {
    // the lathe goes round anticlockwise and up: flipped, so the print reads the right way round
    vec2 tuv = vec2((1.0 - vUv.x) * uMapBox.z, 1.0 - (vUv.y - uMapBox.x) / (uMapBox.y - uMapBox.x));
    albedo = pow(texture2D(uMap, tuv).rgb, vec3(2.2));
    rough = 0.62; spec = 0.4;
  }
  vec3 c = shade(n, v, vWorld, albedo, clamp(rough, 0.03, 1.0), spec, ao) + albedo * uLift;
  gl_FragColor = vec4(finish(c, vWorld), 1.0);
}
`
// The coffee: crema, a pour of milk that becomes a heart, and the light on it
const COFFEE = COMMON + `
varying vec3 vWorld; varying vec3 vNor; varying vec3 vObj; varying vec3 vObjNor; varying vec2 vUv; varying float vAo;
uniform float uArt; uniform float uTime; uniform float uRipple;
float dot2(vec2 v) { return dot(v, v); }
// a heart, point at the origin, about 1 tall (by Inigo Quilez)
float heart(vec2 p) {
  p.x = abs(p.x);
  if (p.y + p.x > 1.0) return sqrt(dot2(p - vec2(0.25, 0.75))) - 0.35355;
  return sqrt(min(dot2(p - vec2(0.0, 1.0)), dot2(p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y);
}
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float r = length(q);
  // crema: lighter in the middle, darker at the wall, mottled like real foam
  float m = fbm(vec3(q * 3.0, uTime * 0.05));
  vec3 crema = mix(vec3(0.3, 0.13, 0.045), vec3(0.075, 0.03, 0.012), smoothstep(0.1, 1.0, r));
  crema *= 0.75 + 0.5 * m;
  // a darker ring of crema against the cup
  crema = mix(crema, vec3(0.035, 0.014, 0.006), smoothstep(0.84, 1.0, r));
  // the milk: first a round blob that grows, then the pull-through that makes the point of the heart
  float grow = smoothstep(0.0, 0.7, uArt);
  float pull = smoothstep(0.66, 1.0, uArt);
  vec2 h = vec2(q.x, -q.y);
  float sz = mix(0.18, 0.98, grow);
  float blob = length((h - vec2(0.0, 0.08)) / vec2(1.0, 0.92)) - 0.45 * sz;
  float hrt = heart((h + vec2(0.0, 0.5)) / 0.98) * 0.98;
  float shape = mix(blob, hrt, pull);
  // a little wobble at the edge, like milk on coffee
  shape += 0.025 * (noise(vec3(q * 9.0, 2.0)) - 0.5);
  float milk = 1.0 - smoothstep(-0.025, 0.03, shape);
  if (uArt <= 0.0) milk = 0.0;
  // rings inside the heart, where the milk was poured in waves
  float rings = 0.5 + 0.5 * sin(length(h - vec2(0.0, 0.05)) * 34.0 - 1.0);
  // the milk is browner at its edge, where it meets the coffee, and shows the rings of the pour
  vec3 foam = mix(vec3(0.55, 0.36, 0.2), vec3(0.92, 0.84, 0.72), smoothstep(-0.005, -0.09, shape));
  foam *= 0.9 + 0.1 * rings * smoothstep(-0.02, -0.12, shape);
  foam *= 0.94 + 0.12 * noise(vec3(q * 22.0, 5.0));
  // the pull-through leaves a thin line of crema through the middle
  float line = (1.0 - smoothstep(0.012, 0.03, abs(h.x))) * step(-0.4, h.y) * step(h.y, 0.5) * pull * 0.5;
  foam = mix(foam, crema * 1.4, line);
  vec3 albedo = mix(crema, foam, milk);
  // a ripple where the stream lands
  float ripple = uRipple * (0.5 + 0.5 * sin(length(q - vec2(0.0, 0.08)) * 40.0 - uTime * 14.0)) * (1.0 - smoothstep(0.0, 0.45, length(q - vec2(0.0, 0.08))));
  vec3 n = normalize(vec3(ripple * 0.15 * q.x, 1.0, ripple * 0.15 * q.y));
  vec3 v = normalize(uEye - vWorld);
  float ao = mix(0.55, 1.0, 1.0 - smoothstep(0.8, 1.0, r));
  vec3 c = shade(n, v, vWorld, albedo, mix(0.42, 0.3, milk), 0.6, ao);
  gl_FragColor = vec4(finish(c, vWorld), 1.0);
}
`
// Soft things drawn on top: the shadow under the saucer, and steam
const SHADOW = `
precision highp float;
varying vec2 vUv; uniform float uAlpha;
void main() {
  float d = length(vUv * 2.0 - 1.0);
  float a = pow(1.0 - smoothstep(0.0, 1.0, d), 2.2) * uAlpha;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}
`
const STEAM_VERT = `
attribute vec3 aPos; attribute vec2 aUv;
uniform mat4 uView; uniform mat4 uProj; uniform vec3 uCenter; uniform vec2 uSize;
varying vec2 vUv;
void main() {
  vec3 right = vec3(uView[0][0], uView[1][0], uView[2][0]);
  vec3 w = uCenter + right * aPos.x * uSize.x + vec3(0.0, 1.0, 0.0) * (aPos.z * 0.5 + 0.5) * uSize.y;
  vUv = aUv;
  gl_Position = uProj * uView * vec4(w, 1.0);
}
`
const STEAM = COMMON + `
varying vec2 vUv; uniform float uTime; uniform float uSeed; uniform float uAlpha;
void main() {
  vec2 p = vUv;
  float t = uTime * 0.35;
  vec3 q = vec3(p.x * 2.2, p.y * 1.6 - t, uSeed);
  float warp = fbm(q * 1.3);
  float n = fbm(vec3(p.x * 2.6 + warp * 1.4 - 0.7, p.y * 2.0 - t * 1.3, uSeed + 3.0));
  float column = exp(-pow((p.x - 0.5 - (warp - 0.5) * 0.5 * p.y) * 3.4, 2.0));
  float a = smoothstep(0.5, 0.82, n) * column * smoothstep(0.0, 0.18, p.y) * (1.0 - smoothstep(0.3, 0.95, p.y));
  // never a hard edge at the sides of the square it's drawn on
  a *= smoothstep(0.0, 0.3, p.x) * smoothstep(1.0, 0.7, p.x);
  a *= uAlpha * 0.6;
  gl_FragColor = vec4(vec3(1.0, 0.95, 0.88) * a, a);
}
`
const FLAT_VERT = `
attribute vec3 aPos; attribute vec2 aUv;
uniform mat4 uModel; uniform mat4 uView; uniform mat4 uProj;
varying vec2 vUv;
void main() { vUv = aUv; gl_Position = uProj * uView * uModel * vec4(aPos, 1.0); }
`

// ---------- The renderer ----------
export class Renderer {
  constructor(canvas, { keep = false } = {}) {
    const opts = { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: keep, powerPreference: 'high-performance' }
    const gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts)
    if (!gl) throw new Error('no webgl')
    this.gl = gl
    this.canvas = canvas
    this.programs = {
      surface: this.program(VERT, SURFACE),
      coffee: this.program(VERT, COFFEE),
      shadow: this.program(FLAT_VERT, SHADOW),
      steam: this.program(STEAM_VERT, STEAM),
    }
    gl.enable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
  }
  program(vs, fs) {
    const gl = this.gl
    const make = (type, src) => {
      const s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
      return s
    }
    const p = gl.createProgram()
    gl.attachShader(p, make(gl.VERTEX_SHADER, vs))
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs))
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p))
    const loc = {}
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i); loc[u.name] = gl.getUniformLocation(p, u.name) }
    const attrs = {}
    for (const a of ['aPos', 'aNor', 'aUv', 'aAo']) attrs[a] = gl.getAttribLocation(p, a)
    return { p, loc, attrs }
  }
  mesh(m) {
    const gl = this.gl
    const buf = (data, target = gl.ARRAY_BUFFER, Type = Float32Array) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, new Type(data), gl.STATIC_DRAW); return b }
    if (m.pos.length / 3 > 65535) throw new Error('mesh too big')
    return { pos: buf(m.pos), nor: buf(m.nor), uv: buf(m.uv), ao: buf(m.ao), idx: buf(m.idx, gl.ELEMENT_ARRAY_BUFFER, Uint16Array), count: m.idx.length }
  }
  texture(source) {
    const gl = this.gl
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  update(t, source) {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  }
  size(width, height, dpr) {
    const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr))
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h }
    this.gl.viewport(0, 0, w, h)
  }
  clear() {
    const gl = this.gl
    gl.depthMask(true)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  }
  // draw one mesh with one program; u holds its uniforms, by name
  draw(mesh, name, u, { blend = false } = {}) {
    const gl = this.gl
    const prog = this.programs[name]
    gl.useProgram(prog.p)
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i)
    const bind = (attr, b, size) => {
      const at = prog.attrs[attr]
      if (at < 0) return
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0)
    }
    bind('aPos', mesh.pos, 3); bind('aNor', mesh.nor, 3); bind('aUv', mesh.uv, 2); bind('aAo', mesh.ao, 1)
    let unit = 0
    for (const [k, v] of Object.entries(u)) {
      const l = prog.loc[k]
      if (l == null) continue
      if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, unit++) }
      else if (typeof v === 'number') gl.uniform1f(l, v)
      else if (v.length === 16) gl.uniformMatrix4fv(l, false, v)
      else if (v.length === 4) gl.uniform4fv(l, v)
      else if (v.length === 3) gl.uniform3fv(l, v)
      else if (v.length === 2) gl.uniform2fv(l, v)
    }
    if (blend) {
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.depthMask(false)
    } else {
      gl.disable(gl.BLEND)
      gl.depthMask(true)
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx)
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0)
  }
}
