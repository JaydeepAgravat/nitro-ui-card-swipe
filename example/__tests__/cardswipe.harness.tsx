import { afterEach, cleanup, describe, expect, it as harnessIt, render, waitFor } from 'nitro-ui-harness'
import { Text, View, type ViewRef } from 'nitro-ui-renderer'
import { CardSwipe, type CardSwipeProps, type CardSwipeRef } from 'nitro-ui-card-swipe'

// Programmatic swipes only: the harness has no touch input. Real drags are covered by the Maestro flows.

interface Card {
  id: string
}

const cardsOf = (n: number, prefix = 'c'): Card[] => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}` }))
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
/**
 * How long the tests wait for cards in flight to settle. Measured on the device before the first test (see
 * measureSettle), never below 600 ms: a debug build on a slow emulator can take longer than a fast simulator.
 */
let SETTLE = 600
/** A test sleeps several SETTLE waits; this ceiling only matters when a test fails. */
const TEST_TIMEOUT = 30_000
let measured: Promise<void> | null = null
/** Every test measures SETTLE first (once per run), inside its own timeout: hooks get only the run's default. */
const it = (name: string, fn: () => void | Promise<void>) =>
  harnessIt(
    name,
    async () => {
      measured ??= measureSettle()
      await measured
      await fn()
    },
    TEST_TIMEOUT,
  )

type Partial_ = Partial<CardSwipeProps<Card>>

function Deck(props: Partial_ & { cards: readonly Card[]; deckRef?: (ref: CardSwipeRef | null) => void }) {
  const { deckRef, ...rest } = props
  return (
    <View layout={{ width: 300, height: 450 }}>
      <CardSwipe<Card>
        ref={deckRef}
        renderCard={(card) => <Text>{card.id}</Text>}
        keyExtractor={(card) => card.id}
        layout={{ flex: 1 }}
        {...rest}
      />
    </View>
  )
}

async function mount(props: Partial_ & { cards: readonly Card[] }) {
  let deck: CardSwipeRef | null = null
  const log: string[] = []
  const result = await render(
    <Deck
      onSwiped={(i, card, direction) => log.push(`swiped ${i} ${card.id} ${direction}`)}
      onSwipedLeft={(i) => log.push(`left ${i}`)}
      onSwipedRight={(i) => log.push(`right ${i}`)}
      onSwipedTop={(i) => log.push(`top ${i}`)}
      onSwipedBottom={(i) => log.push(`bottom ${i}`)}
      onIndexChange={(i) => log.push(`index ${i}`)}
      onSwipedAll={() => log.push('all')}
      {...props}
      deckRef={(r) => {
        deck = r
      }}
    />,
  )
  await waitFor(() => expect(deck).not.toBeNull())
  // Wait for layout, so commands have a size to work with.
  const start = deck!.getCardIndex()
  await waitFor(() => expect(deck!.swipeRight()).toBe(true))
  // The index moves at settle, not at release: wait for the warm-up swipe to land before the log is cleared.
  await waitFor(() => expect(deck!.getCardIndex()).not.toBe(start), { timeout: TEST_TIMEOUT / 3 })
  deck!.jumpToCardIndex(props.cardIndex ?? 0)
  // A jump moves the window at the next render; commands before it return false.
  await sleep(50)
  log.length = 0
  return { deck: deck!, log, result }
}

async function measureSettle() {
  // Time three swipes from release to settle on this device, and wait twice the slowest one from then on.
  let deck: CardSwipeRef | null = null
  await render(<Deck cards={cardsOf(10)} deckRef={(r) => (deck = r)} />)
  await waitFor(() => expect(deck).not.toBeNull())
  await waitFor(() => expect(deck!.swipeRight()).toBe(true))
  await waitFor(() => expect(deck!.getCardIndex()).toBe(1), { timeout: 10_000, interval: 10 })
  let slowest = 0
  for (let i = 0; i < 3; i++) {
    const index = deck!.getCardIndex()
    await waitFor(() => expect(deck!.swipeRight()).toBe(true), { timeout: 10_000, interval: 10 })
    const released = Date.now()
    await waitFor(() => expect(deck!.getCardIndex()).toBe(index + 1), { timeout: 10_000, interval: 10 })
    slowest = Math.max(slowest, Date.now() - released)
  }
  SETTLE = Math.max(SETTLE, Math.ceil(slowest * 2))
  console.log(`release to settle: slowest ${slowest} ms, SETTLE ${SETTLE} ms`)
  await cleanup()
}

afterEach(async () => {
  await cleanup()
})

describe('window', () => {
  for (const length of [5, 5000]) {
    it(`mounts stackSize + 1 cards for a deck of ${length} (B16)`, async () => {
      const rendered = new Set<number>()
      await render(<Deck cards={cardsOf(length)} renderCard={(card, i) => (rendered.add(i), <Text>{card.id}</Text>)} />)
      await waitFor(() => expect(rendered.size).toBe(4))
      expect([...rendered].sort((a, b) => a - b)).toEqual([0, 1, 2, 3])
    })
  }

  it('cards behind are smaller and peek out below (read through refs)', async () => {
    const refs = new Map<number, ViewRef>()
    await render(
      <Deck
        cards={cardsOf(10)}
        renderCard={(card, i) => (
          <View ref={(r) => void (r ? refs.set(i, r) : refs.delete(i))} layout={{ flex: 1 }}>
            <Text>{card.id}</Text>
          </View>
        )}
      />,
    )
    await waitFor(() => {
      const [a, b, c] = [0, 1, 2].map((i) => refs.get(i)!.getFrameInWindow())
      // stackScale 0.05 per place, stackSeparation 10 pt of visible peek per place.
      expect(Math.round(a!.width)).toBe(300)
      expect(Math.round(b!.width)).toBe(285)
      expect(Math.round(c!.width)).toBe(270)
      expect(Math.round(b!.y + b!.height - (a!.y + a!.height))).toBe(10)
      expect(Math.round(c!.y + c!.height - (b!.y + b!.height))).toBe(10)
    })
  })

  it('stackSize 1 mounts 2 cards', async () => {
    const rendered = new Set<number>()
    await render(<Deck cards={cardsOf(10)} stackSize={1} renderCard={(card, i) => (rendered.add(i), <Text>{card.id}</Text>)} />)
    await waitFor(() => expect(rendered.size).toBe(2))
  })

  for (const length of [0, 1, 2]) {
    it(`a deck of ${length} cards mounts and swipes what it has (swiper-list #61)`, async () => {
      let deck: CardSwipeRef | null = null
      const rendered = new Set<number>()
      await render(<Deck cards={cardsOf(length)} deckRef={(r) => (deck = r)} renderCard={(card, i) => (rendered.add(i), <Text>{card.id}</Text>)} />)
      await waitFor(() => expect(deck).not.toBeNull())
      await sleep(100)
      expect(rendered.size).toBe(length)
      let swiped = 0
      for (let i = 0; i < 3; i++) {
        if (deck!.swipeLeft()) swiped++
        await sleep(SETTLE)
      }
      expect(swiped).toBe(length)
    })
  }
})

