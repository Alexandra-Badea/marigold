// Marigold: the 3D cup that tells the story as you scroll, open now (London time), the menu's tabs and
// filters, order ahead with its own 3D cup, and the small things that move as they come into view.
// ?capture draws one exact frame at a time for a video: window.renderAt(seconds) sets the time of every
// animation on the page and draws the 3D at that moment.
import { heroScene, cupScene } from './scene.js'

const capture = new URLSearchParams(location.search).has('capture')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => [...el.querySelectorAll(s)]
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
let now = 0
const clockNow = () => (capture ? now : performance.now() / 1000)

// ---------- Open now, in London time ----------
const HOURS = { 0: [540, 900], 1: [450, 1020], 2: [450, 1020], 3: [450, 1020], 4: [450, 1020], 5: [450, 1020], 6: [480, 1020] }
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const clock = (m) => {
  const h = Math.floor(m / 60), min = m % 60, h12 = ((h + 11) % 12) + 1
  return `${h12}${min ? ':' + String(min).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`
}
function londonNow() {
  // a video is always recorded on a Wednesday at 8:10am, so it says "Open now"
  if (capture) return { day: 3, mins: 8 * 60 + 10 }
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((p) => [p.type, p.value]))
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday), mins: +parts.hour * 60 + +parts.minute }
}
const today = (() => {
  const { day, mins } = londonNow()
  const [open, close] = HOURS[day]
  const status = $('#status')
  let text
  if (mins >= open && mins < close) text = `Open now · until ${clock(close)}`
  else {
    const next = mins < open ? { d: day, m: open } : { d: (day + 1) % 7, m: HOURS[(day + 1) % 7][0] }
    text = `Closed · opens ${next.d === day ? '' : next.d === (day + 1) % 7 ? 'tomorrow ' : DAY[next.d] + ' '}${clock(next.m)}`
    status.classList.add('closed')
  }
  $('span', status).textContent = text
  $$('#hours li').forEach((li) => li.classList.toggle('today', +li.dataset.days === day))
  return { day, mins }
})()

// ---------- Film grain, drawn once ----------
{
  const c = document.createElement('canvas')
  c.width = c.height = 160
  const x = c.getContext('2d')
  const img = x.createImageData(160, 160)
  for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255 }
  x.putImageData(img, 0, 0)
  $('#grain').style.backgroundImage = `url(${c.toDataURL()})`
}

// ---------- Menu: tabs and filters ----------
const tabs = $$('.tabs [role="tab"]')
const filters = new Set()
function animateIn(items) {
  if (reduced) return
  items.forEach((el, i) => { el.classList.remove('in'); el.style.setProperty('--i', i); void el.offsetWidth; el.classList.add('in') })
}
function applyFilters() {
  const items = $$('.item', $('.panel.on'))
  items.forEach((el) => el.classList.toggle('hide', [...filters].some((f) => !el.dataset.tags.split(' ').includes(f))))
  const shown = items.filter((el) => !el.classList.contains('hide'))
  $('#empty').style.display = shown.length ? 'none' : 'block'
  animateIn(shown)
}
function selectTab(tab) {
  tabs.forEach((t) => {
    const on = t === tab
    t.setAttribute('aria-selected', on)
    t.tabIndex = on ? 0 : -1
    const panel = document.getElementById(t.getAttribute('aria-controls'))
    panel.classList.toggle('on', on)
    panel.hidden = !on
  })
  applyFilters()
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => selectTab(tab))
  tab.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const next = tabs[(i + step + tabs.length) % tabs.length]
    next.focus()
    selectTab(next)
  })
})
$$('.chip').forEach((chip) => chip.addEventListener('click', () => {
  const on = chip.getAttribute('aria-pressed') !== 'true'
  chip.setAttribute('aria-pressed', on)
  filters[on ? 'add' : 'delete'](chip.dataset.filter)
  applyFilters()
}))

// ---------- The 3D ----------
const dpr = () => Math.min(window.devicePixelRatio || 1, 2)
let hero = null
let cup = null
try { hero = heroScene($('#gl'), { keep: capture }) } catch { $('#gl').style.display = 'none' }
try { cup = cupScene($('#cup3d'), { keep: capture }) } catch { $('#cup3d').style.display = 'none' }

