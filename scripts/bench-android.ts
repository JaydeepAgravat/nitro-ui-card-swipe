// Android drag bench (B5, B7): 20 one-second drags with `adb shell input swipe`, framed by `dumpsys gfxinfo`.
// Run after `maestro test -e KIND=<kind> example/e2e/bench-setup.yaml` has the bench open.
//   bun scripts/bench-android.ts --device emulator-5554 --kind plain --out bench/gfx-android-35-plain-day6.json
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

const { values } = parseArgs({
  options: { device: { type: 'string', default: 'emulator-5554' }, kind: { type: 'string', default: 'plain' }, out: { type: 'string' }, drags: { type: 'string', default: '20' } },
})
const PKG = 'com.example.cardswipeexample'
const adb = (...args: string[]) => new TextDecoder().decode(Bun.spawnSync(['adb', '-s', values.device!, ...args]).stdout)

const size = adb('shell', 'wm', 'size').match(/(\d+)x(\d+)/)!
const [w, h] = [Number(size[1]), Number(size[2])]
const y = Math.round(h * 0.42)

adb('shell', 'dumpsys', 'gfxinfo', PKG, 'reset')
for (let i = 0; i < Number(values.drags); i++) {
  adb('shell', 'input', 'swipe', String(Math.round(w * 0.25)), String(y), String(Math.round(w * 0.85)), String(y + 20), '1000')
  await Bun.sleep(700)
}
const gfx = adb('shell', 'dumpsys', 'gfxinfo', PKG)
const stats = adb('shell', 'dumpsys', 'gfxinfo', PKG, 'framestats')

const num = (re: RegExp) => Number(gfx.match(re)?.[1] ?? NaN)
// framestats rows: FLAGS, INTENDED_VSYNC (index 1) ... FRAME_COMPLETED (index 13), in ns.
const header = stats.split('\n').find((l) => l.startsWith('Flags,'))?.split(',') ?? []
const iv = header.indexOf('IntendedVsync')
const fc = header.indexOf('FrameCompleted')
const latencies: number[] = []
for (const line of stats.split('\n')) {
  const cols = line.split(',')
  if (cols.length < header.length - 1 || cols[0] !== '0') continue
  const ms = (Number(cols[fc]) - Number(cols[iv])) / 1e6
  if (ms > 0 && ms < 1000) latencies.push(ms)
}
latencies.sort((a, b) => a - b)
const pct = (q: number) => latencies[Math.min(latencies.length - 1, Math.floor(q * latencies.length))] ?? NaN

const result = {
  device: values.device,
  kind: values.kind,
  date: new Date().toISOString().slice(0, 10),
  frames: num(/Total frames rendered: (\d+)/),
  janky: num(/Janky frames: (\d+)/),
  jankyPercent: Number(gfx.match(/Janky frames: \d+ \(([\d.]+)%\)/)?.[1] ?? NaN),
  p50: num(/50th percentile: (\d+)ms/),
  p90: num(/90th percentile: (\d+)ms/),
  p95: num(/95th percentile: (\d+)ms/),
  p99: num(/99th percentile: (\d+)ms/),
  // B7: input to frame. framestats keeps only the last 120 frames.
  inputToFrame: { frames: latencies.length, p50: pct(0.5), p95: pct(0.95) },
}
console.log(JSON.stringify(result, null, 2))
if (values.out) writeFileSync(values.out, JSON.stringify(result, null, 2) + '\n')
