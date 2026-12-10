import type { Metadata } from 'next'
import { Playground } from '@/components/deck/playground'
import { SiteHeader } from '@/components/site-header'

export const metadata: Metadata = {
  title: 'Playground',
  description: 'Try every prop of nitro-ui-card-swipe in the browser, watch the callbacks fire, and copy the code.',
}

export default function Page() {
  return (
    <>
      <SiteHeader active="playground" />
      <div className="mx-auto w-full max-w-[1480px] px-4 pt-8 lg:px-6">
        <h1 className="font-display text-4xl tracking-tight md:text-5xl">Playground</h1>
        <p className="mt-2 max-w-2xl text-fd-muted-foreground">
          Change any prop and drag the deck. The code updates as you go, ready to paste into a NitroUI app.
        </p>
      </div>
      <Playground />
    </>
  )
}
