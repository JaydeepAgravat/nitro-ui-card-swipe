// The freeze test (B11), from nitro-ui-loader-kit. The bench's clock only ticks while JavaScript runs. With
// "Block flight 1500ms" and Auto 100, JS blocks 50 ms after each commit while the card is still flying. This script
// takes screenshots in a loop, hashes each region of interest per frame, and counts, for every region, the frames
// in which it changed while the clock did not: motion the platform drew without JS.
//
//   bun scripts/freeze-test.ts --android emulator-5554 --frames 40 --regions regions.json --out bench/freeze-android-35-day6.json
//   bun scripts/freeze-test.ts --ios <udid> ...
//
// regions.json: { "counter": [x0, y0, x1, y1], "<name>": [x0, y0, x1, y1], ... } in screenshot pixels.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

const { values } = parseArgs({
  options: {
    android: { type: 'string' },
    ios: { type: 'string' },
    frames: { type: 'string', default: '36' },
    regions: { type: 'string' },
    out: { type: 'string' },
    label: { type: 'string' },
  },
})
if (!values.regions || (!values.android && !values.ios)) throw new Error('Pass --regions and --android <serial> or --ios <udid>.')
const regions: Record<string, [number, number, number, number]> = JSON.parse(readFileSync(values.regions, 'utf8'))
const dir = mkdtempSync(join(tmpdir(), 'freeze-'))

function capture(path: string) {
  if (values.android) {
    const result = Bun.spawnSync(['adb', '-s', values.android, 'exec-out', 'screencap', '-p'])
    writeFileSync(path, result.stdout)
  } else {
    Bun.spawnSync(['xcrun', 'simctl', 'io', values.ios!, 'screenshot', '--type=png', path])
  }
}

function regionHash(path: string, [x0, y0, x1, y1]: [number, number, number, number]): string {
  const crop = `${path}.crop.png`
  Bun.spawnSync(['sips', '-c', String(y1 - y0), String(x1 - x0), '--cropOffset', String(y0), String(x0), path, '--out', crop])
  const hash = Bun.hash(readFileSync(crop)).toString(16)
  rmSync(crop)
  return hash
}

// Capture first, compare after, so frames are as close together as the screenshot tool allows.
const count = Number(values.frames)
const paths = Array.from({ length: count }, (_, i) => join(dir, `f${String(i).padStart(3, '0')}.png`))
for (const path of paths) capture(path)
const frames = paths.map((path) => Object.fromEntries(Object.entries(regions).map(([name, box]) => [name, regionHash(path, box)])))
rmSync(dir, { recursive: true })

const names = Object.keys(regions).filter((n) => n !== 'counter')
const result: Record<string, { movedWhileFrozen: number; frozenFrames: number; movedWhileRunning: number; runningFrames: number }> = {}
for (const name of names) result[name] = { movedWhileFrozen: 0, frozenFrames: 0, movedWhileRunning: 0, runningFrames: 0 }
for (let i = 1; i < frames.length; i++) {
  const frozen = frames[i]!.counter === frames[i - 1]!.counter
  for (const name of names) {
    const moved = frames[i]![name] !== frames[i - 1]![name]
    const r = result[name]!
    if (frozen) { r.frozenFrames++; if (moved) r.movedWhileFrozen++ }
    else { r.runningFrames++; if (moved) r.movedWhileRunning++ }
  }
}
for (const [name, r] of Object.entries(result)) {
  console.log(`${name.padEnd(22)} moved in ${r.movedWhileFrozen}/${r.frozenFrames} frozen frames, ${r.movedWhileRunning}/${r.runningFrames} running frames`)
}
if (values.out) {
  const report = { label: values.label ?? (values.android ? `android ${values.android}` : `ios ${values.ios}`), date: new Date().toISOString(), build: 'release', device: 'emulator/simulator', result }
  writeFileSync(values.out, JSON.stringify(report, null, 2) + '\n')
}
