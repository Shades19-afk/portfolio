import Lenis from 'lenis'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SCROLL_CONFIG as config } from './sections.js'

gsap.registerPlugin(ScrollTrigger)
const reduced = matchMedia(config.motionPreference)
const desktop = matchMedia('(pointer: fine)')
const wheel = config.wheel
let ranges = []
let engine
let updateNavigation
let lastY = -1

function syncNavigation() {
  lastY = scrollY
  updateNavigation?.(lastY, ranges, ranges.at(-1)?.end ?? document.documentElement.scrollHeight - innerHeight)
}

export function onScrollPosition(callback) {
  updateNavigation = callback
  syncNavigation()
}

export function setReadingRanges(next) {
  ranges = next
  if (engine && engine.limit !== next.at(-1)?.end) engine.resize()
  syncNavigation()
  if (ScrollTrigger.getAll().length) ScrollTrigger.refresh()
}

function interrupt() {
  if (engine?.isScrolling === 'smooth') engine.reset()
}

// Shape the destination of the current gesture. No second animation or idle timer.
function steer(data) {
  const {event, deltaY} = data
  if (event.type !== 'wheel' || event.ctrlKey || !deltaY ||
      Math.abs(data.deltaX) > Math.abs(deltaY) ||
      document.body.matches('.palette-open,.matrix-open') ||
      event.target.closest?.('#terminal-output,#palette-list,select')) return false
  const direction = Math.sign(deltaY)
  const momentum = engine.targetScroll - engine.animatedScroll
  if (momentum * direction < 0) interrupt()
  const origin = engine.targetScroll
  // Compress large OS wheel bursts without capping sustained fast travel.
  const magnitude = Math.abs(deltaY)
  const travel = magnitude <= wheel.knee ? magnitude :
    wheel.knee + wheel.knee * Math.log1p((magnitude - wheel.knee) / wheel.knee)
  const radius = innerHeight * wheel.proximity
  const projected = origin + direction * travel
  let adjustment = 0
  for (const {start, end} of ranges) {
    const entry = direction > 0 ? start : end
    const exit = direction > 0 ? end : start
    const distance = (entry - projected) * direction
    // Catch a nearby landing gently. Fine trackpad deltas retain their resolution.
    if (distance > 0 && distance < radius) {
      const weight = Math.min(1, (radius - distance) / (radius * .8))
      const pull = distance * weight * weight * (3 - 2 * weight)
      adjustment += Math.min(pull, travel * .3)
    }
    const proximity = Math.min(1, Math.abs(projected - exit) / radius)
    adjustment -= travel * wheel.resistance * (1 - proximity * proximity) ** 2
  }
  // Resist a long queue of wheel deltas, but continue moving on every input.
  const queued = Math.max(0, direction * momentum / innerHeight - wheel.coast)
  data.deltaY = direction * (travel + adjustment) / (1 + queued)
}

function configure() {
  engine?.destroy()
  engine = undefined
  if (!reduced.matches && desktop.matches) {
    engine = new Lenis({
      autoRaf:false, smoothWheel:true, syncTouch:false,
      lerp:wheel.lerp, wheelMultiplier:wheel.multiplier, virtualScroll:steer
    })
  }
}

export function connectScroll(render) {
  configure()
  reduced.addEventListener('change', configure)
  desktop.addEventListener('change', configure)
  for (const event of ['keydown','pointerdown','touchstart','popstate','hashchange']) {
    window.addEventListener(event, interrupt, {capture:true, passive:true})
  }
  window.addEventListener('blur', interrupt)
  document.addEventListener('visibilitychange', interrupt)
  let clock = 0
  gsap.ticker.add((time, elapsed) => {
    if (document.hidden) return
    // Limit catch-up after a cold GPU frame. All layers follow the same painted pixel.
    clock += Math.min(elapsed, 48)
    // Browser history, scrollbar drags and focus can move the page mid-coast.
    if (engine && Math.abs(engine.animatedScroll - scrollY) > 1) engine.reset()
    engine?.raf(clock)
    const moved = lastY !== scrollY
    if (moved) {
      syncNavigation()
      ScrollTrigger.update()
    }
    render(clock, moved)
  }, false, true)
}

export function navigateTo(id, instant = false) {
  const element = document.getElementById(id)
  if (!element) return
  engine?.reset()
  const point = ranges.find(range => range.id === id)
  const offset = element.matches('.landing, .study') ? config.headerOffset : 0
  const top = id === 'top' ? 0 : point?.start ?? element.getBoundingClientRect().top + scrollY - offset
  if (engine) {
    engine.scrollTo(top, {immediate:instant, duration:Math.min(1.35, .42 + Math.abs(top - scrollY) / 6600),
      easing:t => t * t * (3 - 2 * t)})
  } else {
    window.scrollTo({top, behavior:instant || reduced.matches ? 'instant' : 'smooth'})
  }
}
