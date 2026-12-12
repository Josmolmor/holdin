import { hold as core, type HoldOptions } from 'holdit'

/**
 * Svelte action: `use:hold`. Svelte calls `update` when the options change
 * and `destroy` when the element goes away.
 *
 * @example
 * <button use:hold={{ duration: 1000 }} onclick={remove}>Delete</button>
 */
export function hold(el: HTMLElement, options: HoldOptions = {}) {
  return core(el, options)
}

/**
 * Svelte 5 attachment: `{@attach holdit(options)}`. Re-runs when the options change.
 *
 * @example
 * <button {@attach holdit({ duration: 1000 })} onclick={remove}>Delete</button>
 */
export function holdit(options: HoldOptions = {}) {
  return (el: HTMLElement) => {
    const ctrl = core(el, options)
    return () => ctrl.destroy()
  }
}

export type { HoldController, HoldFeedback, HoldOptions } from 'holdit'
