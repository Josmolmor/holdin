import { hold, type HoldController } from 'holdin'
import { ATTRS, optionsFrom } from '../shared/attrs'

/**
 * Registers `<hold-in>`, a wrapper element that makes its first child
 * hold-to-activate. Options are plain attributes (`duration="900"`,
 * `feedback="ring"`); lifecycle arrives as `holdstart`, `holdcancel`,
 * `holdcomplete` and `holdrepeat` events on the wrapper. The wrapper uses
 * `display: contents`, so it doesn't affect layout.
 *
 * @example
 * define()
 * // <hold-in duration="900"><button>Delete</button></hold-in>
 */
export function define(name = 'hold-in'): void {
  if (customElements.get(name)) return
  customElements.define(
    name,
    class extends HTMLElement {
      static observedAttributes = ATTRS
      #ctrl?: HoldController
      #target?: Element
      #watch?: MutationObserver

      #options() {
        return optionsFrom((k) => this.getAttribute(k), this)
      }

      // Follows the first child: parsed later, replaced, or removed.
      #attach() {
        const child = this.firstElementChild
        if (child === this.#target) return
        this.#ctrl?.destroy()
        this.#target = child ?? undefined
        this.#ctrl = child instanceof HTMLElement ? hold(child, this.#options()) : undefined
      }

      connectedCallback() {
        this.style.display = 'contents'
        this.#attach()
        this.#watch = new MutationObserver(() => this.#attach())
        this.#watch.observe(this, { childList: true })
      }

      disconnectedCallback() {
        this.#watch?.disconnect()
        this.#ctrl?.destroy()
        this.#ctrl = this.#target = undefined
      }

      attributeChangedCallback() {
        this.#ctrl?.update(this.#options())
      }
    },
  )
}

export type { HoldController, HoldFeedback, HoldOptions } from 'holdin'
