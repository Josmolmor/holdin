'use client'
import {
  Children,
  cloneElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  version,
  type ReactElement,
  type Ref,
  type RefCallback,
} from 'react'
import { hold, type HoldController, type HoldOptions } from 'holdit'

const useIsoLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect
const REACT_19 = parseInt(version) >= 19

/**
 * Returns a ref callback that makes the referenced element hold-to-activate.
 * Options can change on every render; callbacks always see the latest values.
 *
 * @example
 * const ref = useHold({ duration: 1000 })
 * return <button ref={ref} onClick={remove}>Delete</button>
 */
export function useHold<T extends HTMLElement = HTMLElement>(options: HoldOptions = {}): RefCallback<T> {
  const ctrl = useRef<HoldController | null>(null)
  const latest = useRef(options)
  useIsoLayoutEffect(() => {
    latest.current = options
    ctrl.current?.update(options)
  })
  return useCallback((el: T | null) => {
    ctrl.current?.destroy()
    // Only DOM elements can hold; a class component instance (say) can't.
    ctrl.current = el instanceof HTMLElement ? hold(el, latest.current) : null
  }, [])
}

/** Bundlers replace `process.env.NODE_ENV`; without one, treat it as development. */
const DEV = typeof process === 'undefined' || process.env.NODE_ENV !== 'production'

export type HoldProps = HoldOptions & {
  /** A single element that forwards its ref to a DOM element. */
  children: ReactElement
}

/**
 * Makes its only child hold-to-activate. It renders no extra DOM: the hold is
 * attached to the child's own element through its ref.
 *
 * @example
 * <Hold duration={1000}>
 *   <Button onClick={remove}>Delete</Button>
 * </Hold>
 */
export function Hold({ children, ...options }: HoldProps): ReactElement {
  const ref = useHold(options)
  const attached = useRef<unknown>(null)
  const child = Children.only(children) as ReactElement<{ ref?: Ref<HTMLElement> }>
  const childRef = REACT_19 ? child.props.ref : (child as unknown as { ref?: Ref<HTMLElement> }).ref
  const merged = useMemo(
    () => mergeRefs<HTMLElement>((el) => ((attached.current = el), ref(el)), childRef),
    [ref, childRef],
  )
  // The commonest "it does nothing": a child component that doesn't pass the ref
  // on to a DOM element. Say so, instead of failing silently.
  useEffect(() => {
    if (DEV && !(attached.current instanceof HTMLElement)) {
      console.warn(
        'holdit: <Hold> could not attach to its child, so it does nothing. ' +
          'The child must pass its `ref` to a DOM element: in React 19, accept `ref` as a prop and put it on ' +
          'the element; in React 18, wrap the component in `forwardRef`. Native elements like <button> work as they are.',
      )
    }
  }, [])
  return cloneElement(child, { ref: merged })
}

function mergeRefs<T>(a: RefCallback<T>, b: Ref<T> | undefined): RefCallback<T> {
  if (!b) return a
  return (el) => {
    a(el)
    if (typeof b === 'function') b(el)
    else (b as { current: T | null }).current = el
  }
}

export type { HoldController, HoldFeedback, HoldOptions } from 'holdit'
