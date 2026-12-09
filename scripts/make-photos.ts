// Makes the bench's photo cards: synthetic 900x1350 JPEGs (gradients, shapes and grain), so the bench decodes
// real photo-sized images without shipping anyone's photos. macOS only (uses `sips`).
//   bun scripts/make-photos.ts
import { rmSync, writeFileSync } from 'node:fs'

const W = 900
const H = 1350
const palettes = [
  [[255, 140, 60], [80, 30, 120]],
  [[40, 160, 220], [10, 40, 70]],
  [[120, 200, 90], [20, 60, 40]],
  [[240, 90, 140], [40, 20, 60]],
]
let seed = 7
const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32)

palettes.forEach(([a, b], n) => {
  const row = W * 3
  const header = Buffer.alloc(54)
  header.write('BM')
  header.writeUInt32LE(54 + row * H, 2)
  header.writeUInt32LE(54, 10)
  header.writeUInt32LE(40, 14)
  header.writeInt32LE(W, 18)
  header.writeInt32LE(-H, 22)
  header.writeUInt16LE(1, 26)
  header.writeUInt16LE(24, 28)
  const pixels = Buffer.alloc(row * H)
  const circles = Array.from({ length: 6 }, () => ({ x: rand() * W, y: rand() * H, r: 80 + rand() * 260, k: rand() }))
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = (y / H) * 0.8 + (x / W) * 0.2
      let light = 0
      for (const c of circles) {
        const d = Math.hypot(x - c.x, y - c.y)
        if (d < c.r) light += (1 - d / c.r) * 0.35 * c.k
      }
      const grain = (rand() - 0.5) * 18
      const i = y * row + x * 3
      for (let ch = 0; ch < 3; ch++) {
        const v = a![ch]! * (1 - t) + b![ch]! * t + light * 255 + grain
        pixels[i + (2 - ch)] = Math.max(0, Math.min(255, v))
      }
    }
  }
  const bmp = `example/src/assets/photo${n}.bmp`
  writeFileSync(bmp, Buffer.concat([header, pixels]))
  Bun.spawnSync(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '75', bmp, '--out', `example/src/assets/photo${n}.jpg`])
  rmSync(bmp)
})
