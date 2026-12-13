import { COARSE, LIVE, NEXT, type HoldState } from './machine'
import { backdrop, isClear, overlay, resolve, useCss, type DoneEffect, type DrawContext, type Feedback } from './plugin'
import { injectStyles } from './styles'
import type { HoldController, HoldOptions, LooseOptions } from './types'

interface Entry {
  el: HTMLElement
  o: LooseOptions
  /** True when this package set the element's aria-description. */
  lab?: boolean
  /** The sound file last played: a new completion stops it, so sounds never pile up. */
  au?: HTMLAudioElement
}

/** One press, from pointerdown (or keydown) until everything it drew is gone. */
interface Gesture {
  s: Entry
  readonly state: HoldState
  key: boolean
  /** The original pointerdown or keydown, replayed on completion. */
  e: PointerEvent | KeyboardEvent
  t: EventTarget
  r: DOMRect
  /** The progress animation. Its `finish` event is the hold timer. */
  a?: Animation
  /** `onStart` has fired: it's a hold, not a tap. */
  st?: boolean
  /** Threshold timer. */
  w?: ReturnType<typeof setTimeout>
  /** Element that carries the `::after` feedback: the target or an overlay. */
  host: HTMLElement
  ov?: HTMLElement
  /** What was pressed: the element, or a <label> for it. Leaving it cancels. */
  z: Element
  /** Fade-out animation after completion. */
  f?: Animation
  /** Fade-in over the tap window. */
  x?: Animation
  /** The `sound` file, created at press so it loads during the hold. */
  au?: HTMLAudioElement
  /** Animations kept in step with the progress (a style's extras, like glow's scale). */
  y: Animation[]
  /** Repeats fired so far. */
  n?: number
  timer?: ReturnType<typeof setTimeout>
}

const registry = new WeakMap<Element, Entry>()
const bypass = new WeakSet<Event>()
let count = 0
let active: Gesture | null = null
/** True while replaying, so nested default actions (label to control) pass. */
let replaying = false
/** Options set with configure(), under every element's own options. */
let defaults: LooseOptions = {}

const TYPES = [
  'pointerdown', 'pointerup', 'pointercancel', 'pointermove', 'mousedown', 'mouseup', 'click',
  'dblclick', 'touchstart', 'touchend', 'contextmenu', 'keydown', 'keyup', 'scroll', 'blur',
]
const PASSIVE = /^(touch|pointermove|scroll)/
const REPLACED = /^(INPUT|SELECT|TEXTAREA|IMG|VIDEO|AUDIO|IFRAME|CANVAS|EMBED|OBJECT|PROGRESS|METER)$/
const SLOP = 8
const RM = '(prefers-reduced-motion: reduce)'
const PROPS = ['--hold-c', '--hold-r', '--hold-a', '--hold-g', '--hold-x', '--hold-t', '--hold-ring-offset']

/**
 * Moves a gesture to its next state, if the machine allows it. Keeps the
 * element's `data-hold` / `data-hold-state` attributes and `onState` in step.
 */
function to(g: Gesture, next: HoldState): boolean {
  const prev = g.state
  if (!NEXT[prev].includes(next)) return false
  ;(g as { state: HoldState }).state = next
  const { el, o } = g.s
  if (registry.get(el)) {
    el.setAttribute('data-hold', COARSE[next])
    el.setAttribute('data-hold-state', next)
  }
  o.onState?.(next, prev, el)
  return true
}

const live = (g: Gesture | null): g is Gesture => !!g && LIVE.includes(g.state)

function listen(on: boolean): void {
  for (const type of TYPES) {
    ;(on ? addEventListener : removeEventListener)(type, handle, {
      capture: true,
      passive: PASSIVE.test(type),
    })
  }
}

/** The registered element the event belongs to, and the zone that was hit. */
let zone: Element
function find(e: Event): Entry | undefined {
  for (const node of e.composedPath()) {
    let s = registry.get(node as Element)
    if (s) return (zone = s.el), s
    // A <label> stands in for its control.
    const c = (node as HTMLLabelElement).control
    if (c && (s = registry.get(c))) return (zone = node as Element), s
  }
}

