import { memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { View, type ViewProps, type ViewRef } from 'nitro-ui-renderer'
import { Engine, type EngineConfig, type EngineHost } from './Engine'
import { cardAt, slotOf, startPosition, visibleWindow } from './logic/deck'
import type { Direction } from './logic/types'

export interface CardSwipeRef {
  /** Swipe the top card. `false` when the deck is empty, a finger is down, or 2 cards are already flying. */
  swipeLeft(): boolean
  swipeRight(): boolean
  swipeTop(): boolean
  swipeBottom(): boolean
  /** The settled index: the card on top once every flying card has left. */
  getCardIndex(): number
}

export interface CardSwipeProps<T> {
  cards: readonly T[]
  renderCard: (card: T, index: number) => ReactNode
  /** Start index. */
  cardIndex?: number
  infinite?: boolean
  /** Visible cards including the top. One more is mounted, hidden, so its images can load. Default 3. */
  stackSize?: number
  /** Scale lost per stack position. Default 0.05. */
  stackScale?: number
  /** Points per stack position, downwards. Default 10. */
  stackSeparation?: number
  /** Points. Default: a quarter of the deck's width. */
  horizontalThreshold?: number
  /** Points. Default: a fifth of the deck's height. */
  verticalThreshold?: number
  /** Points per second. A faster flick commits below the distance threshold. `Infinity` turns it off. Default 800. */
  swipeVelocityThreshold?: number
  horizontalSwipe?: boolean
  verticalSwipe?: boolean
  disableLeftSwipe?: boolean
  disableRightSwipe?: boolean
  disableTopSwipe?: boolean
  disableBottomSwipe?: boolean
  /** Degrees, reached at half the deck's width. Default 10. */
  maxRotation?: number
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
  /** After the direction callback, with the new top index. */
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

  style?: ViewProps['style']
  layout?: ViewProps['layout']
  ref?: Ref<CardSwipeRef>
}

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const

interface SlotProps {
  card: unknown
  index: number
  renderCard: (card: never, index: number) => ReactNode
  setRef: (view: ViewRef | null) => void
}

// A slot keeps its native views for the life of the deck. When the window moves, the slot of the card that left
// is moved to the back and renders the next card. The others keep their props, so `memo` skips them (plan 7.1).
const Slot = memo(function Slot({ card, index, renderCard, setRef }: SlotProps) {
  return (
    <View ref={setRef} layout={FILL}>
      {renderCard(card as never, index)}
    </View>
  )
})

export function CardSwipe<T>(props: CardSwipeProps<T>) {
  const {
    cards,
    renderCard,
    cardIndex = 0,
    infinite = false,
    stackSize: stackSizeProp = 3,
    style,
    layout,
    ref,
  } = props
  const stackSize = Math.max(1, Math.floor(stackSizeProp))
  const slots = stackSize + 1

  const latest = useRef(props)
  latest.current = props
  const [swiping] = useState(() => (x: number, y: number) => latest.current.onSwiping?.(x, y))

  const [base, setBase] = useState(() => startPosition(cardIndex, cards.length, infinite))
  const baseRef = useRef(base)
  baseRef.current = base

  const views = useRef<(ViewRef | null)[]>([])
  // Stable ref callbacks per slot, so React does not detach and reattach refs on every render.
  const setRefs = useRef<((view: ViewRef | null) => void)[]>([])
  for (let s = setRefs.current.length; s < slots; s++) {
    setRefs.current.push((view) => {
      views.current[s] = view
    })
  }
  // The window the native tree has. Updated in the layout effect, so the engine never sees a half-committed tree.
  const mounted = useRef({ base: 0, count: 0, slots: 1 })
  // Which position each slot was last placed for, so a window commit only touches the recycled slot.
  const placed = useRef<number[]>([])
  const placedLook = useRef('')

  const engine = useMemo(() => {
    const publicIndex = (position: number) => {
      const { cards, infinite = false } = latest.current
      return infinite ? cardAt(position, cards.length, true) : position
    }
    const host: EngineHost = {
      viewAt(position) {
        const m = mounted.current
        if (position < m.base || position >= m.base + m.count) return undefined
        return views.current[slotOf(position, m.slots)] ?? undefined
      },
      hasCard(position) {
        const { cards, infinite = false } = latest.current
        return cardAt(position, cards.length, infinite) >= 0
      },
      onCommit(position, direction) {
        const { cards, infinite = false, onSwipeCommit } = latest.current
        if (onSwipeCommit === undefined) return
        const index = cardAt(position, cards.length, infinite)
        onSwipeCommit(direction, index, cards[index]!)
      },
      onSettle(position, direction) {
        const p = latest.current
        const { cards, infinite = false } = p
        const index = cardAt(position, cards.length, infinite)
        const card = cards[index]!
        p.onSwiped?.(index, card, direction)
        if (direction === 'left') p.onSwipedLeft?.(index, card)
        else if (direction === 'right') p.onSwipedRight?.(index, card)
        else if (direction === 'top') p.onSwipedTop?.(index, card)
        else p.onSwipedBottom?.(index, card)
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
      onSwiping: undefined,
      onIdle() {
        // The one React render a swipe causes: move the window, once nothing is moving (invariant 7).
        if (engine.top !== baseRef.current) setBase(engine.top)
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
    engine.resetTo(baseRef.current)
    return engine
  }, [])
  // Props into the engine's config. Plain field writes: cheap enough to run on every render.
  const c = engine.config
  c.horizontalThresholdOption = props.horizontalThreshold
  c.verticalThresholdOption = props.verticalThreshold
  c.velocityThreshold = props.swipeVelocityThreshold ?? 800
  c.horizontalSwipe = props.horizontalSwipe ?? true
  c.verticalSwipe = props.verticalSwipe ?? true
  c.enabled = {
    left: !(props.disableLeftSwipe ?? false),
    right: !(props.disableRightSwipe ?? false),
    top: !(props.disableTopSwipe ?? false),
    bottom: !(props.disableBottomSwipe ?? false),
  }
  c.maxRotation = props.maxRotation ?? 10
  c.stackScale = props.stackScale ?? 0.05
  c.stackSeparation = props.stackSeparation ?? 10
  c.stackSize = stackSize
  c.swipeAnimationDuration = props.swipeAnimationDuration ?? 0.3
  c.resetDuration = props.resetSpring?.duration ?? 0.4
  c.resetDampingRatio = props.resetSpring?.dampingRatio ?? 0.7
  // Only pay for the per-frame call when the app passed `onSwiping`.
  engine.host.onSwiping = props.onSwiping === undefined ? undefined : swiping

  const container = useRef<ViewRef>(null)
  const recognizers = useMemo(() => [engine.pan], [engine])
  useEffect(() => () => engine.dispose(), [engine])

  const positions = useMemo(() => {
    const out: number[] = []
    visibleWindow(base, cards.length, slots, infinite, out)
    return out
  }, [base, cards.length, slots, infinite])

  const look = `${stackSize} ${c.stackScale} ${c.stackSeparation}`
  useLayoutEffect(() => {
    engine.setContainer(container.current)
    mounted.current = { base, count: positions.length, slots }
    const place = (all: boolean) => {
      for (const position of positions) {
        const slot = slotOf(position, slots)
        const view = views.current[slot]
        if (!view || (!all && placed.current[slot] === position)) continue
        engine.placeAtRest(position, view)
        placed.current[slot] = position
      }
    }
    // The stack offsets depend on the deck's height. On the first commit layout may not have run yet: place with
    // what there is, then again on the next frame once the size is known.
    const sized = engine.config.height > 0 || engine.measure()
    const all = placedLook.current !== look || !sized
    placedLook.current = look
    place(all)
    if (sized) return
    // A deck that stays at zero size (hidden, collapsed) stops asking after about a second; the first gesture or
    // window commit measures again anyway.
    let tries = 0
    let frame = requestAnimationFrame(function retry() {
      if (engine.measure()) place(true)
      else if (++tries < 60) frame = requestAnimationFrame(retry)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine, base, positions, slots, look])

  useImperativeHandle(
    ref,
    () => ({
      swipeLeft: () => engine.swipe('left'),
      swipeRight: () => engine.swipe('right'),
      swipeTop: () => engine.swipe('top'),
      swipeBottom: () => engine.swipe('bottom'),
      getCardIndex: () => {
        const { cards, infinite = false } = latest.current
        return infinite ? cardAt(engine.settled, cards.length, true) : engine.settled
      },
    }),
    [engine],
  )

  // Back to front: NitroUI has no zIndex, so child order is draw order.
  const children: ReactNode[] = []
  for (let i = positions.length - 1; i >= 0; i--) {
    const position = positions[i]!
    const index = cardAt(position, cards.length, infinite)
    const slot = slotOf(position, slots)
    children.push(
      <Slot key={slot} card={cards[index]} index={index} renderCard={renderCard as SlotProps['renderCard']} setRef={setRefs.current[slot]!} />,
    )
  }

  return (
    <View ref={container} style={style} layout={layout} gestureRecognizers={recognizers}>
      {children}
    </View>
  )
}