// ---------- Order ahead ----------
const order = { drink: 'Flat white', price: 3.4, milk: 'Whole milk', mins: 10 }
let turnLater = false
const inView = () => { const r = $('#cup3d').getBoundingClientRect(); return r.top < innerHeight * 0.55 && r.bottom > innerHeight * 0.35 }
function showOrder(first = false) {
  const at = Math.ceil(Math.min(today.mins + order.mins, HOURS[today.day][1]) / 5) * 5
  $('#t-drink').textContent = order.drink
  $('#t-milk').textContent = order.milk
  $('#t-price').textContent = `£${order.price.toFixed(2)}`
  $('#t-ready').textContent = `Ready at ${clock(at)}, at the counter`
  if (cup) {
    cup.label(order.drink, order.milk)
    // the cup turns to show the new order: now if it's on screen, or else when it scrolls into view
    // (on a phone the options are above it)
    if (!first) { turnLater = !inView(); if (!turnLater) cup.turn(clockNow()) }
  }
  if (!reduced && !first) { const t = $('#ticket'); t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop') }
}
$$('.opts').forEach((group) => {
  const opts = $$('.opt', group)
  opts.forEach((opt) => opt.addEventListener('click', () => {
    opts.forEach((o) => o.setAttribute('aria-checked', o === opt))
    const key = group.dataset.group
    if (key === 'drink') { order.drink = opt.dataset.value; order.price = +opt.dataset.price }
    else if (key === 'milk') order.milk = opt.dataset.value
    else order.mins = +opt.dataset.value
    showOrder()
  }))
})
$('#t-go').addEventListener('click', () => $('#t-note').classList.add('on'))
document.fonts.ready.then(() => showOrder(true))

// ---------- Scroll: the story, reveals, the header, the map, the phone bar ----------
const story = $('#story')
const head = $('#head')
const dock = $('#dock')
const foot = $('.foot')
const glow = $('#glow')
const canvas = $('#gl')
const cupCanvas = $('#cup3d')
const chapters = $$('.chapter')
const reveals = $$('[data-r]')
const map = $('#map')
const band = $('.band')
let s = 0
function layout() {
  const w = innerWidth, h = innerHeight
  const wide = w >= 900
  // where the cup sits: on the right on a computer, low in the middle on a phone, and centred in the story
  const inStory = smooth(0.05, 0.3, s)
  if (wide) return { width: w, height: h, x: 0.4 - 0.08 * inStory, y: -0.04, zoom: 0.86 + 0.1 * inStory }
  return { width: w, height: h, x: 0, y: -0.57 + 0.25 * inStory, zoom: clamp((w / h) * 1.05, 0.42, 1) * (0.92 + 0.08 * inStory) }
}
function update() {
  const vh = innerHeight
  const y = scrollY
  const end = story.offsetTop + story.offsetHeight - vh
  s = clamp(y / end)
  for (const ch of chapters) {
    const r = ch.getBoundingClientRect()
    // in as it comes up the screen, out as it leaves at the top
    const p = reduced ? 1 : Math.min(smooth(vh * 0.95, vh * 0.45, r.top), 1 - smooth(vh * 0.55, vh * 0.05, r.bottom))
    ch.style.setProperty('--p', p.toFixed(3))
  }
  for (const el of reveals) {
    if (el.dataset.done) continue
    const p = reduced ? 1 : clamp((vh - el.getBoundingClientRect().top) / (vh * 0.22))
    el.style.setProperty('--p', p.toFixed(3))
    if (p >= 1) el.dataset.done = 1
  }
  head.classList.toggle('solid', y > 30)
  // the phone bar comes up after the first screen, and goes away at the footer so it doesn't cover it
  dock.classList.toggle('on', y > vh * 0.7 && foot.getBoundingClientRect().top > vh * 0.8)
  const mr = map.getBoundingClientRect()
  map.style.setProperty('--tilt', (reduced ? 0 : 38 * (1 - smooth(vh * 1.05, vh * 0.45, mr.top))).toFixed(2))
  if (mr.top < vh * 0.7) map.classList.add('on')
  // the opening's 3D stops once the band has covered it
  const covered = band.getBoundingClientRect().top < -40
  canvas.style.visibility = covered ? 'hidden' : 'visible'
  const L = layout()
  glow.style.setProperty('--gx', `${50 + L.x * 50}%`)
  glow.style.setProperty('--gy', `${50 - L.y * 50}%`)
  return { covered, L }
}
function draw() {
  const { covered, L } = update()
  const t = clockNow()
  if (hero && !covered) hero.frame(t, s, { ...L, dpr: dpr() })
  if (cup) {
    const r = cupCanvas.getBoundingClientRect()
    if (r.bottom > 0 && r.top < innerHeight) {
      if (turnLater && inView()) { cup.turn(t); turnLater = false }
      cup.frame(t, { width: r.width, height: r.height, dpr: dpr() })
    }
  }
}
if (!capture) {
  const loop = () => { draw(); requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
} else draw()

// ---------- Capture: one exact frame at a time ----------
if (capture) {
  document.documentElement.style.scrollBehavior = 'auto'
  // Every animation starts when it first shows up (the ones running when the page opened, at 0) and is
  // then set by hand to the time asked for
  const started = new WeakMap()
  let first = true
  window.renderAt = (seconds) => {
    now = seconds
    const ms = seconds * 1000
    for (const a of document.getAnimations()) {
      if (!started.has(a)) { started.set(a, first ? 0 : ms); a.pause() }
      a.currentTime = ms - started.get(a)
    }
    first = false
    draw()
  }
  window.sceneReady = () => document.fonts.status === 'loaded'
}