function block(e: Event): void {
  e.stopImmediatePropagation()
  if (e.cancelable && !PASSIVE.test(e.type)) e.preventDefault()
}

function isText(t: EventTarget | null): boolean {
  const el = t as HTMLElement
  return (
    el.isContentEditable ||
    el.tagName === 'TEXTAREA' ||
    (el.tagName === 'INPUT' &&
      !/^(button|submit|reset|checkbox|radio|color|file|image)$/.test((el as HTMLInputElement).type))
  )
}

function handle(e: Event): void {
  if (replaying || bypass.has(e)) return
  const type = e.type
  const g = active
  const samePointer = () => !g!.key && (e as PointerEvent).pointerId === (g!.e as PointerEvent).pointerId

  // Pointer holds need not move keyboard focus to the pressed element.
  if (type === 'keydown' && (e as KeyboardEvent).key === 'Escape' && live(g)) return block(e), cancel(g)
  if (type === 'pointermove') {
    const p = e as PointerEvent
    if (live(g) && samePointer()) {
      const r = g.r
      if (p.clientX < r.left - SLOP || p.clientX > r.right + SLOP ||
          p.clientY < r.top - SLOP || p.clientY > r.bottom + SLOP) cancel(g)
    }
    return
  }
  if (type === 'scroll' || type === 'blur') {
    if (live(g)) {
      const t = e.target as EventTarget
      if (type === 'scroll' ? t === document || (t as Node).contains(g.s.el) : t === window || (g.key && t === g.s.el)) {
        cancel(g)
      }
    }
    return
  }
  if (type === 'pointercancel') {
    if (live(g) && samePointer()) cancel(g)
    return
  }

  const s = find(e)
  // Released past the edge but within the slop: the press ends here too.
  if (type === 'pointerup' && live(g) && samePointer() && s !== g.s) cancel(g)
  if (!s || s.o.disabled || s.el.matches(':disabled,[aria-disabled=true]')) return
  const mine = !!g && g.s === s

  if (type === 'keydown' || type === 'keyup') {
    const k = e as KeyboardEvent
    if ((k.key !== 'Enter' && k.key !== ' ') || isText(k.target)) return
    block(e)
    if (type === 'keydown') {
      if (!k.repeat && !(mine && live(g))) start(s, k)
    } else if (mine && g.key && (g.e as KeyboardEvent).key === k.key) {
      if (g.state === 'armed') fire(g)
      else if (live(g)) cancel(g)
    }
    return
  }

  if ((e as MouseEvent).button > 0) return // secondary buttons pass through

  switch (type) {
    case 'pointerdown':
      block(e)
      if ((e as PointerEvent).isPrimary) start(s, e as PointerEvent)
      return
    case 'pointerup':
      if (mine && g.state === 'armed' && samePointer()) {
        // Deliver the press now and let the real, trusted release and click
        // through. Finish once the click has had a chance to arrive.
        to(g, 'passing')
        s.o.onComplete?.(s.el)
        if (s.o.replay !== false) down(g)
        g.timer = setTimeout(() => finish(g), 700)
        return
      }
      block(e)
      if (mine && samePointer() && live(g)) cancel(g)
      return
    case 'click':
      if (mine && g.state === 'passing') {
        clearTimeout(g.timer)
        g.timer = setTimeout(() => finish(g))
        return
      }
      if ((e as MouseEvent).detail === 0 && s.o.allowAssistiveClick !== false) return
      return block(e)
    case 'contextmenu':
      if (mine && live(g)) block(e)
      return
    default: // mousedown, mouseup, touchstart, touchend, dblclick
      if (!(mine && g.state === 'passing')) block(e)
  }
}

