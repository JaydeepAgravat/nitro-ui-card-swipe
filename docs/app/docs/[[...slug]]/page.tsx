import { DocsBody, DocsDescription, DocsPage, DocsTitle, EditOnGitHub } from 'fumadocs-ui/layouts/docs/page'
import mdxComponents from 'fumadocs-ui/mdx'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { repoUrl, siteDescription } from '@/lib/site'
import { source } from '@/source'

type Props = PageProps<'/docs/[[...slug]]'>

export const dynamicParams = false

export function generateStaticParams() {
  return source.generateParams()
}

async function getPage({ params }: Props) {
  const { slug } = await params
  const page = source.getPage(slug)
  if (page === undefined) notFound()
  return page
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const page = await getPage(props)
  return { title: page.data.title, description: page.data.description ?? siteDescription }
}

export default async function Page(props: Props) {
  const page = await getPage(props)
  const Content = page.data.body
  return (
    <DocsPage toc={page.data.toc}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <Content components={mdxComponents} />
      </DocsBody>
      <EditOnGitHub href={`${repoUrl}/blob/main/docs/content/docs/${page.path}`} />
    </DocsPage>
  )
}

