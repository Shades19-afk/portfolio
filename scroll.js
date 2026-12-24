import { SCROLL_CONFIG as config } from './sections.js'

const snap = config.snap
const reduced = matchMedia(config.motionPreference)
let ranges = []
let requestFrame
let pending = false
let held = false
let direction = 0
let velocity = 0
let lastInput = 0
let lastPosition = scrollY
let animation
let wheelIntent = false
let updateNavigation
let bottom

function syncNavigation() {
  updateNavigation?.(scrollY, ranges, ranges.length ? bottom : document.documentElement.scrollHeight - innerHeight)
}

export function onScrollPosition(callback) {
  updateNavigation = callback
  syncNavigation()
}

export function setReadingRanges(next) {
  ranges = next
  bottom = ranges.at(-1)?.end
  syncNavigation()
  cancel()
}

function cancel() {
  animation = null
  pending = false
  wheelIntent = false
}

function observeScroll() {
  const now = performance.now()
  const delta = scrollY - lastPosition
  lastPosition = scrollY
  syncNavigation()
  if (!animation && wheelIntent && delta) {
    const elapsed = Math.max(16, now - lastInput)
    direction = Math.sign(delta)
    velocity = Math.abs(delta) / elapsed
    lastInput = now
    pending = true
  }
  requestFrame()
}

export function connectScroll(schedule) {
  requestFrame = schedule
  window.addEventListener('scroll', observeScroll, {passive:true})
  window.addEventListener('wheel', event => {
    if (!ranges.length || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
    cancel()
    wheelIntent = !event.target.closest?.('#terminal-output, #palette-list')
  }, {passive:true})
  window.addEventListener('pointerdown', () => {
    held = true
    cancel()
  }, {capture:true, passive:true})
  for (const type of ['pointerup','pointercancel']) {
    window.addEventListener(type, () => { held = false }, {capture:true, passive:true})
  }
  window.addEventListener('touchstart', () => {
    cancel()
    held = true
    wheelIntent = true
  }, {passive:true})
  for (const type of ['touchend','touchcancel']) {
    window.addEventListener(type, () => {
      held = false
      requestFrame()
    }, {passive:true})
  }
  for (const type of ['keydown','popstate','hashchange','resize','blur']) {
    window.addEventListener(type, cancel, true)
  }
  document.addEventListener('visibilitychange', cancel)
}

function destination(y, now) {
  const speed = velocity * Math.exp(-(now - lastInput) / snap.quietMs)
  if (speed > snap.velocityLimit || document.activeElement.matches('input,textarea,select,[contenteditable=true]')) return
  const mobile = innerWidth <= config.mobileWidth
  const radius = innerHeight * snap.proximity * (mobile ? snap.mobileScale : 1) / (1 + speed * .35)
  let target
  for (const {start,end} of ranges) {
    // A reading interval is already settled. Never pull the user back into it on exit.
    if (y >= start - 1 && y <= end + 1) return
    const edge = direction > 0 ? start : end
    const distance = (edge - y) * direction
    if (distance > 1 && distance <= radius && (!target || distance < target.distance)) {
      target = {distance, edge}
    }
  }
  return target?.edge
}

// The WebGL ticker owns settling. Native input always takes precedence.
export function advanceScroll(now, visualY) {
  if (held || reduced.matches || !ranges.length) return
  if (pending && now - lastInput >= snap.quietMs) {
    const to = destination(scrollY, now)
    cancel()
    if (to !== undefined) {
      const duration = snap.durationMs * Math.min(1, .5 + Math.abs(to - scrollY) / 260)
      animation = {from:scrollY, visualFrom:visualY, to, start:now, duration}
    }
  }
  if (pending) requestFrame()
  if (animation) {
    const {from,visualFrom,to,start,duration} = animation
    const t = Math.min(1, (now - start) / duration)
    const eased = t * t * (3 - 2*t)
    window.scrollTo({top:from + (to - from) * eased, behavior:'instant'})
    if (t === 1) animation = null
    return visualFrom + (to - visualFrom) * eased
  }
}

export function navigateTo(id, instant = false) {
  const element = document.getElementById(id)
  if (!element) return
  cancel()
  const point = ranges.find(range => range.id === id)
  const offset = element.matches('.landing, .study') ? config.headerOffset : 0
  const top = id === 'top' ? 0 : point?.start ?? element.getBoundingClientRect().top + scrollY - offset
  window.scrollTo({top, behavior: instant || reduced.matches ? 'instant' : 'smooth'})
}