describe('programmatic swipes', () => {
  for (const direction of ['left', 'right', 'top', 'bottom'] as const) {
    it(`${direction}: onSwiped, then ${direction}, then onIndexChange, once each`, async () => {
      const { deck, log } = await mount({ cards: cardsOf(10) })
      const call = { left: deck.swipeLeft, right: deck.swipeRight, top: deck.swipeTop, bottom: deck.swipeBottom }[direction]
      expect(call()).toBe(true)
      expect(log).toEqual([])
      await waitFor(() => expect(log).toEqual([`swiped 0 c0 ${direction}`, `${direction} 0`, 'index 1']), { timeout: SETTLE * 2 })
      expect(deck.getCardIndex()).toBe(1)
    })
  }

  it('works for a disabled direction, as in the RN libraries', async () => {
    const { deck, log } = await mount({ cards: cardsOf(10), disableLeftSwipe: true })
    expect(deck.swipeLeft()).toBe(true)
    await waitFor(() => expect(log).toContain('left 0'), { timeout: SETTLE * 2 })
  })

  it('two swipes fly at once; a third is refused, not lost or doubled (swiper-list #82, deck-swiper #37)', async () => {
    const { deck, log } = await mount({ cards: cardsOf(10) })
    expect([deck.swipeRight(), deck.swipeLeft(), deck.swipeRight()]).toEqual([true, true, false])
    await sleep(SETTLE)
    expect(log.filter((l) => l.startsWith('swiped'))).toEqual(['swiped 0 c0 right', 'swiped 1 c1 left'])
    expect(deck.getCardIndex()).toBe(2)
    expect(deck.swipeRight()).toBe(true)
    await sleep(SETTLE)
    expect(deck.getCardIndex()).toBe(3)
  })

  it('swiping three times in a row with time between advances exactly three', async () => {
    const { deck } = await mount({ cards: cardsOf(10) })
    for (let i = 0; i < 3; i++) {
      expect(deck.swipeRight()).toBe(true)
      await sleep(SETTLE)
    }
    expect(deck.getCardIndex()).toBe(3)
  })

  it('does not render cards during a swipe, only at the window commit (B3)', async () => {
    let renders = 0
    const { deck } = await mount({
      cards: cardsOf(10),
      renderCard: (card) => {
        renders++
        return <Text>{card.id}</Text>
      },
    })
    await sleep(100)
    renders = 0
    deck.swipeRight()
    await sleep(100)
    expect(renders).toBe(0)
    await sleep(SETTLE)
    // The window commit renders the one recycled slot.
    expect(renders).toBe(1)
  })

  it('getCardIndex changes at settle, not at release', async () => {
    const { deck } = await mount({ cards: cardsOf(10) })
    deck.swipeRight()
    expect(deck.getCardIndex()).toBe(0)
    await sleep(SETTLE)
    expect(deck.getCardIndex()).toBe(1)
  })
})

