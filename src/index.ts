export { configure, hold, reveal } from './core/hold'
export { NEXT, type HoldState } from './core/machine'
export { backdrop, overlay, register, type DoneEffect, type DrawContext, type Feedback } from './core/plugin'
export type {
  BaseOptions,
  FeedbackOptions,
  HoldController,
  HoldFeedback,
  HoldOptions,
  TriggerOptions,
} from './core/types'
