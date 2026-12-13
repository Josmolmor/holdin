import type { HoldState } from './machine'
import type { DoneEffect, Feedback } from './plugin'

/** The built-in feedback styles. More (underline, glow, text) come from `holdin/extras`. */
export type HoldFeedback = 'fill' | 'ring' | 'border' | 'none'

/** Options that combine freely with everything else. */
export interface BaseOptions {
  /** How long the element must be held, in milliseconds. Default `800`. */
  duration?: number
  /**
   * The tap window, in milliseconds. Progress starts at the press but fades in
   * over this time, so a tap leaves only a faint shimmer while a hold shows its
   * real progress from the first frame. `onStart` and `onCancel` fire only for
   * presses longer than this, so taps don't produce callbacks. Default `120`;
   * `0` shows the feedback at full strength at once and calls `onStart` on press.
   */
  threshold?: number
  /**
   * The progress curve. `'linear'` (default) shows time honestly; `'heavy'`
   * starts slow and speeds up, for a weightier, more deliberate feel; any CSS
   * easing also works. The hold always takes exactly `duration`.
   */
  easing?: 'linear' | 'heavy' | (string & {})
  /** Show progress in this many discrete stages, for staged confirmation. */
  steps?: number
  /** What the feedback does when released early. Default `'rewind'` (quickly runs back); `'snap'` removes it at once. */
  cancel?: 'rewind' | 'snap'
  /** Play a sound on completion: a file URL (loaded from the press on; load errors are ignored), or a function such as `tick` from `holdin/extras`. Default off. */
  sound?: string | (() => void)
  /**
   * Feedback color. Defaults to the element's text color for feedback drawn on
   * it (fill, border, text), and to its fill color, where it has one, for
   * feedback drawn around it (ring, underline, glow).
   */
  color?: string
  /**
   * Replay the original interaction (pointer, mouse and click events, or keys)
   * on the element when the hold completes. Default `true`. Set it to `false`
   * when `onComplete` performs the action itself.
   */
  replay?: boolean
  /** Turn the hold off: interactions pass straight through. Default `false`. */
  disabled?: boolean
  /**
   * Let clicks with `detail === 0` through without a hold. Assistive
   * technology and `element.click()` produce these. Default `true`.
   */
  allowAssistiveClick?: boolean
  /**
   * Accessible hint set as `aria-description`. Default
   * `'Press and hold to activate'`; `false` sets none.
   */
  label?: string | false
  /** Vibrate on completion where supported: `true` (default) for a short tap, or a vibration pattern in ms. */
  haptics?: boolean | number | number[]
  onStart?: (el: HTMLElement) => void
  /** Called on every animation frame while a hold is in progress, with 0 to 1. */
  onProgress?: (progress: number, el: HTMLElement) => void
  onCancel?: (el: HTMLElement) => void
  onComplete?: (el: HTMLElement) => void
  /** With `repeat`: called on each repeat after the first completion, with the repeat count. */
  onRepeat?: (count: number, el: HTMLElement) => void
  /**
   * Called on every move of the press's state machine (see `HoldState`), for
   * debugging, analytics or driving your own UI. The same state is on the
   * element's `data-hold-state` attribute.
   */
  onState?: (state: HoldState, previous: HoldState, el: HTMLElement) => void
}

export interface HoldController {
  /** Where the current press is in its lifecycle (`'idle'` between presses). */
  readonly state: HoldState
  /** Replace the options. Takes effect from the next hold. */
  update<D extends string = never>(options: HoldOptions<D>): void
  /** Remove the hold behavior and everything it added to the element. */
  destroy(): void
}