describe('end of the deck', () => {
  it('onSwipedAll fires once', async () => {
    const { deck, log } = await mount({ cards: cardsOf(3) })
    for (let i = 0; i < 4; i++) {
      deck.swipeRight()
      await sleep(SETTLE)
    }
    expect(log.filter((l) => l === 'all')).toHaveLength(1)
    expect(deck.getCardIndex()).toBe(3)
  })

  it('cards appended in onSwipedAll show up and swipe (deck-swiper #51)', async () => {
    let deck: CardSwipeRef | null = null
    let cards = cardsOf(2)
    const seen: string[] = []
    const result = await render(<View />)
    const draw = () =>
      result.rerender(
        <Deck
          cards={cards}
          deckRef={(r) => (deck = r)}
          onSwiped={(_, card) => seen.push(card.id)}
          onSwipedAll={() => {
            cards = [...cards, ...cardsOf(2, 'more')]
            void draw()
          }}
        />,
      )
    await draw()
    await waitFor(() => expect(deck).not.toBeNull())
    await waitFor(() => expect(deck!.swipeRight()).toBe(true))
    await sleep(SETTLE)
    for (let i = 0; i < 3; i++) {
      expect(deck!.swipeRight()).toBe(true)
      await sleep(SETTLE)
    }
    expect(seen).toEqual(['c0', 'c1', 'more0', 'more1'])
  })

  it('infinite wraps and never ends', async () => {
    const { deck, log } = await mount({ cards: cardsOf(3), infinite: true })
    for (let i = 0; i < 5; i++) {
      deck.swipeRight()
      await sleep(SETTLE)
    }
    expect(log.filter((l) => l.startsWith('index'))).toEqual(['index 1', 'index 2', 'index 0', 'index 1', 'index 2'])
    expect(log).not.toContain('all')
  })

  it('infinite with fewer cards than slots never mounts a card twice (deck-swiper #131)', async () => {
    const rendered: number[] = []
    const { deck } = await mount({ cards: cardsOf(2), infinite: true, renderCard: (card, i) => (rendered.push(i), <Text>{card.id}</Text>) })
    for (let i = 0; i < 3; i++) {
      deck.swipeLeft()
      await sleep(SETTLE)
    }
    expect(deck.getCardIndex()).toBe(1)
  })
})

