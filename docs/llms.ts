import { siteDescription, siteName, siteUrl } from '@/lib/site'
import { source } from '@/source'
import type { InferPageType } from 'fumadocs-core/source'
import { flattenTree, type Node } from 'fumadocs-core/page-tree'

// The docs as Markdown for language models: llms.txt (an index) and llms-full.txt
// (every page in sidebar order). Adapted from the NitroUI docs (MIT).

type Page = InferPageType<typeof source>

async function pageMarkdown(page: Page) {
  const content = await page.data.getText('processed')
  const parts = [`# ${page.data.title}`, `URL: ${siteUrl}${page.url}/`, page.data.description, content.trim()]
  return `${parts.filter((part) => part !== undefined).join('\n\n')}\n`
}

export function llmsIndex() {
  const lines = [`# ${siteName}`, '', `> ${siteDescription}`, '', `All pages in one file: ${siteUrl}/llms-full.txt`]
  for (const section of sections()) {
    lines.push('', `## ${section.title}`, '')
    for (const page of section.pages) {
      const link = `[${page.data.title}](${siteUrl}${page.url}/)`
      lines.push(page.data.description === undefined ? `- ${link}` : `- ${link}: ${page.data.description}`)
    }
  }
  return `${lines.join('\n')}\n`
}

export async function llmsFull() {
  const pages = await Promise.all(sections().flatMap((section) => section.pages.map(pageMarkdown)))
  return pages.join('\n---\n\n')
}

// The root of the page tree is a flat list where each separator starts a sidebar section.
function sections() {
  const result: { title: string; nodes: Node[] }[] = []
  for (const node of source.pageTree.children) {
    if (node.type === 'separator') {
      result.push({ title: typeof node.name === 'string' ? node.name : '', nodes: [] })
      continue
    }
    const section = result.at(-1)
    if (section === undefined) throw new Error('The docs sidebar must start with a section separator.')
    section.nodes.push(node)
  }
  return result.map((section) => ({
    title: section.title,
    pages: flattenTree(section.nodes).flatMap((item) => source.getNodePage(item) ?? []),
  }))
}
