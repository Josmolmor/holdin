import { hold as core, type HoldOptions } from 'holdin'

/**
 * Svelte action: `use:hold`. Svelte calls `update` when the options change
 * and `destroy` when the element goes away.
 *
 * @example
 * <button use:hold={{ duration: 1000 }} onclick={remove}>Delete</button>
 */
export function hold<D extends string = never>(el: HTMLElement, options: HoldOptions<D> = {}) {
  return core(el, options)
}

/**
 * Svelte 5 attachment: `{@attach holdin(options)}`. Re-runs when the options change.
 *
 * @example
 * <button {@attach holdin({ duration: 1000 })} onclick={remove}>Delete</button>
 */
export function holdin<D extends string = never>(options: HoldOptions<D> = {}) {
  return (el: HTMLElement) => {
    const ctrl = core(el, options)
    return () => ctrl.destroy()
  }
}

export type { HoldController, HoldFeedback, HoldOptions } from 'holdin'