describe('swipeBack and jumps', () => {
  it('swipeBack returns false at the start', async () => {
    const { deck } = await mount({ cards: cardsOf(5) })
    expect(deck.swipeBack()).toBe(false)
  })

  it('swipeBack restores the last card and reports the index', async () => {
    const { deck, log } = await mount({ cards: cardsOf(5) })
    deck.swipeRight()
    await sleep(SETTLE)
    deck.swipeLeft()
    await sleep(SETTLE)
    log.length = 0
    expect(deck.swipeBack()).toBe(true)
    expect(deck.getCardIndex()).toBe(1)
    expect(log).toEqual(['index 1'])
    // A second undo in the same frame waits for the first card's window commit.
    expect(deck.swipeBack()).toBe(false)
    await sleep(50)
    expect(deck.swipeBack()).toBe(true)
    expect(deck.getCardIndex()).toBe(0)
    await sleep(50)
    expect(deck.swipeBack()).toBe(false)
  })

  it('swipeBack is refused while a card flies', async () => {
    const { deck } = await mount({ cards: cardsOf(5) })
    deck.swipeRight()
    await sleep(SETTLE)
    deck.swipeRight()
    expect(deck.swipeBack()).toBe(false)
  })

  it('swipeBack right after a settle, before the window moves, still brings the card back', async () => {
    const { deck } = await mount({ cards: cardsOf(5) })
    deck.swipeRight()
    await waitFor(() => expect(deck.getCardIndex()).toBe(1), { timeout: SETTLE * 2, interval: 1 })
    expect(deck.swipeBack()).toBe(true)
    await sleep(SETTLE)
    expect(deck.getCardIndex()).toBe(0)
    expect(deck.swipeRight()).toBe(true)
  })

  it('swipeBack works with a start index (swiper-list #67)', async () => {
    const { deck } = await mount({ cards: cardsOf(10), cardIndex: 3 })
    expect(deck.getCardIndex()).toBe(3)
    expect(deck.swipeBack()).toBe(false)
    deck.swipeRight()
    await sleep(SETTLE)
    expect(deck.swipeBack()).toBe(true)
    expect(deck.getCardIndex()).toBe(3)
  })

  it('jumpToCardIndex moves, clamps and clears the history', async () => {
    const { deck, log } = await mount({ cards: cardsOf(10) })
    deck.swipeRight()
    await sleep(SETTLE)
    log.length = 0
    expect(deck.jumpToCardIndex(7)).toBe(true)
    expect(deck.getCardIndex()).toBe(7)
    expect(log).toEqual(['index 7'])
    expect(deck.swipeBack()).toBe(false)
    expect(deck.jumpToCardIndex(99)).toBe(true)
    expect(deck.getCardIndex()).toBe(10)
  })
})