function start(s: Entry, e: PointerEvent | KeyboardEvent): void {
  const g = active
  if (g) {
    if (g.s === s && g.state === 'rewinding') {
      // Pressed again while rewinding: carry on from the current progress.
      g.e = e
      g.t = e.target!
      g.key = e.type === 'keydown'
      g.z = zone
      g.r = zone.getBoundingClientRect()
      for (const a of [g.a, ...g.y]) if (a) (a.playbackRate = 1), a.play()
      // Picking a rewinding hold back up is plainly a hold: announce it now.
      to(g, 'holding')
      g.st = true
      s.o.onStart?.(s.el)
      return
    }
    cleanup(g)
  }
  const n: Gesture = {
    s, e, state: 'idle', key: e.type === 'keydown', t: e.target!, z: zone, r: zone.getBoundingClientRect(),
    host: s.el, y: [],
    au: typeof s.o.sound === 'string' ? new Audio(s.o.sound) : undefined,
  }
  if (zone !== s.el) zone.setAttribute('data-hold-zone', '')
  active = n
  const { el, o } = s
  to(n, 'pressing')
  // Progress starts at the press, at its true position, and fades in over the
  // threshold (see animate), so nothing waits and nothing jumps. Only the
  // callbacks wait: a press shorter than the threshold is a tap, not a hold.
  const a = (n.a = now(animate(n)))
  a.onfinish = () => {
    if (n.state === 'pressing' || n.state === 'holding') complete(n)
    else if (n.state === 'rewinding') cleanup(n)
  }
  n.w = setTimeout(() => announce(n), o.threshold ?? 120)
  if (o.onProgress) {
    const d = o.duration ?? 800
    const tick = (): void => {
      if (active !== n || !['pressing', 'holding', 'rewinding'].includes(n.state)) return
      n.s.o.onProgress?.(Math.min(1, Number(a.currentTime ?? 0) / d), el)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
}

/**
 * Starts an animation on this frame. A new animation is otherwise "pending"
 * for a frame while the compositor picks it up, and that frame can paint
 * without it.
 */
function now(a: Animation): Animation {
  a.startTime = document.timeline.currentTime
  return a
}

/** The press outlasted the threshold: it is a hold, so tell `onStart`. */
function announce(g: Gesture): void {
  if (g.state !== 'pressing' || !to(g, 'holding')) return
  g.st = true
  g.s.o.onStart?.(g.s.el)
}

/** Starts the feedback animation. Its `finish` event is the hold timer. */
function animate(g: Gesture): Animation {
  const { el, o } = g.s
  const duration = o.duration ?? 800
  const option = o.feedback ?? 'fill'
  // The progress curve. The timer is always `duration`; only the drawing changes.
  const easing = o.steps ? `steps(${o.steps}, end)` : o.easing === 'heavy' ? 'cubic-bezier(.5,0,.75,0)' : o.easing || 'linear'
  const timing: KeyframeAnimationOptions = { duration, easing, fill: 'forwards' }
  if (option === 'none') return el.animate([{ '--hold-p': 0 }, { '--hold-p': 1 }], timing)
  // An extra style (holdin/extras, or your own): an object, or a registered name.
  // A name nobody registered falls back to the fill.
  let fx = option === 'ring' || option === 'border' ? option : 'fill'
  const plugin = typeof option === 'object' || fx !== option ? resolve<Feedback<string>>(option) : undefined

  const cs = getComputedStyle(el)
  const reduced = matchMedia(RM).matches
  let host = el
  // Replaced controls always use the overlay; skip pseudo-style resolution.
  const after = REPLACED.test(el.tagName) ? '' : getComputedStyle(el, '::after').content
  if (after !== 'none' && after !== 'normal') {
    // No usable pseudo-element: draw in a top-layer overlay over the element.
    host = g.ov = overlay(g.r)
    host.style.borderRadius = cs.borderRadius
    host.style.color = cs.color
  } else if (cs.position === 'static') {
    el.setAttribute('data-hold-pos', '')
  }
  g.host = host
  if (o.color) el.style.setProperty('--hold-c', o.color)
  // The overlay lives outside the element: hand it the color as the element
  // resolves it, so variables scoped to its ancestors and classes still apply.
  if (g.ov) host.style.setProperty('--hold-c', cs.getPropertyValue('--hold-c'))
  if (o.offset != null) host.style.setProperty('--hold-ring-offset', o.offset + 'px')
  // Feedback drawn around the element (ring, and extras like underline and glow)
  // sits on whatever is behind it, so use the element's fill or text color,
  // whichever stands out more there: a red button gets a red ring, a white one
  // its dark text color.
  // Only feedback drawn around the element needs it: skip the ancestor walk for
  // fill, border and none (the common case).
  if (plugin || fx === 'ring') {
    const bg = cs.backgroundColor
    const behind = lum(backdrop(el.parentElement))
    host.style.setProperty('--hold-g', isClear(bg) || Math.abs(lum(bg) - behind) < Math.abs(lum(cs.color) - behind) ? cs.color : bg)
  }
  const pe = '::after'
  timing.pseudoElement = pe
  // Fade in over the tap window, so a tap leaves at most a faint shimmer.
  const ramp = Math.min(duration / 2, o.threshold ?? 120)
  // Also what makes the feedback visible at all (it rests at opacity 0): with no
  // tap window it just sets the opacity on the first frame.
  const fadeIn = (to = 1) => {
    g.x = now(host.animate([{ opacity: ramp > 0 ? 0 : to }, { opacity: to }], { duration: ramp || 1, fill: 'forwards', pseudoElement: pe }))
  }

  if (plugin) {
    useCss(plugin)
    host.setAttribute('data-hold-fx', plugin.name)
    const ctx: DrawContext = {
      el, host, style: cs, timing, from: o.from, point: point(g), reduced, ramp, fadeIn,
      follow: (a) => g.y.push(now(a)),
    }
    const a = plugin.draw(ctx)
    if (a) return a
    fx = 'fill' // the style declined (text on rich content, say): fall back to the fill
  }
  host.setAttribute('data-hold-fx', fx)

  if (fx === 'ring' || fx === 'border') {
    const radius = cs.borderTopLeftRadius
    host.style.setProperty('--hold-r', radius.endsWith('%') ? radius : `calc(${radius} + var(--hold-ring-offset, 4px))`)
    // The trace starts at the chosen edge (default: top) and runs clockwise.
    const deg = { top: 0, right: 90, bottom: 180, left: 270 }[o.from as 'top']
    if (deg != null) host.style.setProperty('--hold-a', deg + 'deg')
    fadeIn()
    return host.animate([{ '--hold-p': 0 }, { '--hold-p': 1 }], timing)
  }
  const base = parseFloat(getComputedStyle(host).getPropertyValue('--hold-opacity')) || 0.22
  if (reduced) return host.animate([{ opacity: 0 }, { opacity: base }], timing)
  fadeIn(base)
  return host.animate(clip(g, o.from ?? (cs.direction === 'rtl' ? 'right' : 'left')), timing)
}

/** Keyframes that reveal the fill from an edge, or as a circle from the press point. */
function clip(g: Gesture, from: string): Keyframe[] {
  return reveal(from, g.r, point(g))
}

/** Where the press landed, relative to the element (its center for keys). */
function point(g: Gesture): [number, number] {
  const r = g.r
  const p = g.e as PointerEvent
  return g.key ? [r.width / 2, r.height / 2] : [p.clientX - r.left, p.clientY - r.top]
}

/**
 * Keyframes that reveal a box from an edge, or as a circle from a point out
 * to the farthest corner. For drawing your own clip-based styles.
 */
export function reveal(from: string, r: { width: number; height: number }, [x, y]: [number, number]): Keyframe[] {
  if (from === 'pointer') {
    const far = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y))
    return [{ clipPath: `circle(0 at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)` }]
  }
  const start = { left: '0 100% 0 0', right: '0 0 0 100%', top: '0 0 100% 0', bottom: '100% 0 0 0' }[from as 'left']
  return [{ clipPath: `inset(${start})` }, { clipPath: 'inset(0)' }]
}

