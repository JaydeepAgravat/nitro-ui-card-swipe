import { ArrowRight, Gauge, Layers, MousePointer2, Repeat, ScrollText, Tag, Undo2, Zap } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { CodeTabs, HeroDeck } from '@/components/home'
import { InstallCommand } from '@/components/deck/ui'
import { Mark } from '@/components/logo'
import { SiteHeader } from '@/components/site-header'
import { repoUrl } from '@/lib/site'

const STATS = [
  { value: '0', unit: 'bytes', label: 'of native code. No rebuild.' },
  { value: '0', unit: 'renders', label: 'while a card is dragged' },
  { value: '7', unit: 'calls', label: 'to native per drag frame' },
  { value: '4', unit: 'views', label: 'mounted for 5 or 5,000 cards' },
  { value: '5.5', unit: 'KB', label: 'gzipped JavaScript' },
]

const FEATURES: { icon: ReactNode; title: string; body: string }[] = [
  {
    icon: <Zap className="size-5" />,
    title: 'Flick to commit',
    body: 'A short, fast drag counts, like in the apps people already use. Only in the direction the card was moving.',
  },
  {
    icon: <Layers className="size-5" />,
    title: 'Two cards in flight',
    body: 'The next card is draggable the moment you let go. Nobody waits for an animation.',
  },
  {
    icon: <Undo2 className="size-5" />,
    title: 'Undo from where it left',
    body: 'swipeBack() springs the last card back along its exit path. 20 steps of history.',
  },
  {
    icon: <Tag className="size-5" />,
    title: 'Overlay labels',
    body: 'LIKE, NOPE, SAVE or any view you render, fading in as the card heads that way.',
  },
  {
    icon: <ScrollText className="size-5" />,
    title: 'Plays well with scrolling',
    body: 'Turn off one axis and drags along it never start on the deck, so the page scrolls.',
  },
  {
    icon: <Repeat className="size-5" />,
    title: 'Infinite or load more',
    body: 'Start over at the end, or append cards in onSwipedAll. The deck stays on the same card when cards change.',
  },
]

