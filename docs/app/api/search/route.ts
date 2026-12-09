import { createFromSource } from 'fumadocs-core/search/server'
import { source } from '@/source'

// Exported as a static file at build time; the browser searches it.
export const revalidate = false
export const { staticGET: GET } = createFromSource(source)
