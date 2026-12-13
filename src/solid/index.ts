import { createEffect, onCleanup } from 'solid-js'
import { hold as core, type HoldController, type HoldOptions } from 'holdin'

/**
 * Solid 2 ref directive. Pass options, or an accessor so they stay reactive.
 *
 * @example
 * <button ref={hold({ duration: 1000 })} onClick={remove}>Delete</button>
 * <button ref={hold(() => ({ duration: duration() }))} onClick={remove}>Delete</button>
 */
export function hold<D extends string = never>(options: HoldOptions<D> | (() => HoldOptions<D>) = {}) {
  const read = typeof options === 'function' ? options : () => options
  let ctrl: HoldController | undefined
  // Setup phase (owned): follow the options and clean up with the owner.
  createEffect(read, (value) => {
    ctrl?.update(value)
  })
  onCleanup(() => ctrl?.destroy())
  // Apply phase: attach to the element.
  return (el: HTMLElement) => {
    ctrl = core(el, read())
  }
}

export type { HoldController, HoldFeedback, HoldOptions } from 'holdin'
