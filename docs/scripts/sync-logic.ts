// Copies the package's pure logic (package/src/logic, tests left out) into lib/deck-logic, so the playground runs
// the same code as the package. Next's root stays docs/, which dev mode needs. Runs before dev, build and typecheck.
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const from = join(import.meta.dir, '../../package/src/logic')
const to = join(import.meta.dir, '../lib/deck-logic')
rmSync(to, { recursive: true, force: true })
mkdirSync(to, { recursive: true })
for (const file of readdirSync(from)) {
  if (file.endsWith('.ts') && !file.endsWith('.test.ts')) copyFileSync(join(from, file), join(to, file))
}