function complete(g: Gesture): void {
  const { el, o } = g.s
  clearTimeout(g.w)
  announce(g) // a duration shorter than the threshold still reports its start
  if (o.haptics !== false) navigator.vibrate?.(o.haptics === true || o.haptics == null ? 10 : o.haptics)
  // A sound file (loading since the press), or a function such as `tick` from holdin/extras.
  try {
    // A string sound always has its element from the press, so else it's a function (or unset).
    if (g.au) g.s.au?.pause(), (g.s.au = g.au).play().catch(() => {})
    else (o.sound as () => void)?.()
  } catch {}
  o.onProgress?.(1, el)
  if (o.trigger === 'release') to(g, 'armed')
  else fire(g)
}

/** Delivers the original interaction, then fades the feedback out (or repeats). */
function fire(g: Gesture): void {
  const { el, o } = g.s
  if (o.repeat && o.trigger !== 'release' && to(g, 'repeating')) {
    o.onComplete?.(el)
    replay(g)
    // Keep firing while it is still held, faster each time, down to 60 ms.
    g.n = 0
    let gap = typeof o.repeat === 'number' ? o.repeat : 400
    const next = () => {
      g.timer = setTimeout(() => {
        if (g.state !== 'repeating') return
        replay(g)
        g.s.o.onRepeat?.(++g.n!, el)
        gap = Math.max(60, gap * 0.8)
        next()
      }, gap)
    }
    return next()
  }
  o.onComplete?.(el)
  replay(g)
  finish(g)
}

