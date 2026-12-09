import { clamp } from './math'
import type { Direction } from './types'

/** Fly-outs never go slower than this, in points per second, so a slow release still leaves briskly. */
export const MIN_FLY_SPEED = 1200
export const MIN_FLY_DURATION = 0.15
/** Rotation at the end of a fly-out, as a multiple of `maxRotation`. */
export const EXIT_ROTATION = 1.5
/** Points past the edge, so antialiasing and shadows are gone too. */
export const EXIT_MARGIN = 16

const UNIT: Record<Direction, readonly [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  top: [0, -1],
  bottom: [0, 1],
}

export interface Vector {
  x: number
  y: number
}

/**
 * The direction a committed card leaves in. The release velocity if it is fast and roughly agrees with the
 * decision, else the drag direction if it agrees, else straight out along the decided axis.
 */
export function exitVector(direction: Direction, x: number, y: number, vx: number, vy: number, out: Vector): Vector {
  const [ux, uy] = UNIT[direction]
  const speed = Math.hypot(vx, vy)
  if (speed > 300 && (vx * ux + vy * uy) / speed > 0.5) {
    out.x = vx / speed
    out.y = vy / speed
    return out
  }
  const length = Math.hypot(x, y)
  if (length > 20 && (x * ux + y * uy) / length > 0.5) {
    out.x = x / length
    out.y = y / length
    return out
  }
  out.x = ux
  out.y = uy
  return out
}

/**
 * Where a card that fills a `width` x `height` container, now at offset (`x`, `y`) and rotated by up to
 * `rotation` degrees, must travel along unit vector `u` so its rotated bounds are fully outside the container.
 */
export function exitPoint(
  x: number,
  y: number,
  u: Vector,
  width: number,
  height: number,
  rotation: number,
  out: Vector,
): Vector {
  const r = (Math.abs(rotation) * Math.PI) / 180
  const cos = Math.abs(Math.cos(r))
  const sin = Math.abs(Math.sin(r))
  // Offset at which the rotated bounding box no longer overlaps the container, per axis.
  const clearX = width / 2 + (width * cos + height * sin) / 2 + EXIT_MARGIN
  const clearY = height / 2 + (width * sin + height * cos) / 2 + EXIT_MARGIN
  let s = Infinity
  if (u.x !== 0) {
    const t = (Math.sign(u.x) * clearX - x) / u.x
    if (t < s) s = t
  }
  if (u.y !== 0) {
    const t = (Math.sign(u.y) * clearY - y) / u.y
    if (t < s) s = t
  }
  if (!Number.isFinite(s) || s < 0) s = 0
  out.x = x + u.x * s
  out.y = y + u.y * s
  return out
}

/** Seconds for a fly-out over `distance` points at release `speed`: about finger speed, within the limits. */
export function flyDuration(distance: number, speed: number, maxDuration: number): number {
  const max = maxDuration > MIN_FLY_DURATION ? maxDuration : MIN_FLY_DURATION
  return clamp(distance / Math.max(speed, MIN_FLY_SPEED), MIN_FLY_DURATION, max)
}
