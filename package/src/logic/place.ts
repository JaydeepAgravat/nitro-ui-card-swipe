import { clamp } from './math'
import type { Placement } from './types'

export interface PlaceConfig {
  /** Container size in points. */
  width: number
  height: number
  horizontalThreshold: number
  verticalThreshold: number
  /** Degrees, reached at half the container width. */
  maxRotation: number
  /** Scale lost per stack position. */
  stackScale: number
  /** Points each card peeks out below the one in front of it. */
  stackSeparation: number
}

/** How far the top card is towards a commit, 0 to 1, on whichever axis is further along. */
export function dragProgress(x: number, y: number, config: PlaceConfig): number {
  const h = config.horizontalThreshold > 0 ? Math.abs(x) / config.horizontalThreshold : 0
  const v = config.verticalThreshold > 0 ? Math.abs(y) / config.verticalThreshold : 0
  return clamp(h > v ? h : v, 0, 1)
}

/**
 * Where the card at `depth` sits while the top card is dragged to (`x`, `y`). Writes into `out`.
 *
 * Depth 0 (the top card) translates and rotates, scale stays 1. Cards behind it scale and translate, rotation stays
 * 0. A view never gets both rotation and scale (invariant 3), because on iOS setting scale on a rotated view goes
 * through Core Animation key paths.
 */
export function place(depth: number, x: number, y: number, config: PlaceConfig, out: Placement): Placement {
  if (depth <= 0) {
    out.tx = x
    out.ty = y
    out.rotation = config.width > 0 ? config.maxRotation * clamp(x / (config.width / 2), -1, 1) : 0
    out.scale = 1
    return out
  }
  return rest(depth - dragProgress(x, y, config), config, out)
}

/** A card behind the top at a (possibly fractional) stack position. Position 0 is where the top card rests. */
export function rest(position: number, config: PlaceConfig, out: Placement): Placement {
  const p = position < 0 ? 0 : position
  out.tx = 0
  // Scaling about the centre pulls the bottom edge up by half the lost height, so move down by that too: the
  // card then shows `stackSeparation` points below the one in front.
  out.ty = p * (config.stackSeparation + (config.height * config.stackScale) / 2)
  out.rotation = 0
  out.scale = 1 - config.stackScale * p
  return out
}
