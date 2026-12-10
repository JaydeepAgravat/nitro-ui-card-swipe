import { createMDX } from 'fumadocs-mdx/next'
import { fileURLToPath } from 'node:url'

// The repo root, so the playground can import the package's own logic from ../package/src/logic.
const root = fileURLToPath(new URL('..', import.meta.url))
const withMDX = createMDX()

// A static export for GitHub Pages. The site lives under /nitro-ui-card-swipe there;
// DOCS_BASE_PATH is empty for local development.
const basePath = process.env.DOCS_BASE_PATH ?? ''

export default withMDX({
  output: 'export',
  basePath: basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  turbopack: { root: root },
})