/** Every option whose meaning depends on another one, documented once. */
interface Paired {
  /**
   * Progress feedback. Default `'fill'`.
   * - `'fill'`: a translucent wipe in the element's text color, clipped to its shape
   * - `'ring'`: a ring tracing the element's outline, just outside it
   * - `'border'`: the same trace, inside the element's edge (never clipped by a parent)
   * - `'none'`: no visuals; style `[data-hold]` and `--hold-p` (0 to 1) yourself
   * - a style object, such as `underline`, `glow` or `text` from `holdin/extras`, or your own
   */
  feedback?: HoldFeedback | Feedback<string>
  /**
   * Where the progress starts. `fill` grows from this edge; `ring` and
   * `border` start tracing here and run clockwise. `'pointer'` (fill): a
   * circle spreads from where the press landed, or from the center for
   * keyboard holds. Defaults: `fill` starts at the reading start (`'left'`, or
   * `'right'` on right-to-left pages), `ring` at `'top'`. Extra styles declare
   * the directions they support.
   */
  from?: 'left' | 'right' | 'top' | 'bottom' | 'pointer'
  /**
   * Keep firing while still held after completing, faster each time (down to
   * 60 ms), like a stepper's + button. `true` starts at 400 ms between repeats;
   * a number sets that first gap. Ignored with `trigger: 'release'`.
   */
  repeat?: boolean | number
  /**
   * Gap between the element and feedback drawn around it, in pixels: the
   * `ring`, or `underline` from `holdin/extras`. Negative values pull it inward.
   * Defaults: 4 for `ring`, 3 for `underline`. Same as setting the
   * `--hold-ring-offset` CSS variable.
   */
  offset?: number
  /** What happens on completion. Default `'fade'`; `'flash'` pulses first; or an effect such as `check` from `holdin/extras`. */
  done?: 'fade' | 'flash' | DoneEffect
  /**
   * When the original interaction is delivered. Default `'complete'`.
   * - `complete`: as soon as the hold finishes
   * - `release`: when the user lets go after the hold has finished (the real,
   *   trusted pointer up and click reach the component)
   */
  trigger?: 'complete' | 'release'
}

type Edge = 'left' | 'right' | 'top' | 'bottom'
type Done = Paired['done']

/**
 * Feedback and the options that pair with it. Only combinations that do
 * something are allowed:
 * - `from: 'pointer'` needs `fill`; `none` has no direction; a style object
 *   allows exactly the directions it declares (`glow`: none, `underline`:
 *   left or right, `text`: any edge or the pointer).
 * - `done: 'flash'` needs something drawn, so not with `none`.
 * - `offset` needs feedback drawn around the element: `ring`, or a style that
 *   declares it (`underline`).
 *
 * `D` is inferred from the style object you pass, so call `hold()` (or render
 * `<Hold>`) with the options inline to get the direction check.
 */
export type FeedbackOptions<D extends string = string> =
  | (Pick<Paired, 'feedback' | 'from' | 'done'> & { feedback?: 'fill'; from?: Edge | 'pointer'; offset?: never })
  | (Pick<Paired, 'feedback' | 'from' | 'done' | 'offset'> & { feedback: 'ring'; from?: Edge })
  | (Pick<Paired, 'feedback' | 'from' | 'done'> & { feedback: 'border'; from?: Edge; offset?: never })
  | (Pick<Paired, 'feedback' | 'done'> & { feedback: 'none'; from?: never; offset?: never; done?: Exclude<Done, 'flash'> })
  // NoInfer: the allowed directions come from the style alone, never from the `from` you wrote.
  | (Pick<Paired, 'feedback' | 'done' | 'offset'> & { feedback: Feedback<D, true>; from?: NoInfer<D> })
  | (Pick<Paired, 'feedback' | 'done'> & { feedback: Feedback<D>; from?: NoInfer<D>; offset?: never })

/** Trigger and what pairs with it: `repeat` keeps firing while held, so it needs `trigger: 'complete'`. */
export type TriggerOptions =
  | (Pick<Paired, 'trigger' | 'repeat'> & { trigger?: 'complete' })
  | (Pick<Paired, 'trigger'> & { trigger: 'release'; repeat?: never })

/** All options for a hold. `D`: the directions of the feedback style passed, when it's an object. */
export type HoldOptions<D extends string = string> = BaseOptions & FeedbackOptions<D> & TriggerOptions

/**
 * The same options with no pairing rules: what the core works with internally,
 * once defaults and element options are merged.
 */
export type LooseOptions = BaseOptions &
  Partial<Omit<Paired, 'feedback' | 'done'>> & {
    feedback?: string | Feedback<string>
    done?: string | DoneEffect
  }
