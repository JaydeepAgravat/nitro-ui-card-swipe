import type { Direction, DirectionFlags } from './types'

export interface DecideConfig {
  horizontalThreshold: number
  verticalThreshold: number
  /** Points per second. A flick faster than this commits below the distance threshold. `Infinity` turns it off. */
  velocityThreshold: number
  horizontalSwipe: boolean
  verticalSwipe: boolean
  enabled: DirectionFlags
}

/** Distance in points under which the axis is picked by velocity instead of distance. */
export const AXIS_BY_VELOCITY_BELOW = 10

/**
 * What a release at (`x`, `y`) with velocity (`vx`, `vy`) does: a direction to commit, or `null` to spring back.
 *
 * The axis with the larger share of its threshold wins (the larger velocity if the card has barely moved). It commits
 * past the threshold, or on a flick that points the same way as the drag. A flick never commits against the drag.
 */
export function decide(x: number, y: number, vx: number, vy: number, config: DecideConfig): Direction | null {
  // Under 10 pt the drag is finger jitter: the axis and the flick direction come from velocity alone.
  const tiny = Math.hypot(x, y) < AXIS_BY_VELOCITY_BELOW
  let horizontal: boolean
  if (!config.verticalSwipe) horizontal = true
  else if (!config.horizontalSwipe) horizontal = false
  else if (tiny) horizontal = Math.abs(vx) >= Math.abs(vy)
  else horizontal = Math.abs(x) / config.horizontalThreshold >= Math.abs(y) / config.verticalThreshold
  if (horizontal && !config.horizontalSwipe) return null

  const d = horizontal ? x : y
  const v = horizontal ? vx : vy
  const threshold = horizontal ? config.horizontalThreshold : config.verticalThreshold
  let sign = 0
  if (Math.abs(d) > threshold) sign = Math.sign(d)
  else if (Math.abs(v) > config.velocityThreshold && (tiny || Math.sign(d) === Math.sign(v))) sign = Math.sign(v)
  if (sign === 0) return null

  const direction: Direction = horizontal ? (sign > 0 ? 'right' : 'left') : sign > 0 ? 'bottom' : 'top'
  return config.enabled[direction] ? direction : null
}
