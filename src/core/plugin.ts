import { addStyles } from './styles'

/** What a feedback style gets when a press starts. */
export interface DrawContext {
  /** The held element. */
  el: HTMLElement
  /** The element that carries the `::after` feedback: `el`, or an overlay for elements that can't have one. */
  host: HTMLElement
  /** `el`'s computed style at the press. */
  style: CSSStyleDeclaration
  /** Duration, curve and `pseudoElement: '::after'`: use it for the progress animation, which is the hold's timer. */
  timing: KeyframeAnimationOptions
  /** The `from` option, if any. */
  from?: string
  /** Where the press landed, in px from the element's top-left corner (its center for keyboard holds). */
  point: [x: number, y: number]
  /** The user prefers reduced motion: drop movement and scale, keep opacity. */
  reduced: boolean
  /** The tap window in ms (the `threshold` option). */
  ramp: number
  /** Fade the `::after` in over the tap window, to the given opacity (default 1). */
  fadeIn(opacity?: number): void
  /** Keep another animation in step with the progress: it rewinds and resumes with it. */
  follow(animation: Animation): void
}

/**
 * A feedback style. Draws the progress in the host's `::after` and returns the
 * progress animation (its `finish` event completes the hold), or nothing to
 * fall back to the built-in fill. `D` lists the `from` values it supports, so
 * TypeScript rejects directions the style ignores.
 */
export interface Feedback<D extends string = never, O extends boolean = boolean> {
  readonly name: string
  /** CSS added once, when the style is first used. Scope it with `[data-hold-fx=name]`. */
  readonly css?: string
  draw(ctx: DrawContext): Animation | void
  /** Type-only: the `from` values this style supports. */
  readonly from?: readonly D[]
  /**
   * Type-only: `true` when the style is drawn around the element and honors
   * the `offset` option (through the `--hold-ring-offset` variable).
   */
  readonly offset?: O
}

/** A completion effect: runs over the element and returns how long it lasts, in ms. */
export interface DoneEffect {
  readonly name: string
  run(el: HTMLElement): number
}

const registry = new Map<string, Feedback<string> | DoneEffect>()

/**
 * Make feedback styles and completion effects available by name, for options
 * that arrive as strings (HTML attributes, `holdin/auto`, `<hold-in>`).
 * Passing the object itself as an option registers it too.
 *
 * @example
 * import { register } from 'holdin'
 * import { glow, check } from 'holdin/extras'
 * register(glow, check) // now data-holdin-feedback="glow" works
 */
export function register(...items: (Feedback<string> | DoneEffect)[]): void {
  for (const item of items) registry.set(item.name, item)
}

/** Resolves an option that may be a name or the object itself, registering objects as it goes. */
export function resolve<T extends Feedback<string> | DoneEffect>(value: string | T | undefined): T | undefined {
  if (!value) return
  if (typeof value !== 'string') return registry.set(value.name, value), value
  return registry.get(value) as T | undefined
}

const added = new Set<string>()
/** Adds a style's CSS the first time it is used. */
export function useCss(fx: Feedback<string>): void {
  if (fx.css && !added.has(fx.name)) added.add(fx.name), addStyles(fx.css)
}

const CLEAR = /^rgba\(.*, 0\)$|transparent/
/** True when a computed color is fully transparent. */
export const isClear = (c: string): boolean => CLEAR.test(c)

/** The first non-transparent background at or behind an element: what a cover should be painted in. */
export function backdrop(el: Element | null): string {
  for (; el; el = el.parentElement) {
    const bg = getComputedStyle(el).backgroundColor
    if (!isClear(bg)) return bg
  }
  return 'rgb(255,255,255)'
}

/** An empty, non-interactive top-layer box over a rect: for drawing over an element without touching its DOM. */
export function overlay(r: DOMRect): HTMLElement {
  const d = document.createElement('div')
  d.setAttribute('popover', 'manual')
  d.style.cssText =
    `position:fixed;inset:auto;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;` +
    `margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;z-index:2147483647`
  document.body.append(d)
  d.showPopover?.()
  return d
}
