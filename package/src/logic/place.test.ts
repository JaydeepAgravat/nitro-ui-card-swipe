import { describe, expect, test } from 'bun:test'
import { dragProgress, place, rest, type PlaceConfig } from './place'
import { placement } from './types'

const config: PlaceConfig = {
  width: 300,
  height: 400,
  horizontalThreshold: 75,
  verticalThreshold: 100,
  maxRotation: 10,
  stackScale: 0.05,
  stackSeparation: 10,
}

describe('place', () => {
  test('top card follows the finger and rotates up to maxRotation at half the width', () => {
    const out = place(0, 75, -20, config, placement())
    expect(out).toEqual({ tx: 75, ty: -20, rotation: 5, scale: 1 })
    expect(place(0, 400, 0, config, out).rotation).toBe(10)
    expect(place(0, -400, 0, config, out).rotation).toBe(-10)
  })

  test('maxRotation 0 turns rotation off', () => {
    expect(place(0, 150, 0, { ...config, maxRotation: 0 }, placement()).rotation).toBe(0)
  })

  test('back cards move up one position as the drag reaches the threshold', () => {
    const out = placement()
    for (const [x, progress] of [[0, 0], [37.5, 0.5], [75, 1], [300, 1]] as const) {
      expect(dragProgress(x, 0, config)).toBe(progress)
      place(1, x, 0, config, out)
      expect(out.scale).toBeCloseTo(1 - 0.05 * (1 - progress))
      expect(out.ty).toBeCloseTo((10 + 400 * 0.05 / 2) * (1 - progress))
      place(2, x, 0, config, out)
      expect(out.scale).toBeCloseTo(1 - 0.05 * (2 - progress))
    }
  })

  test('progress uses the axis further along its own threshold', () => {
    expect(dragProgress(30, -80, config)).toBe(0.8)
    expect(dragProgress(60, -10, config)).toBe(0.8)
  })

  test('invariant 3: the top card never scales and back cards never rotate', () => {
    const out = placement()
    for (let x = -500; x <= 500; x += 37) {
      for (let y = -500; y <= 500; y += 41) {
        expect(place(0, x, y, config, out).scale).toBe(1)
        expect(place(1, x, y, config, out).rotation).toBe(0)
        expect(place(2, x, y, config, out).rotation).toBe(0)
      }
    }
  })

  test('zero width does not produce NaN', () => {
    const out = place(0, 10, 10, { ...config, width: 0 }, placement())
    expect(out.rotation).toBe(0)
  })

  test('a back card peeks out stackSeparation points below the card in front', () => {
    const front = rest(1, config, placement())
    const back = rest(2, config, placement())
    const bottom = (p: { ty: number; scale: number }) => p.ty + (400 * p.scale) / 2
    expect(bottom(front) - 200).toBeCloseTo(10)
    expect(bottom(back) - bottom(front)).toBeCloseTo(10)
  })

  test('rest never goes above the top position', () => {
    expect(rest(-1, config, placement())).toEqual({ tx: 0, ty: 0, rotation: 0, scale: 1 })
  })
})
