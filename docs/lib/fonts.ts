import { Hedvig_Letters_Serif, IBM_Plex_Mono } from 'next/font/google'

// The NitroUI docs' fonts: Switzer for text, Hedvig Letters Serif for headings, IBM Plex Mono for code.
// Switzer comes from Fontshare as a stylesheet, because its license does not allow committing the files.

export const plexMono = IBM_Plex_Mono({ weight: ['400', '500'], subsets: ['latin'], variable: '--font-plex-mono' })
export const hedvig = Hedvig_Letters_Serif({ subsets: ['latin'], variable: '--font-hedvig' })

export const switzerStylesheet = 'https://api.fontshare.com/v2/css?f[]=switzer@400,500,600,700&display=swap'
