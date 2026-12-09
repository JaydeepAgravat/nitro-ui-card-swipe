// Positions and indices.
//
// `position` counts commits since the deck started (minus undos). It only wraps through `cardAt`, so slot keys
// (`position % slots`) stay unique even when an infinite deck's length is not a multiple of the slot count.
// Public indices (`cardAt`) always refer to the `cards` array (invariant 5).

/** The card shown at `position`, or -1 when a finite deck has run out. */
export function cardAt(position: number, length: number, infinite: boolean): number {
  if (length <= 0 || position < 0) return -1
  if (infinite) return position % length
  return position < length ? position : -1
}

/** The React key slot for `position`. */
export function slotOf(position: number, slots: number): number {
  return position % slots
}

/**
 * Positions mounted for a deck whose top is at `position`: up to `count`, top first, never the same card twice.
 * Writes into `out` and returns how many it wrote.
 */
export function visibleWindow(position: number, length: number, count: number, infinite: boolean, out: number[]): number {
  let n = 0
  const max = infinite ? Math.min(count, length) : Math.min(count, length - position)
  for (let i = 0; i < max; i++) out[n++] = position + i
  out.length = n
  return n
}

/** Whether a finite deck has been swiped through. */
export function isDone(position: number, length: number, infinite: boolean): boolean {
  return infinite ? length === 0 : position >= length
}

/** Clamp a requested start or jump index into the deck. Infinite decks wrap. */
export function startPosition(index: number, length: number, infinite: boolean): number {
  if (length <= 0 || !Number.isFinite(index)) return 0
  const i = Math.trunc(index)
  if (infinite) return ((i % length) + length) % length
  return i < 0 ? 0 : i > length ? length : i
}
