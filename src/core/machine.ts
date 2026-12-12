/**
 * The lifecycle of one press, as an explicit state machine.
 *
 *   idle ──press──▶ pressing ──threshold──▶ holding ──complete──▶ finishing ──▶ idle
 *                     │                       │  ├─(trigger: 'release')─▶ armed ──let go──▶ passing ──▶ finishing
 *                     │                       │  │                          └──key up──────────────────▶ finishing
 *                     │                       │  └─(repeat)────────────▶ repeating ──let go──▶ finishing
 *                     └──let go / leave──▶ rewinding ◀──let go / leave──┘
 *                                            │  └──press again──▶ holding
 *                                            └──rewound──▶ idle
 *
 * - pressing:  drawn (fading in over the tap window), but not yet announced: it may still be a tap
 * - holding:   past the threshold; `onStart` has fired
 * - armed:     release mode: complete, waiting for the user to let go
 * - passing:   release mode: the real, trusted release and click are passing through
 * - repeating: complete and still held, firing again on a timer
 * - rewinding: let go early; the progress runs back (or snaps away)
 * - finishing: the completion effect is playing out
 *
 * Any state can drop straight to idle: a new press elsewhere, `destroy()`, or a snap.
 */
export type HoldState =
  | 'idle'
  | 'pressing'
  | 'holding'
  | 'armed'
  | 'passing'
  | 'repeating'
  | 'rewinding'
  | 'finishing'

/** Every move the machine allows. Anything else is refused. */
export const NEXT: Record<HoldState, readonly HoldState[]> = {
  idle: ['pressing'],
  pressing: ['holding', 'rewinding', 'idle'],
  holding: ['armed', 'repeating', 'finishing', 'rewinding', 'idle'],
  armed: ['passing', 'finishing', 'rewinding', 'idle'], // finishing: a key let go (no click to wait for)
  passing: ['finishing', 'idle'],
  repeating: ['finishing', 'idle'],
  rewinding: ['holding', 'idle'],
  finishing: ['idle'],
}

/** A press is under way: leaving the element, scrolling or Escape cancels it. */
export const LIVE: readonly HoldState[] = ['pressing', 'holding', 'armed', 'repeating']

/**
 * The coarse, stable state written to `data-hold` for styling:
 * `holding` while pressed, `done` once complete, otherwise `idle`.
 * The exact state is on `data-hold-state`.
 */
export const COARSE: Record<HoldState, 'idle' | 'holding' | 'done'> = {
  idle: 'idle',
  pressing: 'holding',
  holding: 'holding',
  armed: 'done',
  passing: 'done',
  repeating: 'done',
  rewinding: 'idle',
  finishing: 'done',
}
