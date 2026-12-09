// Preallocated sample buffers, so measuring does not allocate per frame.
export class Samples {
  private readonly data: Float64Array
  count = 0

  constructor(capacity = 8192) {
    this.data = new Float64Array(capacity)
  }

  push(value: number) {
    if (this.count < this.data.length) this.data[this.count++] = value
  }

  reset() {
    this.count = 0
  }

  summary() {
    const n = this.count
    if (n === 0) return { n: 0, p50: 0, p95: 0, p99: 0, max: 0 }
    const sorted = Array.from(this.data.subarray(0, n)).sort((a, b) => a - b)
    const at = (q: number) => sorted[Math.min(n - 1, Math.floor(q * n))]!
    return { n, p50: at(0.5), p95: at(0.95), p99: at(0.99), max: sorted[n - 1]! }
  }

  /** Values above `limit`. */
  over(limit: number) {
    let count = 0
    for (let i = 0; i < this.count; i++) if (this.data[i]! > limit) count++
    return count
  }
}

export function busy(ms: number) {
  const end = performance.now() + ms
  while (performance.now() < end) {
    // spin
  }
}

export const fixed = (value: number, digits = 3) => value.toFixed(digits)
