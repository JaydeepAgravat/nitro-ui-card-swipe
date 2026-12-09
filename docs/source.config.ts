import { defineConfig, defineDocs } from 'fumadocs-mdx/config'

export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    // Each page as Markdown too, for llms.txt and llms-full.txt.
    postprocess: { includeProcessedMarkdown: { headingIds: false } },
  },
})

export default defineConfig()
