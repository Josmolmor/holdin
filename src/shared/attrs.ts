import type { HoldOptions } from 'holdin'
import type { LooseOptions } from '../core/types'

const NUMBERS = ['duration', 'threshold', 'steps', 'offset'] as const
const STRINGS = ['feedback', 'from', 'trigger', 'color', 'easing', 'done', 'cancel'] as const
const FLAGS = ['disabled', 'replay', 'haptics', 'allowAssistiveClick', 'repeat', 'sound'] as const

type NonCallbackOption = Exclude<keyof LooseOptions, `on${string}`>
type AttrOption = (typeof NUMBERS)[number] | (typeof STRINGS)[number] | (typeof FLAGS)[number] | 'label'
type AssertExact<T extends [missing: never, extra: never]> = T
type _AllOptionsHaveAttrs = AssertExact<[Exclude<NonCallbackOption, AttrOption>, Exclude<AttrOption, NonCallbackOption>]>

/** Every option name readable from HTML, in kebab case: `allow-assistive-click`. */
export const ATTRS = [...NUMBERS, ...STRINGS, ...FLAGS, 'label'].map((k) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()))

/**
 * Builds options from HTML attributes. `get(name)` returns the attribute value
 * for a kebab-case option name, or null. Lifecycle is dispatched as `holdstart`,
 * `holdcancel`, `holdcomplete` and `holdrepeat` events on `target`.
 */
export function optionsFrom(get: (name: string) => string | null, target: EventTarget): HoldOptions {
  const o: Record<string, unknown> = {}
  const read = (k: string) => get(k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()))
  for (const k of NUMBERS) {
    const v = read(k)
    if (v) o[k] = Number(v)
  }
  for (const k of STRINGS) {
    const v = read(k)
    if (v) o[k] = v
  }
  // A flag is on when present, unless it says "false". repeat and sound may also carry a value.
  for (const k of FLAGS) {
    const v = read(k)
    if (v != null) o[k] = v === 'false' ? false : k === 'repeat' && +v ? +v : k === 'sound' && v && v !== 'true' ? v : true
  }
  const label = read('label')
  if (label != null) o.label = label === 'false' ? false : label
  for (const name of ['start', 'cancel', 'complete', 'repeat']) {
    o['on' + name[0]!.toUpperCase() + name.slice(1)] = () => target.dispatchEvent(new CustomEvent('hold' + name, { bubbles: true }))
  }
  return o as HoldOptions
}
