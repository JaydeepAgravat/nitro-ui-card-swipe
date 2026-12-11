import { memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { View, type ViewProps, type ViewRef } from 'nitro-ui-renderer'
import { Engine, type EngineConfig, type EngineHost, type Landed, type Remap } from './Engine'
import { cardAt, slotOf, startPosition, visibleWindow } from './logic/deck'
import { DIRECTIONS, type Direction } from './logic/types'
import { probe } from './probe'

export interface CardSwipeRef {
  /**
   * Swipe the top card. Works during an earlier fly-out and for disabled directions. `false` when the deck is
   * empty, a finger is down, or 2 cards are already flying.
   */
  swipeLeft(): boolean
  swipeRight(): boolean
  swipeTop(): boolean
  swipeBottom(): boolean
  /** Bring the last swiped card back from where it left. `false` with nothing to undo or while a card moves. */
  swipeBack(): boolean
  /** Show `index` on top, without animation. Clears the undo history. `false` while a card moves. */
  jumpToCardIndex(index: number): boolean
  /** The settled index: the card on top once every flying card has left. */
  getCardIndex(): number
}

export type OverlayLabels = Partial<Record<Direction, () => ReactNode>>

export interface CardSwipeProps<T> {
  cards: readonly T[]
  renderCard: (card: T, index: number) => ReactNode
  /** Identifies cards when `cards` changes, so the deck stays on the same card. Default: the index. */
  keyExtractor?: (card: T, index: number) => string
  /** Start index. A later change jumps there. */
  cardIndex?: number
  infinite?: boolean
  /** Visible cards including the top. One more is mounted, hidden, so its images can load. Default 3. */
  stackSize?: number
  /** Scale lost per stack position. Default 0.05. */
  stackScale?: number
  /** Points each card shows below the one in front. Default 10. */
  stackSeparation?: number
  /** Points. Default: a quarter of the deck's width. */
  horizontalThreshold?: number
  /** Points. Default: a fifth of the deck's height. */
  verticalThreshold?: number
  /** Points per second. A faster flick commits below the distance threshold. `Infinity` turns it off. Default 800. */
  swipeVelocityThreshold?: number
  /** `false`: horizontal drags do not start, so a parent horizontal ScrollView gets them. */
  horizontalSwipe?: boolean
  /** `false`: vertical drags do not start, so a parent ScrollView scrolls. */
  verticalSwipe?: boolean
  disableLeftSwipe?: boolean
  disableRightSwipe?: boolean
  disableTopSwipe?: boolean
  disableBottomSwipe?: boolean
  /** Degrees, reached at half the deck's width. `0` turns rotation off. Default 10. */
  maxRotation?: number
  /** Shown over the top card as it is dragged that way, by opacity. Rendered once per mounted card. */
  overlayLabels?: OverlayLabels
  /** Upper bound of a fly-out in seconds. Flicks are shorter. Default 0.3. */
  swipeAnimationDuration?: number
  /** Spring that brings an aborted card back. Default `{ duration: 0.4, dampingRatio: 0.7 }`. */
  resetSpring?: { duration: number; dampingRatio: number }

  /** After the card has left the screen. */
  onSwiped?: (index: number, card: T, direction: Direction) => void
  onSwipedLeft?: (index: number, card: T) => void
  onSwipedRight?: (index: number, card: T) => void
  onSwipedTop?: (index: number, card: T) => void
  onSwipedBottom?: (index: number, card: T) => void
  /** After the direction callback, with the new top index. Also after `swipeBack`, jumps, and a `cards` change that moves the top card. */
  onIndexChange?: (index: number) => void
  /** When a finite deck runs out. Append cards here to keep going. */
  onSwipedAll?: () => void
  /** Released below the thresholds. */
  onSwipedAborted?: () => void
  /** At release, before the fly-out. Keep it cheap: haptics, instant feedback. */
  onSwipeCommit?: (direction: Direction, index: number, card: T) => void
  onDragStart?: () => void
  onDragEnd?: () => void
  /** Every drag frame. Hot path: no `setState` here. */
  onSwiping?: (x: number, y: number) => void
  onTapCard?: (index: number) => void

  style?: ViewProps['style']
  layout?: ViewProps['layout']
  ref?: Ref<CardSwipeRef>
}

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const
// One object for every label, so a re-render never writes opacity while the engine owns it.
const HIDDEN = { opacity: 0 } as const

type SetRef = (view: ViewRef | null) => void

/** What the deck remembers about a swiped card at release, so its callbacks name it even if `cards` changes. */
interface Swiped {
  index: number
  card: unknown
  key: string
}

const indexKey = (_: unknown, i: number) => String(i)

interface SlotProps {
  card: unknown
  index: number
  renderCard: (card: never, index: number) => ReactNode
  labels: OverlayLabels | undefined
  setRef: SetRef
  setLabelRefs: readonly SetRef[]
}

// A slot keeps its native views for the life of the deck. When the window moves, the slot of the card that left
// is moved to the back and renders the next card. The others keep their props, so `memo` skips them (plan 7.1).
const Slot = memo(function Slot({ card, index, renderCard, labels, setRef, setLabelRefs }: SlotProps) {
  return (
    <View ref={setRef} layout={FILL}>
      {renderCard(card as never, index)}
      {labels === undefined
        ? null
        : DIRECTIONS.map((direction, i) => {
            const label = labels[direction]
            if (label === undefined) return null
            return (
              <View key={direction} ref={setLabelRefs[i]} layout={FILL} style={HIDDEN}>
                {label()}
              </View>
            )
          })}
    </View>
  )
})

export function CardSwipe<T>(props: CardSwipeProps<T>) {
  const { cards, renderCard, cardIndex = 0, infinite = false, stackSize: stackSizeProp = 3, style, layout, ref } = props
  const stackSize = Math.max(1, Math.floor(stackSizeProp))
  const slots = stackSize + 1

  const latest = useRef(props)
  latest.current = props
  const [swiping] = useState(() => (x: number, y: number) => latest.current.onSwiping?.(x, y))

  const [base, setBase] = useState(() => startPosition(cardIndex, cards.length, infinite))

  // Native views per slot, and per slot and label direction. Ref callbacks are stable, so React does not detach
  // and reattach them on every render.
  const views = useRef<(ViewRef | null)[]>([])
  const labelViews = useRef<(ViewRef | null)[][]>([])
  const setRefs = useRef<SetRef[]>([])
  const setLabelRefs = useRef<SetRef[][]>([])
  for (let s = setRefs.current.length; s < slots; s++) {
    setRefs.current.push((view) => {
      views.current[s] = view
    })
    labelViews.current[s] = [null, null, null, null]
    setLabelRefs.current.push(
      DIRECTIONS.map((_, i) => (view: ViewRef | null) => {
        labelViews.current[s]![i] = view
      }),
    )
  }
  // The window the native tree has. Updated in the layout effect, so the engine never sees a half-committed tree.
  const mounted = useRef({ base: 0, count: 0, slots: 1 })
  // What each slot was last placed for (position and depth), so a window commit only touches what moved.
  const placed = useRef<string[]>([])
  const placedLook = useRef('')

  // The direction callbacks for a card that left, with the card and index it had when it was swiped.
  const swiped = (token: Swiped, direction: Direction) => {
    const p = latest.current
    const card = token.card as T
    const index = token.index
    p.onSwiped?.(index, card, direction)
    if (direction === 'left') p.onSwipedLeft?.(index, card)
    else if (direction === 'right') p.onSwipedRight?.(index, card)
    else if (direction === 'top') p.onSwipedTop?.(index, card)
    else p.onSwipedBottom?.(index, card)
  }

  const engine = useMemo(() => {
    const publicIndex = (position: number) => {
      const { cards, infinite = false } = latest.current
      return infinite ? cardAt(position, cards.length, true) : position
    }
    const isMounted = (position: number) => {
      const m = mounted.current
      return position >= m.base && position < m.base + m.count
    }
    const host: EngineHost = {
      viewAt(position) {
        return isMounted(position) ? (views.current[slotOf(position, mounted.current.slots)] ?? undefined) : undefined
      },
      labelAt(position, direction) {
        if (!isMounted(position)) return undefined
        return labelViews.current[slotOf(position, mounted.current.slots)]?.[DIRECTIONS.indexOf(direction)] ?? undefined
      },
      hasCard(position) {
        const { cards, infinite = false } = latest.current
        return cardAt(position, cards.length, infinite) >= 0
      },
      capture(position): Swiped {
        const { cards, infinite = false, keyExtractor } = latest.current
        const index = cardAt(position, cards.length, infinite)
        const card = cards[index]!
        return { index, card, key: (keyExtractor ?? indexKey)(card, index) }
      },
      onCommit(position, direction) {
        const { cards, infinite = false, onSwipeCommit } = latest.current
        if (onSwipeCommit === undefined) return
        const index = cardAt(position, cards.length, infinite)
        onSwipeCommit(direction, index, cards[index]!)
      },
      onSettle(position, direction, token) {
        swiped(token as Swiped, direction)
        const p = latest.current
        const { cards, infinite = false } = p
        p.onIndexChange?.(publicIndex(position + 1))
        if (!infinite && position + 1 === cards.length) p.onSwipedAll?.()
      },
      onAbort() {
        latest.current.onSwipedAborted?.()
      },
      onDragStart() {
        latest.current.onDragStart?.()
      },
      onDragEnd() {
        latest.current.onDragEnd?.()
      },
      onTap(position) {
        latest.current.onTapCard?.(publicIndex(position))
      },
      onSwiping: undefined,
      onIdle() {
        // The one React render a swipe causes: move the window, once nothing is moving (invariant 7).
        if (engine.top !== mounted.current.base) setBase(engine.top)
      },
      requestWindow(position) {
        // Cards may have flown since the slots were placed: place every slot again.
        placed.current.length = 0
        setBase(position)
        // Already the committed window (undo right after a swipe, before the window moved): place it now,
        // because the state update above will not render.
        if (mounted.current.base === position) placeWindow.current()
      },
    }
    const config: EngineConfig = {
      width: 0,
      height: 0,
      horizontalThreshold: 0,
      verticalThreshold: 0,
      horizontalThresholdOption: undefined,
      verticalThresholdOption: undefined,
      velocityThreshold: 800,
      horizontalSwipe: true,
      verticalSwipe: true,
      enabled: { left: true, right: true, top: true, bottom: true },
      maxRotation: 10,
      stackScale: 0.05,
      stackSeparation: 10,
      stackSize: 3,
      swipeAnimationDuration: 0.3,
      resetDuration: 0.4,
      resetDampingRatio: 0.7,
    }
    const engine = new Engine(host, config)
    engine.resetTo(base)
    return engine
    // The engine lives as long as the deck. Everything it reads later goes through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Props into the engine's config. Plain field writes: cheap enough to run on every render.
  const c = engine.config
  c.horizontalThresholdOption = props.horizontalThreshold
  c.verticalThresholdOption = props.verticalThreshold
  c.velocityThreshold = props.swipeVelocityThreshold ?? 800
  c.horizontalSwipe = props.horizontalSwipe ?? true
  c.verticalSwipe = props.verticalSwipe ?? true
  const enabled = c.enabled as Record<Direction, boolean>
  enabled.left = !(props.disableLeftSwipe ?? false)
  enabled.right = !(props.disableRightSwipe ?? false)
  enabled.top = !(props.disableTopSwipe ?? false)
  enabled.bottom = !(props.disableBottomSwipe ?? false)
  c.maxRotation = props.maxRotation ?? 10
  c.stackScale = props.stackScale ?? 0.05
  c.stackSeparation = props.stackSeparation ?? 10
  c.stackSize = stackSize
  c.swipeAnimationDuration = props.swipeAnimationDuration ?? 0.3
  c.resetDuration = props.resetSpring?.duration ?? 0.4
  c.resetDampingRatio = props.resetSpring?.dampingRatio ?? 0.7
  // Only pay for the per-frame call when the app passed `onSwiping`.
  engine.host.onSwiping = props.onSwiping === undefined ? undefined : swiping
  engine.tap.isEnabled = props.onTapCard !== undefined

  // The top card's index moved without a swipe (cards changed, or a new `cardIndex`). Cards that were in flight
  // land at once; their callbacks, `onDragEnd` for a dropped drag, and `onIndexChange` run after the commit, never
  // during render.
  const indexMoved = useRef(false)
  const landed = useRef<Landed[]>([])
  const dragEnded = useRef(false)
  const rebase = (next: number, remap: Remap | null) => {
    const r = engine.rebase(next, remap)
    landed.current.push(...r.landed)
    if (r.dragEnded) dragEnded.current = true
    placed.current.length = 0
    indexMoved.current = true
    setBase(next)
  }

  // `cards` changed: stay on the same card by key. If it is gone, stay at the same place, so the next card shows.
  // Swiped cards (in flight, and in the undo history) follow their keys too.
  const lastCards = useRef(cards)
  if (lastCards.current !== cards) {
    const old = lastCards.current
    lastCards.current = cards
    const keyOf = props.keyExtractor ?? indexKey
    const oldIndex = cardAt(engine.top, old.length, infinite)
    let next = startPosition(engine.top, cards.length, infinite)
    if (oldIndex >= 0) {
      const key = keyOf(old[oldIndex]!, oldIndex)
      const found = cards.findIndex((card, i) => keyOf(card, i) === key)
      if (found >= 0) next = infinite ? engine.top - oldIndex + found : found
    }
    if (next !== engine.top) {
      let byKey: Map<string, number> | null = null
      rebase(next, (position, token) => {
        if (byKey === null) {
          byKey = new Map()
          for (let i = 0; i < cards.length; i++) byKey.set(keyOf(cards[i]!, i), i)
        }
        const { index, key } = token as Swiped
        const found = byKey.get(key)
        if (found === undefined) return null
        return infinite ? position - index + found : found
      })
    }
  }

  // A later `cardIndex` jumps: cards in flight still get their callbacks; the undo history is cleared.
  const lastCardIndex = useRef(cardIndex)
  if (lastCardIndex.current !== cardIndex) {
    lastCardIndex.current = cardIndex
    const next = startPosition(cardIndex, cards.length, infinite)
    if (next !== engine.top) rebase(next, null)
  }

  const container = useRef<ViewRef>(null)
  const recognizers = useMemo(() => [engine.pan, engine.tap], [engine])
  useEffect(() => () => engine.dispose(), [engine])
  useEffect(() => {
    if (!indexMoved.current) return
    indexMoved.current = false
    const done = landed.current
    landed.current = []
    for (const card of done) swiped(card.token as Swiped, card.direction)
    if (dragEnded.current) {
      dragEnded.current = false
      latest.current.onDragEnd?.()
    }
    const { cards, infinite = false, onIndexChange, onSwipedAll } = latest.current
    onIndexChange?.(infinite ? cardAt(engine.settled, cards.length, true) : engine.settled)
    if (done.length > 0 && !infinite && engine.settled >= cards.length) onSwipedAll?.()
  })

  // B13 timing for the bench: from the render that moves the window to the end of its layout effect.
  const commitStart = useRef(0)
  if (probe.commit !== null && base !== mounted.current.base) commitStart.current = performance.now()

  const positions = useMemo(() => {
    const out: number[] = []
    visibleWindow(base, cards.length, slots, infinite, out)
    return out
  }, [base, cards.length, slots, infinite])

  const look = `${stackSize} ${c.stackScale} ${c.stackSeparation}`
  const placeWindow = useRef(() => {})
  placeWindow.current = () => {
    // Undo moves the cards behind back one place with a spring. Everything else is placed at once.
    const animated = engine.pendingBack !== null
    const all = placedLook.current !== look
    placedLook.current = look
    for (const position of positions) {
      const slot = slotOf(position, slots)
      const view = views.current[slot]
      const key = `${position}/${position - engine.top}`
      if (!view || (!all && placed.current[slot] === key)) continue
      engine.placeAtRest(position, view, animated)
      placed.current[slot] = key
    }
  }

  useLayoutEffect(() => {
    engine.setContainer(container.current)
    mounted.current = { base, count: positions.length, slots }
    // The stack offsets depend on the deck's height. On the first commit layout may not have run yet: place with
    // what there is, then again on the next frame once the size is known.
    const sized = engine.config.height > 0 || engine.measure()
    if (!sized) placedLook.current = ''
    placeWindow.current()
    if (commitStart.current > 0) {
      probe.commit?.(performance.now() - commitStart.current)
      commitStart.current = 0
    }
    if (sized) return
    // A deck that stays at zero size (hidden, collapsed) stops asking after about a second; the first gesture or
    // window commit measures again anyway.
    let tries = 0
    let frame = requestAnimationFrame(function retry() {
      if (engine.measure()) {
        placedLook.current = ''
        placeWindow.current()
      } else if (++tries < 60) frame = requestAnimationFrame(retry)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine, base, positions, slots, look])

  useImperativeHandle(ref, () => {
    const index = () => {
      const { cards, infinite = false } = latest.current
      return infinite ? cardAt(engine.settled, cards.length, true) : engine.settled
    }
    const changed = (ok: boolean) => {
      if (ok) latest.current.onIndexChange?.(index())
      return ok
    }
    return {
      swipeLeft: () => engine.swipe('left'),
      swipeRight: () => engine.swipe('right'),
      swipeTop: () => engine.swipe('top'),
      swipeBottom: () => engine.swipe('bottom'),
      swipeBack: () => changed(engine.swipeBack()),
      jumpToCardIndex: (i: number) => {
        const { cards, infinite = false } = latest.current
        return changed(engine.jump(startPosition(i, cards.length, infinite)))
      },
      getCardIndex: index,
    }
  }, [engine])

  // Back to front: NitroUI has no zIndex, so child order is draw order.
  const labels = props.overlayLabels
  const children: ReactNode[] = []
  for (let i = positions.length - 1; i >= 0; i--) {
    const position = positions[i]!
    const index = cardAt(position, cards.length, infinite)
    const slot = slotOf(position, slots)
    children.push(
      <Slot
        key={slot}
        card={cards[index]}
        index={index}
        renderCard={renderCard as SlotProps['renderCard']}
        labels={labels}
        setRef={setRefs.current[slot]!}
        setLabelRefs={setLabelRefs.current[slot]!}
      />,
    )
  }

  return (
    <View ref={container} style={style} layout={layout} gestureRecognizers={recognizers}>
      {children}
    </View>
  )
}
