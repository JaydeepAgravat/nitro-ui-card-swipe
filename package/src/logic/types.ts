export type Direction = 'left' | 'right' | 'top' | 'bottom'

export const DIRECTIONS: readonly Direction[] = ['left', 'right', 'top', 'bottom']

/** Which directions may commit. A direction set to `false` springs back. */
export type DirectionFlags = Readonly<Record<Direction, boolean>>

/** Placement written by `place`. A plain object reused across frames, so a drag allocates nothing. */
export interface Placement {
  tx: number
  ty: number
  rotation: number
  scale: number
}

export function placement(): Placement {
  return { tx: 0, ty: 0, rotation: 0, scale: 1 }
}
