'use client'

// A browser version of <CardSwipe> for the docs. It runs the package's own decision and placement code
// (package/src/logic) and the same engine rules: the next card is draggable at release, up to 2 cards fly at once,
// callbacks run in swipe order once a card has left. Only the views differ: DOM elements and the Web Animations API
// instead of NitroUI views and Animators.

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import {
  DIRECTIONS,
  EXIT_ROTATION,
  cardAt,
  decide,
  dragProgress,
  exitPoint,
  exitVector,
  flyDuration,
  labelDirection,
  labelOpacity,
  place,
  placement,
  rest,
  startPosition,
  visibleWindow,
  type DecideConfig,
  type Direction,
  type PlaceConfig,
  type Placement,
} from '@deck/logic'

export type { Direction }

export interface DeckConfig {
  infinite: boolean
  stackSize: number
  stackScale: number
  stackSeparation: number
  /** `null`: a quarter of the width, as in the package. */
  horizontalThreshold: number | null
  /** `null`: a fifth of the height. */
  verticalThreshold: number | null
  swipeVelocityThreshold: number
  horizontalSwipe: boolean
  verticalSwipe: boolean
  disableLeftSwipe: boolean
  disableRightSwipe: boolean
  disableTopSwipe: boolean
  disableBottomSwipe: boolean
  maxRotation: number
  swipeAnimationDuration: number
  resetSpring: { duration: number; dampingRatio: number }
}

/** The package's defaults. */
export const DEFAULTS: DeckConfig = {
  infinite: false,
  stackSize: 3,
  stackScale: 0.05,
  stackSeparation: 10,
  horizontalThreshold: null,
  verticalThreshold: null,
  swipeVelocityThreshold: 800,
  horizontalSwipe: true,
  verticalSwipe: true,
  disableLeftSwipe: false,
  disableRightSwipe: false,
  disableTopSwipe: false,
  disableBottomSwipe: false,
  maxRotation: 10,
  swipeAnimationDuration: 0.3,
  resetSpring: { duration: 0.4, dampingRatio: 0.7 },
}

export interface DragInfo {
  x: number
  y: number
  vx: number
  vy: number
  progress: number
  /** What a release now would do. */
  decision: Direction | null
}

export interface DeckState {
  index: number
  flying: number
  canUndo: boolean
  done: boolean
}

export interface WebDeckRef {
  swipe(direction: Direction): boolean
  swipeBack(): boolean
  jumpToCardIndex(index: number): boolean
  getCardIndex(): number
}

export interface WebDeckProps<T> {
  cards: readonly T[]
  renderCard: (card: T, index: number) => ReactNode
  config: DeckConfig
  overlayLabels?: Partial<Record<Direction, () => ReactNode>>
  /** Every callback the package would call, by name, with its arguments formatted. */
  onEvent?: (name: string, args: string) => void
  onState?: (state: DeckState) => void
  onDrag?: (info: DragInfo | null) => void
  renderEmpty?: () => ReactNode
  /** 1 is real time, 4 is four times slower. */
  timeScale?: number
  showGuides?: boolean
  className?: string
  ref?: Ref<WebDeckRef>
}

const MAX_FLIGHTS = 2
const HISTORY = 20
const TAP_SLOP = 6
/** `down.id` of a drag made by a trackpad's two-finger swipe (wheel events), not a pointer. */
const WHEEL = -1
/** A two-finger swipe has ended (fingers up and momentum done) once no wheel event came for this long. */
const WHEEL_END_MS = 120
const EASE_OUT = 'cubic-bezier(0, 0, 0.58, 1)'

interface Flight {
  position: number
  direction: Direction
  done: boolean
  x: number
  y: number
  rotation: number
}

interface Visual extends Placement {
  opacity: number
}

const transform = (p: Placement) => `translate(${p.tx}px, ${p.ty}px) rotate(${p.rotation}deg) scale(${p.scale})`

let linearSupported: boolean | null = null

