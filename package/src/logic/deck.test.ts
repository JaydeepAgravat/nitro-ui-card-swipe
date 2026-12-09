import { describe, expect, test } from 'bun:test'
import { cardAt, isDone, slotOf, startPosition, visibleWindow } from './deck'

const window = (position: number, length: number, count: number, infinite: boolean) => {
  const out: number[] = []
  visibleWindow(position, length, count, infinite, out)
  return out
}

describe('visibleWindow', () => {
  test('finite decks show what is left, top first', () => {
    expect(window(0, 10, 4, false)).toEqual([0, 1, 2, 3])
    expect(window(8, 10, 4, false)).toEqual([8, 9])
    expect(window(10, 10, 4, false)).toEqual([])
  })

  test('0, 1 and 2 cards (swiper-list #61)', () => {
    expect(window(0, 0, 4, false)).toEqual([])
    expect(window(0, 0, 4, true)).toEqual([])
    expect(window(0, 1, 4, false)).toEqual([0])
    expect(window(0, 1, 4, true)).toEqual([0])
    expect(window(0, 2, 4, true)).toEqual([0, 1])
  })

  test('infinite decks wrap and never show a card twice (deck-swiper #131)', () => {
    for (const length of [1, 2, 3, 4, 5, 7]) {
      for (let position = 0; position < 30; position++) {
        const cards = window(position, length, 4, true).map((p) => cardAt(p, length, true))
        expect(new Set(cards).size).toBe(cards.length)
      }
    }
  })

  test('slot keys are unique for every window, including wrapping decks', () => {
    for (const length of [3, 5, 7, 5000]) {
      for (let position = 0; position < 50; position++) {
        const slots = window(position, length, 4, true).map((p) => slotOf(p, 4))
        expect(new Set(slots).size).toBe(slots.length)
      }
    }
  })

  test('moving one card keeps every other slot key (only the gone slot is reused)', () => {
    const before = window(5, 100, 4, false).map((p) => slotOf(p, 4))
    const after = window(6, 100, 4, false).map((p) => slotOf(p, 4))
    expect(after.slice(0, 3)).toEqual(before.slice(1))
    expect(after[3]).toBe(before[0]!)
  })

  test('5,000 cards still mount only the window (B16)', () => {
    expect(window(1234, 5000, 4, false)).toHaveLength(4)
  })

  test('reuses the out array', () => {
    const out = [9, 9, 9, 9, 9, 9]
    visibleWindow(0, 2, 4, false, out)
    expect(out).toEqual([0, 1])
  })
})

describe('cardAt, isDone, startPosition', () => {
  test('cardAt wraps only when infinite', () => {
    expect(cardAt(7, 5, true)).toBe(2)
    expect(cardAt(7, 5, false)).toBe(-1)
    expect(cardAt(4, 5, false)).toBe(4)
    expect(cardAt(0, 0, true)).toBe(-1)
  })

  test('isDone', () => {
    expect(isDone(5, 5, false)).toBe(true)
    expect(isDone(4, 5, false)).toBe(false)
    expect(isDone(500, 5, true)).toBe(false)
  })

  test('startPosition clamps finite decks and wraps infinite ones', () => {
    expect(startPosition(3, 10, false)).toBe(3)
    expect(startPosition(-2, 10, false)).toBe(0)
    expect(startPosition(99, 10, false)).toBe(10)
    expect(startPosition(12, 10, true)).toBe(2)
    expect(startPosition(-1, 10, true)).toBe(9)
    expect(startPosition(Number.NaN, 10, false)).toBe(0)
    expect(startPosition(3.7, 10, false)).toBe(3)
  })
})
