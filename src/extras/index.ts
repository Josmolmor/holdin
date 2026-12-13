import { backdrop, overlay, reveal, type DoneEffect, type Feedback } from 'holdin'

/**
 * Extra feedback styles and effects. Each is a separate export, so a bundler
 * keeps only the ones you import: the core stays small for everyone else.
 *
 * @example
 * import { glow, check, tick } from 'holdin/extras'
 * hold(button, { feedback: glow, done: check, sound: tick })
 */

type Edge = 'left' | 'right' | 'top' | 'bottom'

/** A line that grows along the bottom edge, in the color that stands out against the page. Suits links. */
export const underline: Feedback<'left' | 'right', true> = {
  name: 'underline',
  css:
    '[data-hold-fx=underline]::after{top:auto;bottom:calc(-1*var(--hold-ring-offset,3px));height:var(--hold-ring-width,2px);border-radius:1px;' +
    'background:var(--hold-c,var(--hold-g));transform-origin:var(--hold-x,left)}',
  draw({ host, timing, from, reduced, fadeIn }) {
    host.style.setProperty('--hold-x', from === 'right' ? 'right' : 'left')
    if (reduced) return host.animate([{ opacity: 0 }, { opacity: 1 }], timing)
    fadeIn()
    return host.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], timing)
  },
}

/** The element squeezes slightly while a glow in its own color grows around it. No direction. */
export const glow: Feedback = {
  name: 'glow',
  css:
    '[data-hold-fx=glow]::after{background:none;' +
    'box-shadow:0 0 0 calc(var(--hold-p)*var(--hold-glow,8px)) color-mix(in srgb,var(--hold-c,var(--hold-g)) 35%,#0000)}',
  draw({ el, host, timing, reduced, fadeIn, follow }) {
    if (!reduced) follow(el.animate([{ scale: 1 }, { scale: 0.96 }], { ...timing, pseudoElement: undefined }))
    fadeIn()
    return host.animate([{ '--hold-p': 0 }, { '--hold-p': 1 }], timing)
  },
}

/**
 * The label dims as the hold begins, and a full-strength copy fills back in
 * over it (in `color`, if set). Plain-text elements only: anything with
 * markup inside falls back to the fill.
 */
export const text: Feedback<Edge | 'pointer'> = {
  name: 'text',
  css:
    '[data-hold-fx=text]::after{content:attr(data-hold-text);background:none;color:var(--hold-c,var(--hold-t));' +
    'display:flex;align-items:center;justify-content:inherit;padding:inherit;font:inherit;letter-spacing:inherit;' +
    'line-height:inherit;text-align:inherit;white-space:inherit;box-sizing:border-box}',
  draw({ el, host, style, timing, from, point, reduced, ramp, fadeIn, follow }) {
    const label = el.textContent!.trim()
    if (host !== el || el.childElementCount || !label) return // decline: the core draws the fill
    el.setAttribute('data-hold-text', label)
    host.style.setProperty('--hold-t', style.color)
    follow(el.animate([{ color: style.color }, { color: `color-mix(in srgb, ${style.color} 40%, transparent)` }], { duration: ramp || 1, fill: 'forwards' }))
    if (reduced) return host.animate([{ opacity: 0 }, { opacity: 1 }], timing)
    fadeIn()
    const side = from ?? (style.direction === 'rtl' ? 'right' : 'left')
    return host.animate(reveal(side, el.getBoundingClientRect(), point), timing)
  },
}

/**
 * On completion: covers the element in its own fill color (or whatever is
 * behind it) and draws a check mark on top, which pops in, holds and fades.
 * Works with any feedback, including `none`.
 */
export const check: DoneEffect = {
  name: 'check',
  run(el) {
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    const ck = overlay(r)
    const size = Math.min(24, r.height * 0.6)
    Object.assign(ck.style, {
      display: 'grid',
      placeItems: 'center',
      color: cs.color,
      background: backdrop(el),
      borderRadius: cs.borderRadius,
    })
    ck.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`
    const timing = { duration: 700, easing: 'ease-out', fill: 'forwards' } as const
    ck.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], timing).onfinish = () =>
      ck.remove()
    const s = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0.8
    ck.firstElementChild!.animate([{ scale: s }, { scale: 1, offset: 0.3 }, { scale: 1 }], timing)
    return 700
  },
}

let audio: AudioContext | undefined

/** A short, crisp tick (Web Audio, no file to load), for the `sound` option. */
export function tick(): void {
  const ac = (audio ??= new AudioContext())
  ac.resume() // a context made outside a gesture may start suspended
  const t = ac.currentTime
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  // A bright click that drops in pitch, like a mechanical switch.
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(1800, t)
  osc.frequency.exponentialRampToValueAtTime(700, t + 0.04)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.22, t + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07)
  osc.connect(gain).connect(ac.destination)
  osc.start(t)
  osc.stop(t + 0.08)
}
