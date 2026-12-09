import { RootProvider } from 'fumadocs-ui/provider/next'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { hedvig, plexMono, switzerStylesheet } from '@/lib/fonts'
import { basePath, siteDescription, siteName, siteUrl } from '@/lib/site'
import './global.css'

export const metadata: Metadata = {
  metadataBase: new URL(`${siteUrl}/`),
  title: { default: siteName, template: `%s | ${siteName}` },
  description: siteDescription,
  applicationName: siteName,
  // Files in public/ are not prefixed with the base path by Next, so the URL carries it.
  icons: { icon: { url: `${basePath}/icon.svg`, type: 'image/svg+xml', sizes: 'any' } },
}

/** The browser chrome in the page colour, cream or dark brown. */
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f0e8' },
    { media: '(prefers-color-scheme: dark)', color: '#1a120e' },
  ],
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The font variables sit on <html>, where Tailwind's font tokens read them.
    <html lang="en" className={`${plexMono.variable} ${hedvig.variable}`} suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col">
        <link rel="stylesheet" href={switzerStylesheet} precedence="default" />
        {/* GitHub Pages has no server, so search runs on an index exported at build time. */}
        <RootProvider search={{ options: { type: 'static', api: `${basePath}/api/search` } }}>{children}</RootProvider>
      </body>
    </html>
  )
}