/** A damped spring as a CSS `linear()` easing, close to UIKit's spring with a duration and damping ratio. */
function springEasing(duration: number, dampingRatio: number): string {
  if (linearSupported === null) linearSupported = typeof CSS !== 'undefined' && CSS.supports('animation-timing-function', 'linear(0, 1)')
  if (!linearSupported) return 'cubic-bezier(0.2, 0.9, 0.3, 1.1)'
  const z = Math.min(Math.max(dampingRatio, 0.1), 1)
  const w = 6.9 / (z * Math.max(duration, 0.05))
  const points: string[] = []
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * duration
    let v: number
    if (z < 1) {
      const wd = w * Math.sqrt(1 - z * z)
      v = 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))
    } else {
      v = 1 - Math.exp(-w * t) * (1 + w * t)
    }
    points.push((i === 48 ? 1 : v).toFixed(4))
  }
  return `linear(${points.join(', ')})`
}

function same(a: Visual, b: Visual) {
  return (
    Math.abs(a.tx - b.tx) < 0.01 &&
    Math.abs(a.ty - b.ty) < 0.01 &&
    Math.abs(a.rotation - b.rotation) < 0.01 &&
    Math.abs(a.scale - b.scale) < 0.0001 &&
    Math.abs(a.opacity - b.opacity) < 0.001
  )
}

const LABEL_FLAG: Record<Direction, keyof DeckConfig> = {
  left: 'disableLeftSwipe',
  right: 'disableRightSwipe',
  top: 'disableTopSwipe',
  bottom: 'disableBottomSwipe',
}

