'use client'

import { Hand, Heart, Star, Undo2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { PRESETS, WebStamp } from './deck/presets'
import { Code, Phone, RoundButton } from './deck/ui'
import { DEFAULTS, WebDeck, type DeckState, type Direction, type WebDeckRef } from './deck/web-deck'

const PROFILES = PRESETS[0]!

/** The hero's live deck: the Profiles deck with labels and buttons, plus the last callback under it. */
export function HeroDeck() {
  const deck = useRef<WebDeckRef>(null)
  const [touched, setTouched] = useState(false)
  const [last, setLast] = useState<{ name: string; args: string; id: number } | null>(null)
  const [state, setState] = useState<DeckState>({ index: 0, flying: 0, canUndo: false, done: false })
  const id = useRef(0)
  const cards = useMemo(() => Array.from({ length: 40 }, (_, i) => i), [])
  const renderCard = useCallback((i: number) => PROFILES.render(i), [])
  const labels = useMemo(() => {
    const out: Partial<Record<Direction, () => ReactNode>> = {}
    for (const d of ['left', 'right', 'top'] as const) out[d] = () => <WebStamp spec={PROFILES.labels[d]!} direction={d} />
    return out
  }, [])
  const config = useMemo(() => ({ ...DEFAULTS, infinite: true }), [])
  const onEvent = useCallback((name: string, args: string) => {
    if (name === 'onSwiping' || name === 'onDragStart' || name === 'onDragEnd') return
    setLast({ name, args, id: id.current++ })
  }, [])

  // One demo swipe if the visitor has not touched the deck after a moment.
  useEffect(() => {
    if (touched) return
    const t = setTimeout(() => deck.current?.swipe('right'), 2200)
    return () => clearTimeout(t)
  }, [touched])

  const press = (fn: () => void) => () => {
    setTouched(true)
    fn()
  }

  return (
    <div className="relative flex flex-col items-center">
      <Phone className="h-[640px] w-[330px]">
        <div className="relative flex-1 px-4 pt-2" style={{ paddingBottom: 34 }} onPointerDown={() => setTouched(true)} onWheel={() => setTouched(true)}>
          <WebDeck ref={deck} cards={cards} renderCard={renderCard} config={config} overlayLabels={labels} onEvent={onEvent} onState={setState} className="size-full" />
          {!touched ? (
            <div className="pointer-events-none absolute inset-x-0 top-6 flex justify-center">
              <span className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur">
                <Hand className="size-3.5" /> Drag, flick or two-finger swipe
              </span>
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center justify-center gap-3 pb-6 pt-1">
          <RoundButton size="sm" label="Undo" onClick={press(() => deck.current?.swipeBack())} disabled={!state.canUndo}>
            <Undo2 className="size-[18px]" />
          </RoundButton>
          <RoundButton tone="red" label="Nope" onClick={press(() => deck.current?.swipe('left'))}>
            <X className="size-6" strokeWidth={2.6} />
          </RoundButton>
          <RoundButton size="sm" tone="blue" label="Super" onClick={press(() => deck.current?.swipe('top'))}>
            <Star className="size-5" fill="currentColor" />
          </RoundButton>
          <RoundButton tone="green" label="Like" onClick={press(() => deck.current?.swipe('right'))}>
            <Heart className="size-6" fill="currentColor" />
          </RoundButton>
        </div>
      </Phone>
      <div className="mt-5 h-8 font-mono text-[13px]">
        {last ? (
          <span key={last.id} className="pop-in rounded-full border bg-fd-card px-3 py-1.5 shadow-sm">
            <span className="text-fd-primary">{last.name}</span>
            <span className="text-fd-muted-foreground">({last.args})</span>
          </span>
        ) : (
          <span className="text-fd-muted-foreground">callbacks show here</span>
        )}
      </div>
    </div>
  )
}

const SNIPPETS: { id: string; title: string; code: string }[] = [
  {
    id: 'basic',
    title: 'Basic',
    code: `import { useCallback } from 'react'
import { CardSwipe } from 'nitro-ui-card-swipe'

const LABELS = {
  left: () => <Stamp text="NOPE" color={0xff4d6dff} side="right" />,
  right: () => <Stamp text="LIKE" color={0x2fd27aff} side="left" />,
}

export function Deck({ profiles }: { profiles: Profile[] }) {
  const renderCard = useCallback((p: Profile) => <ProfileCard profile={p} />, [])
  return (
    <CardSwipe
      cards={profiles}
      keyExtractor={(p) => p.id}
      renderCard={renderCard}
      overlayLabels={LABELS}
      onSwipedLeft={(index, p) => pass(p)}
      onSwipedRight={(index, p) => like(p)}
      layout={{ flex: 1 }}
    />
  )
}`,
  },
  {
    id: 'buttons',
    title: 'Buttons and undo',
    code: `const deck = useRef<CardSwipeRef>(null)

<CardSwipe ref={deck} cards={profiles} renderCard={renderCard} />

// Every call returns whether it was accepted.
deck.current?.swipeLeft()   // up to 2 cards fly at once
deck.current?.swipeRight()
deck.current?.swipeBack()   // comes back from where it left
deck.current?.jumpToCardIndex(0)`,
  },
  {
    id: 'more',
    title: 'Load more',
    code: `const [cards, setCards] = useState(firstPage)

<CardSwipe
  cards={cards}
  keyExtractor={(c) => c.id}
  renderCard={renderCard}
  // Fires once, after the last card has left.
  onSwipedAll={async () => setCards([...cards, ...(await nextPage())])}
/>`,
  },
  {
    id: 'scroll',
    title: 'Inside a ScrollView',
    code: `<ScrollView layout={{ flex: 1 }}>
  <ScrollViewContent>
    <Header />
    {/* Vertical drags scroll the page, horizontal drags swipe. */}
    <CardSwipe verticalSwipe={false} layout={{ height: 420 }} cards={cards} renderCard={renderCard} />
    <Details />
  </ScrollViewContent>
</ScrollView>`,
  },
]

export function CodeTabs() {
  const [tab, setTab] = useState(SNIPPETS[0]!.id)
  const snippet = SNIPPETS.find((s) => s.id === tab)!
  return (
    <div className="rounded-2xl border bg-fd-card p-2 shadow-[0_30px_60px_-40px_rgba(60,30,10,0.35)]">
      <div className="flex flex-wrap gap-1 px-1 pb-2 pt-1">
        {SNIPPETS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setTab(s.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${s.id === tab ? 'bg-fd-muted text-fd-foreground' : 'text-fd-muted-foreground hover:text-fd-foreground'}`}
          >
            {s.title}
          </button>
        ))}
      </div>
      <Code code={snippet.code} className="[&_pre]:min-h-[330px] [&_pre]:border-0" />
    </div>
  )
}