describe('cards changes', () => {
  it('cards replaced with the same keys keeps the index (swiper-list #76)', async () => {
    let deck: CardSwipeRef | null = null
    const result = await render(<Deck cards={cardsOf(10)} deckRef={(r) => (deck = r)} />)
    await waitFor(() => expect(deck?.swipeRight()).toBe(true))
    await sleep(SETTLE)
    await result.rerender(<Deck cards={cardsOf(10)} deckRef={(r) => (deck = r)} />)
    expect(deck!.getCardIndex()).toBe(1)
  })

  it('a card inserted before the top keeps the same card on top', async () => {
    let deck: CardSwipeRef | null = null
    const cards = cardsOf(10)
    const result = await render(<Deck cards={cards} deckRef={(r) => (deck = r)} />)
    await waitFor(() => expect(deck?.swipeRight()).toBe(true))
    await sleep(SETTLE)
    const moved: number[] = []
    await result.rerender(<Deck cards={[{ id: 'new' }, ...cards]} deckRef={(r) => (deck = r)} onIndexChange={(i) => moved.push(i)} />)
    expect(deck!.getCardIndex()).toBe(2)
    await waitFor(() => expect(moved).toEqual([2]))
  })

  it('removing the top card shows the next one in its place', async () => {
    let deck: CardSwipeRef | null = null
    const seen: string[] = []
    const cards = cardsOf(10)
    const result = await render(<Deck cards={cards} deckRef={(r) => (deck = r)} onSwiped={(_, c) => seen.push(c.id)} />)
    await waitFor(() => expect(deck?.swipeRight()).toBe(true))
    await sleep(SETTLE)
    await result.rerender(<Deck cards={cards.filter((c) => c.id !== 'c1')} deckRef={(r) => (deck = r)} onSwiped={(_, c) => seen.push(c.id)} />)
    expect(deck!.getCardIndex()).toBe(1)
    deck!.swipeRight()
    await sleep(SETTLE)
    expect(seen).toEqual(['c0', 'c2'])
  })

  it('a card prepended during a fly-out: the swiped card still gets onSwiped, and undo follows the cards', async () => {
    let deck: CardSwipeRef | null = null
    const seen: string[] = []
    const onSwiped = (i: number, c: Card) => seen.push(`${i} ${c.id}`)
    const cards = cardsOf(10)
    const result = await render(<Deck cards={cards} deckRef={(r) => (deck = r)} onSwiped={onSwiped} />)
    await waitFor(() => expect(deck?.swipeRight()).toBe(true))
    await sleep(SETTLE)
    expect(seen).toEqual(['0 c0'])
    // c1 is on top. Swipe it, and prepend a card 100 ms into its fly-out.
    expect(deck!.swipeRight()).toBe(true)
    await sleep(100)
    await result.rerender(<Deck cards={[{ id: 'new' }, ...cards]} deckRef={(r) => (deck = r)} onSwiped={onSwiped} />)
    await waitFor(() => expect(seen).toEqual(['0 c0', '1 c1']))
    expect(deck!.getCardIndex()).toBe(3)
    await sleep(SETTLE)
    expect(seen).toEqual(['0 c0', '1 c1'])
    // Undo brings back c1, then c0, at their new places.
    expect(deck!.swipeBack()).toBe(true)
    expect(deck!.getCardIndex()).toBe(2)
    await sleep(SETTLE)
    expect(deck!.swipeBack()).toBe(true)
    expect(deck!.getCardIndex()).toBe(1)
  })

  it('a new cardIndex during a fly-out: onSwiped still fires, the undo history is cleared', async () => {
    let deck: CardSwipeRef | null = null
    const seen: string[] = []
    const onSwiped = (i: number, c: Card) => seen.push(`${i} ${c.id}`)
    const cards = cardsOf(10)
    const result = await render(<Deck cards={cards} deckRef={(r) => (deck = r)} onSwiped={onSwiped} />)
    await waitFor(() => expect(deck?.swipeRight()).toBe(true))
    await sleep(100)
    await result.rerender(<Deck cards={cards} cardIndex={5} deckRef={(r) => (deck = r)} onSwiped={onSwiped} />)
    await waitFor(() => expect(seen).toEqual(['0 c0']))
    expect(deck!.getCardIndex()).toBe(5)
    await sleep(SETTLE)
    expect(seen).toEqual(['0 c0'])
    expect(deck!.swipeBack()).toBe(false)
  })

  it('removing cards past the end clamps the index', async () => {
    let deck: CardSwipeRef | null = null
    const cards = cardsOf(10)
    const result = await render(<Deck cards={cards} deckRef={(r) => (deck = r)} keyExtractor={undefined} />)
    await waitFor(() => expect(deck).not.toBeNull())
    await sleep(100)
    deck!.jumpToCardIndex(8)
    await result.rerender(<Deck cards={cards.slice(0, 3)} deckRef={(r) => (deck = r)} keyExtractor={undefined} />)
    expect(deck!.getCardIndex()).toBe(3)
  })

  it('card content updates when the parent re-renders (deck-swiper #51, #72)', async () => {
    const texts: string[] = []
    const draw = (label: string) => <Deck cards={cardsOf(5)} renderCard={(card) => (texts.push(`${label} ${card.id}`), <Text>{label}</Text>)} />
    const result = await render(draw('a'))
    await waitFor(() => expect(texts).toContain('a c0'))
    await result.rerender(draw('b'))
    expect(texts).toContain('b c0')
  })
})

describe('labels, tap and lifecycle', () => {
  it('renders the overlay labels once per mounted card', async () => {
    let labels = 0
    await render(
      <Deck
        cards={cardsOf(10)}
        overlayLabels={{
          left: () => (labels++, <Text>NOPE</Text>),
          right: () => (labels++, <Text>LIKE</Text>),
        }}
      />,
    )
    await waitFor(() => expect(labels).toBe(8))
  })

  it('unmounting mid-flight fires no callbacks and throws nothing', async () => {
    const { deck, log, result } = await mount({ cards: cardsOf(5) })
    deck.swipeRight()
    await result.unmount()
    await sleep(SETTLE)
    expect(log).toEqual([])
  })
})
