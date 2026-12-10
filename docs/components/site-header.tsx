import Link from 'next/link'
import { Logo } from '@/components/logo'
import { npmUrl, repoUrl } from '@/lib/site'

export function SiteHeader({ active }: { active?: 'playground' }) {
  return (
    <header className="sticky top-0 z-40 border-b border-fd-border/70 bg-fd-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-[1480px] items-center gap-6 px-4 lg:px-6">
        <Link href="/" className="text-[15px]">
          <Logo />
        </Link>
        <nav className="ml-auto flex items-center gap-1 text-sm">
          <Link href="/docs" className="rounded-md px-3 py-1.5 text-fd-muted-foreground hover:text-fd-foreground">
            Docs
          </Link>
          <Link
            href="/playground"
            className={`rounded-md px-3 py-1.5 ${active === 'playground' ? 'text-fd-primary' : 'text-fd-muted-foreground hover:text-fd-foreground'}`}
          >
            Playground
          </Link>
          <a href={repoUrl} className="hidden rounded-md px-3 py-1.5 text-fd-muted-foreground hover:text-fd-foreground sm:block">
            GitHub
          </a>
          <a href={npmUrl} className="hidden rounded-md px-3 py-1.5 text-fd-muted-foreground hover:text-fd-foreground sm:block">
            npm
          </a>
        </nav>
      </div>
    </header>
  )
}