function replay(g: Gesture): void {
  const { el, o } = g.s
  if (o.replay === false) return
  if (g.key) replayKey(g)
  else {
    down(g)
    up(g)
  }
  if (el instanceof HTMLSelectElement) {
    try {
      el.showPicker()
    } catch {}
  }
}

/** Plays the completion effect, then cleans up. */
function finish(g: Gesture): void {
  if (!to(g, 'finishing')) return
  const o = g.s.o
  clearTimeout(g.timer)
  g.timer = undefined
  // An effect like `check` (holdin/extras) runs over the element on its own,
  // whatever the feedback; the feedback fades out alongside it.
  const done = o.done
  const effect = done && done !== 'fade' && done !== 'flash' ? resolve<DoneEffect>(done) : undefined
  const ms = effect?.run(g.s.el)
  if (o.feedback === 'none') {
    // Keep data-hold="done" and --hold-p at 1 briefly so custom styles can show it.
    g.timer = setTimeout(() => cleanup(g), ms ?? 200)
    return
  }
  const pe = '::after'
  const base = parseFloat(getComputedStyle(g.host, pe).opacity) || 0.22
  let frames: Keyframe[] = [{ opacity: base }, { opacity: 0 }]
  let duration = ms ?? 200
  if (done === 'flash') {
    // A visible pulse whatever the style: translucent feedback brightens,
    // feedback already at full strength dips and recovers.
    const peak = base < 0.5 ? Math.min(1, base * 2.5) : base * 0.25
    frames = [{ opacity: base }, { opacity: peak, offset: 0.3 }, { opacity: base, offset: 0.6 }, { opacity: 0 }]
    duration = 420
  }
  g.f = g.host.animate(frames, { duration, easing: 'ease-out', fill: 'forwards', pseudoElement: pe })
  g.f.onfinish = () => cleanup(g)
}

