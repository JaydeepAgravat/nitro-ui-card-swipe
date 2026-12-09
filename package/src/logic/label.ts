import { clamp } from './math'
import type { Direction } from './types'

/** Label opacity changes in steps of 1/20, so a slow drag does not write opacity every frame. */
export const LABEL_STEPS = 20

/** Which label a drag at (`x`, `y`) shows: the axis further along its threshold, or `null` at rest. */
export function labelDirection(x: number, y: number, horizontalThreshold: number, verticalThreshold: number): Direction | null {
  const h = Math.abs(x) / horizontalThreshold
  const v = Math.abs(y) / verticalThreshold
  if (h === 0 && v === 0) return null
  if (h >= v) return x > 0 ? 'right' : 'left'
  return y > 0 ? 'bottom' : 'top'
}

/** Opacity for a label at `progress` (0 to 1 of its threshold), in 20 steps. Full at the threshold. */
export function labelOpacity(progress: number): number {
  return Math.round(clamp(progress, 0, 1) * LABEL_STEPS) / LABEL_STEPS
}
