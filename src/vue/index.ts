import type { ObjectDirective } from 'vue'
import { hold, type HoldController, type HoldOptions } from 'holdit'

/** A duration in ms, or full options. */
export type HoldBinding = HoldOptions | number | undefined

const controllers = new WeakMap<HTMLElement, HoldController>()
const options = (v: HoldBinding): HoldOptions => (typeof v === 'number' ? { duration: v } : (v ?? {}))

/**
 * Vue directive. In `<script setup>`, importing it as `vHold` makes `v-hold`
 * available in the template; elsewhere, register it with `app.directive('hold', vHold)`.
 *
 * @example
 * <button v-hold="{ duration: 1000 }" @click="remove">Delete</button>
 * <button v-hold="1000" @click="remove">Delete</button>
 */
export const vHold: ObjectDirective<HTMLElement, HoldBinding> = {
  mounted(el, { value }) {
    controllers.set(el, hold(el, options(value)))
  },
  updated(el, { value }) {
    controllers.get(el)?.update(options(value))
  },
  beforeUnmount(el) {
    controllers.get(el)?.destroy()
    controllers.delete(el)
  },
}

export type { HoldController, HoldFeedback, HoldOptions } from 'holdit'
