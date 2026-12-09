import { describe, expect, test } from 'bun:test'
import { labelDirection, labelOpacity } from './label'

describe('labels', () => {
  test('direction follows the axis further along its threshold', () => {
    expect(labelDirection(0, 0, 75, 100)).toBeNull()
    expect(labelDirection(30, 10, 75, 100)).toBe('right')
    expect(labelDirection(-30, 10, 75, 100)).toBe('left')
    expect(labelDirection(10, -60, 75, 100)).toBe('top')
    expect(labelDirection(10, 60, 75, 100)).toBe('bottom')
  })

  test('opacity is quantized to 20 steps and clamped', () => {
    expect(labelOpacity(0)).toBe(0)
    expect(labelOpacity(0.51)).toBe(0.5)
    expect(labelOpacity(0.53)).toBe(0.55)
    expect(labelOpacity(1.7)).toBe(1)
    expect(labelOpacity(-1)).toBe(0)
    const values = new Set<number>()
    for (let p = 0; p <= 1; p += 0.001) values.add(labelOpacity(p))
    expect(values.size).toBe(21)
  })
})
