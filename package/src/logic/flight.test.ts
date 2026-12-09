import { describe, expect, test } from 'bun:test'
import { EXIT_ROTATION, exitPoint, exitVector, flyDuration, MIN_FLY_DURATION, type Vector } from './flight'

const v = (): Vector => ({ x: 0, y: 0 })

/** Whether a w x h card centred at (cx, cy) relative to the container centre, rotated by deg, misses the container. */
function outside(cx: number, cy: number, w: number, h: number, deg: number): boolean {
  const r = (deg * Math.PI) / 180
  const halfW = (w * Math.abs(Math.cos(r)) + h * Math.abs(Math.sin(r))) / 2
  const halfH = (w * Math.abs(Math.sin(r)) + h * Math.abs(Math.cos(r))) / 2
  return Math.abs(cx) - halfW >= w / 2 || Math.abs(cy) - halfH >= h / 2
}

describe('exitVector', () => {
  test('follows a fast release that agrees with the decision', () => {
    const u = exitVector('right', 50, 0, 1000, 600, v())
    expect(u.x).toBeCloseTo(1000 / Math.hypot(1000, 600))
    expect(u.y).toBeCloseTo(600 / Math.hypot(1000, 600))
  })

  test('falls back to the drag direction, then to the axis', () => {
    const drag = exitVector('right', 100, 40, 0, 0, v())
    expect(drag.x).toBeCloseTo(100 / Math.hypot(100, 40))
    expect(exitVector('left', 100, 0, 2000, 0, v())).toEqual({ x: -1, y: 0 })
    expect(exitVector('top', 0, 0, 0, 0, v())).toEqual({ x: 0, y: -1 })
  })
})

describe('exitPoint', () => {
  test('is outside the container for any angle, start and card size', () => {
    const p = v()
    for (const [w, h] of [[300, 450], [450, 300], [100, 100], [354, 577]] as const) {
      for (let a = 0; a < 360; a += 7) {
        const u = { x: Math.cos((a * Math.PI) / 180), y: Math.sin((a * Math.PI) / 180) }
        for (const [x, y] of [[0, 0], [80, -40], [-200, 300]] as const) {
          const rotation = 10 * EXIT_ROTATION
          exitPoint(x, y, u, w, h, rotation, p)
          expect(outside(p.x, p.y, w, h, rotation)).toBe(true)
        }
      }
    }
  })

  test('does not travel backwards when the card is already out', () => {
    const p = exitPoint(2000, 0, { x: 1, y: 0 }, 300, 450, 15, v())
    expect(p).toEqual({ x: 2000, y: 0 })
  })
})

describe('flyDuration (B10)', () => {
  test('stays within 0.15 s and the maximum', () => {
    expect(flyDuration(10, 0, 0.3)).toBe(MIN_FLY_DURATION)
    expect(flyDuration(2000, 0, 0.3)).toBe(0.3)
    expect(flyDuration(2000, 100000, 0.3)).toBe(MIN_FLY_DURATION)
  })

  test('a flick (2,000 pt/s or faster) over a phone-width deck lands between 150 and 220 ms', () => {
    for (const speed of [2000, 3000, 5000]) {
      const d = flyDuration(400, speed, 0.3)
      expect(d).toBeGreaterThanOrEqual(0.15)
      expect(d).toBeLessThanOrEqual(0.22)
    }
  })

  test('a maximum below the minimum is raised to the minimum', () => {
    expect(flyDuration(400, 0, 0.05)).toBe(MIN_FLY_DURATION)
  })
})
