import { useCallback, useEffect, useReducer, useRef } from 'react'

/**
 * The demo's small state machines, made explicit.
 *
 * Most of them are one shape: a resting state, a state an action moves to,
 * and a timer that moves back. Copy (idle → copied → idle), a confirmation
 * (idle → done → idle). `useTimed` names the states and owns the timer, so
 * components don't juggle booleans and setTimeout ids.
 */

/** idle ──fire──▶ active ──after `ms`──▶ idle. Firing again while active restarts the timer. */
export function useTimed<Active extends string, Idle extends string>(idle: Idle, active: Active, ms: number) {
  const [state, dispatch] = useReducer((_: Idle | Active, next: Idle | Active) => next, idle)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const fire = useCallback(() => {
    dispatch(active)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => dispatch(idle), ms)
  }, [active, idle, ms])
  return [state, fire] as const
}