const PERF = [
  ['JavaScript per drag frame, p95', '0.27 ms', '0.19 ms'],
  ['Window commit after a swipe, p95', '0.36 ms', '1.43 ms'],
  ['Mounting a 3-card deck, over 3 plain views', '+0.22 ms', '+0.14 ms'],
  ['React renders during a drag', '0', '0'],
  ['Views mounted for 5,000 cards', '4', '4'],
]

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-col">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="hero-glow pointer-events-none absolute inset-0" />
          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-6 pb-20 pt-14 lg:grid-cols-[1.1fr_1fr] lg:pt-20">
            <div className="flex min-w-0 flex-col gap-7">
              <div className="flex w-fit items-center gap-2 rounded-full border bg-fd-card/70 px-3 py-1 text-xs font-medium text-fd-muted-foreground backdrop-blur">
                <Mark className="size-4" /> For NitroUI · Pure TypeScript · MIT
              </div>
              <h1 className="font-display text-5xl leading-[1.02] tracking-tight md:text-6xl lg:text-[68px]">
                A card deck that keeps up with the <span className="italic text-fd-primary">finger</span>.
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-fd-muted-foreground">
                Swipe left, right, up or down. Drags move native views straight from the gesture, with no React renders, and the next
                card is ready before the last one has left.
              </p>
              <InstallCommand className="max-w-md" />
              <div className="flex flex-wrap gap-3 text-sm font-medium">
                <Link href="/playground" className="inline-flex items-center gap-2 rounded-xl bg-fd-primary px-5 py-3 text-fd-primary-foreground shadow-[0_10px_24px_-10px_rgba(217,74,0,0.7)] transition hover:brightness-110">
                  <MousePointer2 className="size-4" /> Open the playground
                </Link>
                <Link href="/docs/quick-start" className="inline-flex items-center gap-2 rounded-xl border bg-fd-card px-5 py-3 transition hover:bg-fd-muted">
                  Quick start <ArrowRight className="size-4" />
                </Link>
              </div>
            </div>
            <HeroDeck />
          </div>
        </section>

        {/* Numbers */}
        <section className="border-y bg-fd-card/60">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px px-6 sm:grid-cols-3 lg:grid-cols-5">
            {STATS.map((s) => (
              <div key={s.label} className="px-2 py-8 text-center">
                <div className="font-display text-5xl tracking-tight">
                  {s.value}
                  <span className="ml-1.5 font-sans text-base font-medium text-fd-muted-foreground">{s.unit}</span>
                </div>
                <div className="mt-2 text-sm text-fd-muted-foreground">{s.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section className="mx-auto w-full max-w-6xl px-6 py-24">
          <SectionTitle eyebrow="What it does" title="Everything a swipe deck needs, nothing in the drag path." />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="group rounded-2xl border bg-fd-card p-6 transition hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-28px_rgba(60,30,10,0.45)]">
                <div className="grid size-10 place-items-center rounded-xl bg-fd-primary/10 text-fd-primary">{f.icon}</div>
                <div className="mt-4 text-lg font-semibold tracking-tight">{f.title}</div>
                <p className="mt-1.5 text-sm leading-relaxed text-fd-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Code */}
        <section className="border-t bg-fd-card/40">
          <div className="mx-auto grid w-full max-w-6xl items-start gap-12 px-6 py-24 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="flex flex-col gap-5 lg:sticky lg:top-24">
              <SectionTitle eyebrow="Usage" title="Names you already know." />
              <p className="leading-relaxed text-fd-muted-foreground">
                Props and callbacks follow react-native-deck-swiper and rn-swiper-list, so moving over is mostly a find and replace.
              </p>
              <div className="flex flex-col gap-2 text-sm">
                <Link href="/docs/guides/from-react-native-deck-swiper" className="group flex items-center justify-between rounded-xl border bg-fd-card px-4 py-3 hover:bg-fd-muted">
                  From react-native-deck-swiper <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
                </Link>
                <Link href="/docs/guides/from-rn-swiper-list" className="group flex items-center justify-between rounded-xl border bg-fd-card px-4 py-3 hover:bg-fd-muted">
                  From rn-swiper-list <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
                </Link>
                <Link href="/playground" className="group flex items-center justify-between rounded-xl border border-fd-primary/40 bg-fd-primary/5 px-4 py-3 text-fd-primary hover:bg-fd-primary/10">
                  Build your config in the playground <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
            <CodeTabs />
          </div>
        </section>

        {/* Performance */}
        <section className="mx-auto w-full max-w-6xl px-6 py-24">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="flex flex-col gap-5">
              <SectionTitle eyebrow="Measured, not promised" title="The numbers, with the device next to them." />
              <p className="leading-relaxed text-fd-muted-foreground">
                Release builds on 2026-12-09, iPhone 17 simulator (iOS 26) and Android 15 emulator. No frame-rate claims until it has
                run on a phone.
              </p>
              <Link href="/docs/performance" className="inline-flex w-fit items-center gap-2 text-sm font-medium text-fd-primary">
                <Gauge className="size-4" /> How it stays fast
              </Link>
            </div>
            <div className="overflow-hidden rounded-2xl border bg-fd-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-[0.12em] text-fd-muted-foreground">
                    <th className="px-5 py-3 font-medium" />
                    <th className="px-5 py-3 text-right font-medium">iOS sim</th>
                    <th className="px-5 py-3 text-right font-medium">Android emu</th>
                  </tr>
                </thead>
                <tbody>
                  {PERF.map(([label, ios, android]) => (
                    <tr key={label} className="border-b last:border-0">
                      <td className="px-5 py-3.5">{label}</td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums">{ios}</td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums">{android}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="px-6 pb-24">
          <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-6 overflow-hidden rounded-3xl bg-[#2b1d15] px-6 py-16 text-center text-[#f3f0e8]">
            <div className="hero-glow pointer-events-none absolute inset-0 opacity-80" />
            <Mark className="relative size-14 [--mark-1:#6b3a22] [--mark-2:#b4541f] [--mark-3:#ff7a33]" />
            <h2 className="relative font-display text-4xl tracking-tight md:text-5xl">Try every prop before you install.</h2>
            <p className="relative max-w-xl text-[#d8c9bc]">
              Change the stack, the thresholds and the springs, watch the callbacks fire, and copy the code into your app.
            </p>
            <Link href="/playground" className="relative inline-flex items-center gap-2 rounded-xl bg-[#ff7a33] px-6 py-3 font-medium text-[#1a120e] transition hover:brightness-110">
              Open the playground <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>
      </main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-sm text-fd-muted-foreground">
          <span>MIT, Jaydeep Agravat</span>
          <span className="flex gap-5">
            <Link href="/docs" className="hover:text-fd-foreground">Docs</Link>
            <Link href="/playground" className="hover:text-fd-foreground">Playground</Link>
            <a href={repoUrl} className="hover:text-fd-foreground">GitHub</a>
          </span>
        </div>
      </footer>
    </>
  )
}

function SectionTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-[0.16em] text-fd-primary">{eyebrow}</div>
      <h2 className="mt-3 max-w-xl font-display text-4xl leading-[1.08] tracking-tight md:text-[44px]">{title}</h2>
    </div>
  )
}
