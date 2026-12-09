import { describe, expect, test } from 'bun:test'
import { decide, type DecideConfig } from './decide'

const all = { left: true, right: true, top: true, bottom: true }
const config: DecideConfig = {
  horizontalThreshold: 75,
  verticalThreshold: 100,
  velocityThreshold: 800,
  horizontalSwipe: true,
  verticalSwipe: true,
  enabled: all,
}

describe('decide', () => {
  test('commits past each distance threshold, springs back below', () => {
    expect(decide(76, 0, 0, 0, config)).toBe('right')
    expect(decide(-76, 0, 0, 0, config)).toBe('left')
    expect(decide(0, -101, 0, 0, config)).toBe('top')
    expect(decide(0, 101, 0, 0, config)).toBe('bottom')
    expect(decide(74, 0, 0, 0, config)).toBeNull()
    expect(decide(0, 99, 0, 0, config)).toBeNull()
  })

  test('a fast flick commits below the distance threshold', () => {
    expect(decide(30, 0, 900, 0, config)).toBe('right')
    expect(decide(0, -40, 0, -1200, config)).toBe('top')
    expect(decide(0, 0, -900, 100, config)).toBe('left')
  })

  test('a flick against the drag never commits', () => {
    expect(decide(30, 0, -2000, 0, config)).toBeNull()
    expect(decide(0, 50, 0, -2000, config)).toBeNull()
  })

  test('a flick against the drag past the threshold still commits the drag direction', () => {
    expect(decide(80, 0, -2000, 0, config)).toBe('right')
  })

  test('velocityThreshold Infinity turns flicks off', () => {
    expect(decide(30, 0, 5000, 0, { ...config, velocityThreshold: Infinity })).toBeNull()
  })

  test('the axis further along its threshold wins; ties go horizontal', () => {
    expect(decide(80, 120, 0, 0, config)).toBe('bottom') // 1.07 vs 1.2
    expect(decide(90, 110, 0, 0, config)).toBe('right') // 1.2 vs 1.1
    expect(decide(75 * 1.2, 100 * 1.2, 0, 0, config)).toBe('right')
  })

  test('under 10 pt of travel the axis comes from velocity', () => {
    expect(decide(2, 3, 100, -1000, config)).toBe('top')
    expect(decide(3, 2, 1000, 100, config)).toBe('right')
  })

  test('a disabled direction springs back, the others still commit', () => {
    for (const [direction, x, y] of [['left', -90, 0], ['right', 90, 0], ['top', 0, -120], ['bottom', 0, 120]] as const) {
      const enabled = { ...all, [direction]: false }
      expect(decide(x, y, 0, 0, { ...config, enabled })).toBeNull()
      expect(decide(-x, -y, 0, 0, { ...config, enabled })).not.toBeNull()
    }
  })

  test('with one axis off, only the other axis is considered', () => {
    const horizontalOnly = { ...config, verticalSwipe: false }
    expect(decide(80, 300, 0, 0, horizontalOnly)).toBe('right')
    expect(decide(10, 300, 0, 3000, horizontalOnly)).toBeNull()
    const verticalOnly = { ...config, horizontalSwipe: false }
    expect(decide(300, -120, 0, 0, verticalOnly)).toBe('top')
    expect(decide(300, 10, 3000, 0, verticalOnly)).toBeNull()
  })

  test('both axes off never commits', () => {
    expect(decide(500, 500, 5000, 5000, { ...config, horizontalSwipe: false, verticalSwipe: false })).toBeNull()
  })
})