export function WebDeck<T>({
  cards,
  renderCard,
  config,
  overlayLabels,
  onEvent,
  onState,
  onDrag,
  renderEmpty,
  timeScale = 1,
  showGuides = false,
  className,
  ref,
}: WebDeckProps<T>) {
  const container = useRef<HTMLDivElement>(null)
  const els = useRef(new Map<number, HTMLDivElement>())
  const labels = useRef(new Map<number, Map<Direction, HTMLDivElement>>())
  const visuals = useRef(new Map<number, Visual>())
  const anims = useRef(new Map<number, Animation>())
  const [size, setSize] = useState({ width: 0, height: 0 })

  // Everything the engine needs between events, outside React like the package's Engine.
  const live = useRef({ cards, config, timeScale, onEvent, onState, onDrag })
  live.current = { cards, config, timeScale, onEvent, onState, onDrag }
  const engine = useRef({
    top: 0,
    settled: 0,
    flights: [] as Flight[],
    history: [] as { position: number; direction: Direction; x: number; y: number; rotation: number }[],
    dragging: false,
    pendingBack: null as null | { position: number; direction: Direction; x: number; y: number; rotation: number },
    instant: false,
    down: null as null | {
      id: number
      pressX: number
      pressY: number
      originX: number
      originY: number
      started: boolean
      x: number
      y: number
      samples: { t: number; x: number; y: number }[]
      swiping: number
    },
  })
  const [view, setView] = useState({ top: 0, flying: [] as number[] })

  const length = cards.length
  const emit = (name: string, args = '') => live.current.onEvent?.(name, args)
  const enabled = (c: DeckConfig) => ({
    left: !c.disableLeftSwipe,
    right: !c.disableRightSwipe,
    top: !c.disableTopSwipe,
    bottom: !c.disableBottomSwipe,
  })

  function measure(): PlaceConfig & DecideConfig {
    const c = live.current.config
    const rect = container.current?.getBoundingClientRect()
    const width = rect?.width ?? 0
    const height = rect?.height ?? 0
    return {
      width,
      height,
      horizontalThreshold: c.horizontalThreshold ?? width / 4,
      verticalThreshold: c.verticalThreshold ?? height / 5,
      maxRotation: c.maxRotation,
      stackScale: c.stackScale,
      stackSeparation: c.stackSeparation,
      velocityThreshold: c.swipeVelocityThreshold,
      horizontalSwipe: c.horizontalSwipe,
      verticalSwipe: c.verticalSwipe,
      enabled: enabled(c),
    }
  }

  function publish() {
    const e = engine.current
    const { cards: list, config: c } = live.current
    live.current.onState?.({
      index: cardAt(e.settled, list.length, c.infinite) === -1 ? list.length : cardAt(e.settled, list.length, c.infinite),
      flying: e.flights.length,
      canUndo: e.history.length > 0,
      done: cardAt(e.top, list.length, c.infinite) === -1,
    })
  }

  function sync() {
    const e = engine.current
    setView({ top: e.top, flying: e.flights.map((f) => f.position) })
    publish()
  }

  /** Where a card is on screen now, also in the middle of an animation. */
  function visual(position: number): Visual {
    const known = visuals.current.get(position) ?? { ...placement(), opacity: 1 }
    const anim = anims.current.get(position)
    const el = els.current.get(position)
    if (anim === undefined || el === undefined || anim.playState !== 'running') return { ...known }
    const style = getComputedStyle(el)
    const m = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform)
    return {
      tx: m.e,
      ty: m.f,
      rotation: (Math.atan2(m.b, m.a) * 180) / Math.PI,
      scale: Math.hypot(m.a, m.b),
      opacity: Number(style.opacity),
    }
  }

  function write(position: number, to: Visual) {
    const el = els.current.get(position)
    anims.current.get(position)?.cancel()
    anims.current.delete(position)
    visuals.current.set(position, { ...to })
    if (el === undefined) return
    el.style.transform = transform(to)
    el.style.opacity = String(to.opacity)
  }

  function animate(position: number, to: Visual, seconds: number, easing: string): Animation | undefined {
    const el = els.current.get(position)
    if (el === undefined) return undefined
    const from = visual(position)
    write(position, to)
    const anim = el.animate(
      [
        { transform: transform(from), opacity: from.opacity },
        { transform: transform(to), opacity: to.opacity },
      ],
      { duration: seconds * 1000 * live.current.timeScale, easing },
    )
    anims.current.set(position, anim)
    anim.finished.then(
      () => {
        if (anims.current.get(position) === anim) anims.current.delete(position)
      },
      () => {},
    )
    return anim
  }

  function setLabel(position: number, direction: Direction, opacity: number, seconds = 0) {
    const el = labels.current.get(position)?.get(direction)
    if (el === undefined) return
    const from = Number(el.style.opacity || 0)
    el.style.opacity = String(opacity)
    if (seconds > 0 && from !== opacity) {
      el.animate([{ opacity: from }, { opacity }], { duration: seconds * 1000 * live.current.timeScale, easing: EASE_OUT })
    }
  }

  function target(depth: number, c: PlaceConfig, stackSize: number): Visual {
    const p = depth === 0 ? placement() : rest(depth, c, placement())
    return { ...p, opacity: depth < stackSize ? 1 : 0 }
  }

  // After each render: place new cards, and move cards whose place in the stack changed (a commit, an undo, a
  // jump, or a prop changed in the playground). Cards being dragged or flying are left alone.
  useLayoutEffect(() => {
    const e = engine.current
    const c = measure()
    const stackSize = live.current.config.stackSize
    const positions: number[] = []
    visibleWindow(view.top, length, stackSize + 1, live.current.config.infinite, positions)
    positions.forEach((position, depth) => {
      if (view.flying.includes(position)) return
      const to = target(depth, c, stackSize)
      const back = e.pendingBack
      if (back !== null && back.position === position) {
        e.pendingBack = null
        write(position, { tx: back.x, ty: back.y, rotation: back.rotation, scale: 1, opacity: 1 })
        setLabel(position, back.direction, 1)
        const s = live.current.config.resetSpring
        animate(position, to, s.duration, springEasing(s.duration, s.dampingRatio))
        setLabel(position, back.direction, 0, s.duration * 0.6)
        return
      }
      const known = visuals.current.get(position)
      if (known === undefined || e.instant) {
        write(position, to)
        return
      }
      if (e.dragging) return
      if (!same(visual(position), to)) animate(position, to, 0.35, springEasing(0.35, 0.9))
    })
    e.instant = false
    // Forget cards that are gone.
    for (const position of visuals.current.keys()) {
      if (!els.current.has(position)) {
        visuals.current.delete(position)
        anims.current.delete(position)
      }
    }
  })

  // Track the size, for the guides and so a resize re-places the stack.
  useEffect(() => {
    const el = container.current
    if (el === null) return
    const observer = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      setSize({ width: r.width, height: r.height })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => publish(), [])

  // A trackpad's two-finger swipe arrives as wheel events, not pointer events. React's onWheel is passive, and the
  // listener must call preventDefault, or the browser takes a horizontal swipe as "go back".
  const wheel = useRef<(ev: WheelEvent) => void>(() => {})
  const wheelTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wheelMuted = useRef(false)
  useEffect(() => {
    const el = container.current
    if (el === null) return
    const listener = (ev: WheelEvent) => wheel.current(ev)
    el.addEventListener('wheel', listener, { passive: false })
    return () => {
      el.removeEventListener('wheel', listener)
      if (wheelTimer.current !== null) clearTimeout(wheelTimer.current)
    }
  }, [])

  function placeDrag(x: number, y: number, vx: number, vy: number) {
    const e = engine.current
    const c = measure()
    const out = placement()
    const stackSize = live.current.config.stackSize
    for (let d = 0; d < stackSize; d++) {
      const position = e.top + d
      if (!els.current.has(position)) break
      place(d, x, y, c, out)
      write(position, { ...out, opacity: 1 })
    }
    const toward = labelDirection(x, y, c.horizontalThreshold, c.verticalThreshold)
    for (const direction of DIRECTIONS) {
      let opacity = 0
      if (direction === toward && c.enabled[direction]) {
        const horizontal = direction === 'left' || direction === 'right'
        opacity = labelOpacity(horizontal ? Math.abs(x) / c.horizontalThreshold : Math.abs(y) / c.verticalThreshold)
      }
      setLabel(e.top, direction, opacity)
    }
    live.current.onDrag?.({ x, y, vx, vy, progress: dragProgress(x, y, c), decision: decide(x, y, vx, vy, c) })
  }

  function springBack() {
    const e = engine.current
    const c = measure()
    const s = live.current.config.resetSpring
    const stackSize = live.current.config.stackSize
    for (let d = 0; d < stackSize; d++) {
      const position = e.top + d
      if (!els.current.has(position)) break
      if (d === 0) animate(position, target(0, c, stackSize), s.duration, springEasing(s.duration, s.dampingRatio))
      else animate(position, target(d, c, stackSize), s.duration, springEasing(s.duration, 0.9))
    }
    for (const direction of DIRECTIONS) setLabel(e.top, direction, 0, s.duration * 0.5)
  }

  function settle() {
    const e = engine.current
    const { cards: list, config: c } = live.current
    let changed = false
    while (e.flights.length > 0 && e.flights[0]!.done) {
      const f = e.flights.shift()!
      e.history.push({ position: f.position, direction: f.direction, x: f.x, y: f.y, rotation: f.rotation })
      if (e.history.length > HISTORY) e.history.shift()
      e.settled = f.position + 1
      const index = cardAt(f.position, list.length, c.infinite)
      const name = f.direction[0]!.toUpperCase() + f.direction.slice(1)
      emit('onSwiped', `${index}, card, '${f.direction}'`)
      emit(`onSwiped${name}`, `${index}, card`)
      const next = cardAt(e.settled, list.length, c.infinite)
      emit('onIndexChange', String(next === -1 ? list.length : next))
      if (!c.infinite && e.settled >= list.length) emit('onSwipedAll')
      changed = true
    }
    if (changed) sync()
  }

  function commit(direction: Direction, x: number, y: number, vx: number, vy: number): boolean {
    const e = engine.current
    const { cards: list, config: cfg } = live.current
    const position = e.top
    const index = cardAt(position, list.length, cfg.infinite)
    if (index === -1 || !els.current.has(position) || e.flights.length >= MAX_FLIGHTS) return false
    const c = measure()
    if (c.width <= 0 || c.height <= 0) return false
    const u = exitVector(direction, x, y, vx, vy, { x: 0, y: 0 })
    const startRotation = place(0, x, y, c, placement()).rotation
    const rotation = u.x === 0 ? startRotation : c.maxRotation * EXIT_ROTATION * Math.sign(u.x)
    const end = exitPoint(x, y, u, c.width, c.height, Math.max(Math.abs(rotation), Math.abs(startRotation)), { x: 0, y: 0 })
    const seconds = flyDuration(Math.hypot(end.x - x, end.y - y), Math.hypot(vx, vy), cfg.swipeAnimationDuration)
    const anim = animate(position, { tx: end.x, ty: end.y, rotation, scale: 1, opacity: 1 }, seconds, EASE_OUT)
    for (const d of DIRECTIONS) setLabel(position, d, d === direction ? 1 : 0, seconds * 0.5)
    const flight: Flight = { position, direction, done: false, x: end.x, y: end.y, rotation }
    e.flights.push(flight)
    e.top++
    emit('onSwipeCommit', `'${direction}', ${index}, card`)
    const finish = () => {
      flight.done = true
      settle()
    }
    if (anim === undefined) finish()
    else anim.finished.then(finish, finish)
    sync()
    return true
  }

  useImperativeHandle(ref, () => ({
    swipe(direction) {
      const e = engine.current
      if (e.dragging || e.pendingBack !== null) return false
      return commit(direction, 0, 0, 0, 0)
    },
    swipeBack() {
      const e = engine.current
      if (e.dragging || e.flights.length > 0 || e.pendingBack !== null) return false
      const h = e.history.pop()
      if (h === undefined) return false
      e.top = h.position
      e.settled = h.position
      e.pendingBack = h
      sync()
      const { cards: list, config: c } = live.current
      emit('onIndexChange', String(cardAt(e.top, list.length, c.infinite)))
      return true
    },
    jumpToCardIndex(index) {
      const e = engine.current
      if (e.dragging || e.flights.length > 0) return false
      const { cards: list, config: c } = live.current
      e.top = startPosition(index, list.length, c.infinite)
      e.settled = e.top
      e.history = []
      e.instant = true
      sync()
      const i = cardAt(e.top, list.length, c.infinite)
      emit('onIndexChange', String(i === -1 ? list.length : i))
      return true
    },
    getCardIndex() {
      const e = engine.current
      const { cards: list, config: c } = live.current
      const i = cardAt(e.settled, list.length, c.infinite)
      return i === -1 ? list.length : i
    },
  }))

  function onPointerDown(ev: React.PointerEvent<HTMLDivElement>) {
    if (ev.button !== 0) return
    const e = engine.current
    if (e.pendingBack !== null || !els.current.has(e.top)) return
    const v = visual(e.top)
    e.down = {
      id: ev.pointerId,
      pressX: ev.clientX,
      pressY: ev.clientY,
      originX: ev.clientX - v.tx,
      originY: ev.clientY - v.ty,
      started: false,
      x: v.tx,
      y: v.ty,
      samples: [],
      swiping: 0,
    }
    // A card in its reset spring is caught where it is.
    if (anims.current.has(e.top)) {
      write(e.top, v)
      for (let d = 1; d < live.current.config.stackSize; d++) {
        if (els.current.has(e.top + d)) write(e.top + d, visual(e.top + d))
      }
    }
    ev.currentTarget.setPointerCapture(ev.pointerId)
  }

  function onPointerMove(ev: React.PointerEvent<HTMLDivElement>) {
    const e = engine.current
    const down = e.down
    if (down === null || down.id !== ev.pointerId) return
    const c = live.current.config
    if (!down.started) {
      const mx = ev.clientX - down.pressX
      const my = ev.clientY - down.pressY
      if (Math.hypot(mx, my) < TAP_SLOP) return
      // A drag along a turned-off axis never starts, so a scrolling parent gets it.
      if ((!c.verticalSwipe && Math.abs(my) > Math.abs(mx)) || (!c.horizontalSwipe && Math.abs(mx) > Math.abs(my))) {
        e.down = null
        return
      }
      down.started = true
      e.dragging = true
      emit('onDragStart')
    }
    down.x = ev.clientX - down.originX
    down.y = ev.clientY - down.originY
    const now = performance.now()
    down.samples.push({ t: now, x: down.x, y: down.y })
    while (down.samples.length > 2 && now - down.samples[0]!.t > 100) down.samples.shift()
    const { vx, vy } = velocity(down.samples, now)
    placeDrag(down.x, down.y, vx, vy)
    down.swiping++
    emit('onSwiping', `${Math.round(down.x)}, ${Math.round(down.y)}`)
  }

  function velocity(samples: { t: number; x: number; y: number }[], now: number) {
    const last = samples[samples.length - 1]
    const first = samples[0]
    if (last === undefined || first === undefined || last === first || now - last.t > 60) return { vx: 0, vy: 0 }
    const dt = (last.t - first.t) / 1000
    if (dt <= 0) return { vx: 0, vy: 0 }
    return { vx: (last.x - first.x) / dt, vy: (last.y - first.y) / dt }
  }

  function onPointerEnd(ev: React.PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const e = engine.current
    const down = e.down
    if (down === null || down.id !== ev.pointerId) return
    e.down = null
    if (!down.started) {
      if (!cancelled) {
        const { cards: list, config: c } = live.current
        emit('onTapCard', String(cardAt(e.top, list.length, c.infinite)))
      }
      return
    }
    e.dragging = false
    live.current.onDrag?.(null)
    emit('onDragEnd')
    const { vx, vy } = velocity(down.samples, performance.now())
    const direction = cancelled ? null : decide(down.x, down.y, vx, vy, measure())
    if (direction !== null && commit(direction, down.x, down.y, vx, vy)) return
    springBack()
    if (!cancelled) emit('onSwipedAborted')
    // Renders that happened during the drag skipped the stack; put it right now.
    sync()
  }

  wheel.current = (ev: WheelEvent) => {
    const e = engine.current
    const c = live.current.config
    if (ev.ctrlKey) return // pinch to zoom
    const unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1
    // Content follows the fingers (natural scrolling), so the card moves against the scroll delta.
    const dx = -ev.deltaX * unit
    const dy = -ev.deltaY * unit
    const restartTimer = () => {
      if (wheelTimer.current !== null) clearTimeout(wheelTimer.current)
      wheelTimer.current = setTimeout(endWheel, WHEEL_END_MS)
    }
    // The momentum left over after a swipe ended early must not grab the next card.
    if (wheelMuted.current) {
      if (Math.abs(dx) > Math.abs(dy)) ev.preventDefault()
      restartTimer()
      return
    }
    let down = e.down
    if (down !== null && down.id !== WHEEL) return // a pointer drag owns the card
    if (down === null) {
      // Only a mostly horizontal swipe grabs the card: vertical ones scroll the page.
      if (!c.horizontalSwipe || Math.abs(dx) <= Math.abs(dy)) return
      if (e.pendingBack !== null || !els.current.has(e.top)) return
      const v = visual(e.top)
      down = { id: WHEEL, pressX: 0, pressY: 0, originX: 0, originY: 0, started: true, x: v.tx, y: v.ty, samples: [], swiping: 0 }
      e.down = down
      // A card in its reset spring is caught where it is.
      if (anims.current.has(e.top)) {
        write(e.top, v)
        for (let d = 1; d < c.stackSize; d++) {
          if (els.current.has(e.top + d)) write(e.top + d, visual(e.top + d))
        }
      }
      e.dragging = true
      emit('onDragStart')
    }
    ev.preventDefault()
    down.x += dx
    if (c.verticalSwipe) down.y += dy
    const now = performance.now()
    down.samples.push({ t: now, x: down.x, y: down.y })
    while (down.samples.length > 2 && now - down.samples[0]!.t > 100) down.samples.shift()
    const { vx, vy } = velocity(down.samples, now)
    placeDrag(down.x, down.y, vx, vy)
    down.swiping++
    emit('onSwiping', `${Math.round(down.x)}, ${Math.round(down.y)}`)
    restartTimer()
    // Momentum can carry the card far past the deck: once it is out, release now and ignore the rest.
    if (Math.abs(down.x) >= measure().width) {
      endWheel()
      wheelMuted.current = true
      restartTimer()
    }
  }

  function endWheel() {
    wheelTimer.current = null
    wheelMuted.current = false
    const e = engine.current
    const down = e.down
    if (down === null || down.id !== WHEEL) return
    e.down = null
    e.dragging = false
    live.current.onDrag?.(null)
    emit('onDragEnd')
    // Velocity at the last event: the release is only seen after a quiet gap, when the live velocity is 0.
    const last = down.samples[down.samples.length - 1]
    const { vx, vy } = last === undefined ? { vx: 0, vy: 0 } : velocity(down.samples, last.t)
    const direction = decide(down.x, down.y, vx, vy, measure())
    if (direction !== null && commit(direction, down.x, down.y, vx, vy)) return
    springBack()
    emit('onSwipedAborted')
    sync()
  }

  const positions: number[] = []
  visibleWindow(view.top, length, config.stackSize + 1, config.infinite, positions)
  const order = [...positions].reverse().concat(view.flying.filter((p) => !positions.includes(p)))

  const touchAction = !config.verticalSwipe ? 'pan-y' : !config.horizontalSwipe ? 'pan-x' : 'none'
  const ht = config.horizontalThreshold ?? size.width / 4
  const vt = config.verticalThreshold ?? size.height / 5
  const done = positions.length === 0

  return (
    <div
      ref={container}
      className={`relative select-none ${className ?? ''}`}
      style={{ touchAction, WebkitUserSelect: 'none', cursor: done ? 'default' : 'grab' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(ev) => onPointerEnd(ev, false)}
      onPointerCancel={(ev) => onPointerEnd(ev, true)}
    >
      {done && renderEmpty ? <div className="absolute inset-0">{renderEmpty()}</div> : null}
      {order.map((position) => {
        const index = cardAt(position, length, config.infinite)
        if (index === -1) return null
        const card = cards[index]!
        return (
          <div
            key={position}
            ref={(el) => {
              if (el) els.current.set(position, el)
              else els.current.delete(position)
            }}
            className="absolute inset-0 will-change-transform"
            style={{ opacity: 0, pointerEvents: 'none' }}
          >
            {renderCard(card, index)}
            {DIRECTIONS.map((direction) => {
              const label = overlayLabels?.[direction]
              if (label === undefined || config[LABEL_FLAG[direction]]) return null
              return (
                <div
                  key={direction}
                  ref={(el) => {
                    let m = labels.current.get(position)
                    if (el) {
                      if (m === undefined) labels.current.set(position, (m = new Map()))
                      m.set(direction, el)
                    } else m?.delete(direction)
                  }}
                  className="pointer-events-none absolute inset-0"
                  style={{ opacity: 0 }}
                >
                  {label()}
                </div>
              )
            })}
          </div>
        )
      })}
      {showGuides && size.width > 0 ? (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {config.horizontalSwipe ? (
            <>
              <div className="absolute inset-y-0 border-l border-dashed border-fd-primary/70" style={{ left: size.width / 2 - ht }} />
              <div className="absolute inset-y-0 border-l border-dashed border-fd-primary/70" style={{ left: size.width / 2 + ht }} />
            </>
          ) : null}
          {config.verticalSwipe ? (
            <>
              <div className="absolute inset-x-0 border-t border-dashed border-sky-500/70" style={{ top: size.height / 2 - vt }} />
              <div className="absolute inset-x-0 border-t border-dashed border-sky-500/70" style={{ top: size.height / 2 + vt }} />
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
