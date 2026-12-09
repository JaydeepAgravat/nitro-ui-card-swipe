// Budget B15: what the package costs an app. Exits 1 over any limit, so CI fails.
//
//   bun scripts/size.ts [--out bench/size.json]
//
// JS: the root entry bundled and minified (production JSX, as in an app's release bundle) with react and NitroUI left external (the app has them already).
// Tarball: `npm pack --dry-run` of package/, which also proves no native folders are shipped.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { gzipSync } from 'node:zlib'

const LIMIT = { jsMin: 15 * 1024, jsGzip: 6 * 1024, tarball: 30 * 1024 }

const { values } = parseArgs({ options: { out: { type: 'string' } } })
const root = resolve(import.meta.dir, '..')
const pkg = resolve(root, 'package')

const result = await Bun.build({
  entrypoints: [resolve(pkg, 'src/index.ts')],
  minify: true,
  target: 'browser',
  external: ['react', 'react/jsx-runtime', 'nitro-ui-renderer', 'nitro-ui-renderer/*', 'nitro-ui-core', 'nitro-core'],
})
if (!result.success) throw new Error(result.logs.join('\n'))
const code = await result.outputs[0]!.text()
const jsMin = code.length
const jsGzip = gzipSync(code).length

const pack = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: pkg, encoding: 'utf8' }))[0] as {
  size: number
  files: { path: string }[]
}
const native = pack.files.filter((f) => /^(ios|android)\/|\.(swift|kt|mm?|cpp|hpp)$|nitro\.json|Package\.swift/.test(f.path))

const rows: [string, number, number][] = [
  ['JS minified', jsMin, LIMIT.jsMin],
  ['JS gzip', jsGzip, LIMIT.jsGzip],
  ['npm tarball', pack.size, LIMIT.tarball],
]
let failed = native.length > 0
for (const [name, bytes, limit] of rows) {
  const ok = bytes <= limit
  if (!ok) failed = true
  console.log(`${ok ? 'ok  ' : 'OVER'} ${name.padEnd(12)} ${String(bytes).padStart(7)} B  (limit ${limit} B)`)
}
console.log(`${native.length === 0 ? 'ok  ' : 'OVER'} native files ${String(native.length).padStart(7)}    (limit 0)`)
console.log(`     files        ${pack.files.map((f) => f.path).join(', ')}`)

if (values.out) {
  writeFileSync(resolve(root, values.out), `${JSON.stringify({ jsMin, jsGzip, tarball: pack.size, files: pack.files.length }, null, 2)}\n`)
}
if (failed) process.exit(1)