/** Rough relative lightness (0–1) of an rgb() color; enough to compare two colors. */
function lum(c: string): number {
  const [r = 0, g = 0, b = 0] = c.match(/[\d.]+/g)?.map(Number) ?? []
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

function cancel(g: Gesture): void {
  // Repeating: letting go just stops it.
  if (g.state === 'repeating') return finish(g)
  const announced = g.st
  if (!to(g, 'rewinding')) return
  clearTimeout(g.timer)
  clearTimeout(g.w)
  // A tap never announced a start, so it doesn't announce a cancel either.
  if (announced) g.s.o.onCancel?.(g.s.el)
  const a = g.a!
  const t = Number(a.currentTime ?? 0)
  // Nothing has rendered yet, or the snap style: remove at once. (Reversing an
  // animation with no frame yet would jump to the end and play back from full.)
  if (t <= 0 || g.s.o.cancel === 'snap') return cleanup(g)
  // Releasing should feel snappy whatever the progress: rewind in at most ~200 ms.
  const rate = Math.max(3, t / 200)
  for (const x of [a, ...g.y]) (x.playbackRate = -rate), x.play()
  // The finish event ends the rewind, but Chromium can drop it under load: clean
  // up anyway once the rewind is surely over. Pressing again moves it on, so a
  // late timer finds it no longer rewinding and leaves it alone.
  g.timer = setTimeout(() => g.state === 'rewinding' && cleanup(g), t / rate + 100)
}

function cleanup(g: Gesture): void {
  if (active === g) active = null
  clearTimeout(g.timer)
  clearTimeout(g.w)
  const started = !!g.a
  for (const a of [g.a, g.x, g.f, ...g.y]) {
    if (a) {
      a.onfinish = null
      a.cancel()
    }
  }
  const { el } = g.s
  to(g, 'idle')
  el.removeAttribute('data-hold-pos')
  el.removeAttribute('data-hold-text')
  if (g.ov) g.ov.remove()
  else el.removeAttribute('data-hold-fx')
  for (const p of PROPS) el.style.removeProperty(p)
  g.z.removeAttribute('data-hold-zone')
  // Settle progress listeners back at 0 after any hold that reported progress.
  if (started) g.s.o.onProgress?.(0, el)
}

function dispatch(t: EventTarget, e: Event): boolean {
  bypass.add(e)
  replaying = true
  try {
    return t.dispatchEvent(e)
  } finally {
    replaying = false
  }
}

function init(g: Gesture, buttons: number): PointerEventInit {
  const e = g.e as PointerEvent
  return {
    bubbles: true, cancelable: true, composed: true, view: window, buttons, button: 0, detail: 1,
    clientX: e.clientX, clientY: e.clientY,
    ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey,
    pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: true,
  }
}

function down(g: Gesture): void {
  const i = init(g, 1)
  dispatch(g.t, new PointerEvent('pointerdown', i))
  dispatch(g.t, new MouseEvent('mousedown', i))
}

function up(g: Gesture): void {
  const i = init(g, 0)
  dispatch(g.t, new PointerEvent('pointerup', i))
  dispatch(g.t, new MouseEvent('mouseup', i))
  dispatch(g.t, new MouseEvent('click', i))
}

function replayKey(g: Gesture): void {
  const e = g.e as KeyboardEvent
  const i: KeyboardEventInit = {
    bubbles: true, cancelable: true, composed: true, view: window,
    key: e.key, code: e.code, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey,
  }
  const down = dispatch(g.t, new KeyboardEvent('keydown', i))
  const up = dispatch(g.t, new KeyboardEvent('keyup', i))
  // Untrusted key events have no default action, so do what the browser would
  // have done (activate the element) unless the component handled the keys.
  if (down && up) {
    dispatch(g.t, new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window }))
  }
}

function label(s: Entry): void {
  const { el, o } = s
  if (s.lab) el.removeAttribute('aria-description')
  s.lab = o.label !== false && !el.hasAttribute('aria-description')
  if (s.lab) el.setAttribute('aria-description', (o.label as string) || 'Press and hold to activate')
}

/**
 * Make an element hold-to-activate. Returns a controller to update the
 * options, read the current state, or undo everything.
 *
 * @example
 * const ctrl = hold(document.querySelector('#delete'), { duration: 1000 })
 */
export function hold<D extends string = never>(el: HTMLElement, options: HoldOptions<D> = {}): HoldController {
  let s = registry.get(el)
  if (s) s.o = { ...defaults, ...(options as LooseOptions) }
  else {
    s = { el, o: { ...defaults, ...(options as LooseOptions) } }
    registry.set(el, s)
    if (!count++) {
      injectStyles()
      listen(true)
    }
    el.setAttribute('data-hold', 'idle')
    el.setAttribute('data-hold-state', 'idle')
  }
  const entry = s
  const refresh = () => {
    label(entry)
    if (entry.o.disabled && active?.s === entry && live(active)) cleanup(active)
  }
  refresh()
  return {
    get state() {
      return active?.s === entry ? active.state : 'idle'
    },
    update(o) {
      entry.o = { ...defaults, ...(o as LooseOptions) }
      refresh()
    },
    destroy() {
      if (registry.get(el) !== entry) return
      if (active?.s === entry) cleanup(active)
      registry.delete(el)
      el.removeAttribute('data-hold')
      el.removeAttribute('data-hold-state')
      if (entry.lab) el.removeAttribute('aria-description')
      if (!--count) listen(false)
    },
  }
}

/**
 * Set defaults for every hold, such as an app-wide duration or feedback style.
 * Each element's own options still win. Applies to holds created or updated
 * afterwards. Call with no argument to clear.
 *
 * @example
 * configure({ duration: 1000, feedback: 'ring' })
 */
export function configure<D extends string = never>(options: HoldOptions<D> = {}): void {
  defaults = options as LooseOptions
}
