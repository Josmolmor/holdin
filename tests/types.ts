/**
 * Type tests, checked by `pnpm typecheck`: every pairing the matrix found to do
 * nothing is a compile error (an unused @ts-expect-error fails the check, so a
 * regression that allows one again is caught), and every useful one compiles.
 *
 * Directions of extra styles are inferred from the style object, so these are
 * written as inline hold() calls, the way apps use them.
 */
import { configure, hold } from 'holdin'
import { check, glow, text, tick, underline } from 'holdin/extras'
import { useHold } from 'holdin/react'
import { hold as solidHold } from 'holdin/solid'
import { hold as svelteHold, holdin as svelteHoldin } from 'holdin/svelte'

declare const el: HTMLElement

export function allowed() {
  hold(el, {})
  hold(el, { feedback: 'fill', from: 'pointer', done: 'flash' })
  hold(el, { feedback: 'ring', from: 'left', done: check })
  hold(el, { feedback: 'border', from: 'bottom' })
  hold(el, { feedback: 'none', done: check, cancel: 'snap', steps: 3 })
  hold(el, { feedback: text, from: 'pointer' })
  hold(el, { feedback: text, from: 'bottom' })
  hold(el, { feedback: underline, from: 'right' })
  hold(el, { feedback: 'ring', offset: 8 })
  hold(el, { feedback: underline, offset: -1 })
  hold(el, { feedback: glow, done: 'flash', sound: tick })
  hold(el, { trigger: 'release', done: 'flash' })
  hold(el, { trigger: 'complete', repeat: 250 })
  hold(el, { repeat: true, sound: '/click.mp3' })
}

export function disallowed() {
  // @ts-expect-error -- headless draws nothing, so there is nothing to flash
  hold(el, { feedback: 'none', done: 'flash' })
  // @ts-expect-error -- headless progress has no direction
  hold(el, { feedback: 'none', from: 'left' })
  // @ts-expect-error -- ring and border trace the outline: a press point is for the fill
  hold(el, { feedback: 'ring', from: 'pointer' })
  // @ts-expect-error -- glow grows evenly all round: no direction
  hold(el, { feedback: glow, from: 'top' })
  // @ts-expect-error -- an underline runs left or right
  hold(el, { feedback: underline, from: 'top' })
  // @ts-expect-error -- repeat fires while still held; release mode fires on letting go
  hold(el, { trigger: 'release', repeat: true })
  // @ts-expect-error -- the fill is drawn on the element: there is no gap to set
  hold(el, { offset: 6 })
  // @ts-expect-error -- border is drawn inside the edge
  hold(el, { feedback: 'border', offset: 6 })
  // @ts-expect-error -- glow grows from the edge by its own reach (--hold-glow)
  hold(el, { feedback: glow, offset: 6 })
  // @ts-expect-error -- extra styles are imported objects, so a missing import is caught
  hold(el, { feedback: 'glow' })
}

// The README's custom feedback example, kept compiling so the documented plugin API can't drift.
import type { Feedback } from 'holdin'
export const topBar: Feedback<'left' | 'right'> = {
  name: 'top-bar',
  css: '[data-hold-fx=top-bar]::after{bottom:auto;height:3px;opacity:1;transform-origin:var(--o,left)}',
  draw({ host, timing, from, fadeIn }) {
    host.style.setProperty('--o', from === 'right' ? 'right' : 'left')
    fadeIn()
    return host.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], timing)
  },
}
export function customStyle() {
  hold(el, { feedback: topBar, from: 'right' })
  // @ts-expect-error -- the style declares left and right only
  hold(el, { feedback: topBar, from: 'top' })
  // @ts-expect-error -- the style doesn't declare offset support
  hold(el, { feedback: topBar, offset: 2 })
}

export function adaptersAndUpdates() {
  const ctrl = hold(el)
  ctrl.update({ feedback: underline, from: 'right', offset: 4 })
  // @ts-expect-error -- glow has no direction
  ctrl.update({ feedback: glow, from: 'top' })
  // @ts-expect-error -- underline runs left or right only
  ctrl.update({ feedback: underline, from: 'top' })

  configure({ feedback: underline, from: 'left', offset: 2 })
  // @ts-expect-error -- glow has no direction
  configure({ feedback: glow, from: 'top' })
  // @ts-expect-error -- underline runs left or right only
  configure({ feedback: underline, from: 'top' })

  useHold({ feedback: underline, from: 'right', offset: 2 })
  // An explicit element type leaves the direction unchecked rather than rejecting extras.
  useHold<HTMLButtonElement>({ feedback: underline, from: 'right' })
  // @ts-expect-error -- glow has no direction
  useHold({ feedback: glow, from: 'top' })
  // @ts-expect-error -- underline runs left or right only
  useHold({ feedback: underline, from: 'top' })

  svelteHold(el, { feedback: underline, from: 'left' })
  // @ts-expect-error -- glow has no direction
  svelteHold(el, { feedback: glow, from: 'top' })
  svelteHoldin({ feedback: underline, from: 'right' })
  // @ts-expect-error -- underline runs left or right only
  svelteHoldin({ feedback: underline, from: 'top' })

  solidHold({ feedback: underline, from: 'right' })
  solidHold(() => ({ feedback: underline, from: 'left' }))
  // @ts-expect-error -- glow has no direction
  solidHold({ feedback: glow, from: 'top' })
  // @ts-expect-error -- underline runs left or right only
  solidHold(() => ({ feedback: underline, from: 'top' }))
}
