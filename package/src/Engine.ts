// The deck's state machine. Not React state: a drag, a fly-out and a settle never render (invariant 1).
//
// `top` is the position the next gesture or command acts on. It advances at release (ghost flights, plan 7.2).
// `settled` is the public position. It advances at settle, in commit order.
import { AnimationCurve, GestureRecognizerState, PanGestureRecognizer, type Animator, type ViewSpec } from 'nitro-ui-renderer'
import { decide, type DecideConfig } from './logic/decide'
import { EXIT_ROTATION, exitPoint, exitVector, flyDuration, type Vector } from './logic/flight'
import { dragProgress, place, rest, type PlaceConfig } from './logic/place'
import { placement, type Direction } from './logic/types'

/** The part of a NitroUI `ViewRef` the engine uses. Tests pass a fake. */
export interface CardView {
  setTranslation(x: number, y: number, z: number): void
  setRotation(degrees: number): void
  setScale(x: number, y: number, z: number): void
  opacity: number
  readonly translation: { x: number; y: number }
  readonly rotation: number
  animate(duration: number, curve: AnimationCurve, changes: () => void): Animator
  animateSpring(duration: number, dampingRatio: number, changes: () => void): Animator
  getFrameInWindow(): { x: number; y: number; width: number; height: number }
}

export interface ContainerView {
  getFrame(): { x: number; y: number; width: number; height: number }
  getFrameInWindow(): { x: number; y: number; width: number; height: number }
}

export interface EngineConfig extends DecideConfig, PlaceConfig {
  /** App-set thresholds. `undefined` means a quarter of the width and a fifth of the height. */
  horizontalThresholdOption: number | undefined
  verticalThresholdOption: number | undefined
  /** Visible cards including the top. */
  stackSize: number
  /** Upper bound of a fly-out, seconds. */
  swipeAnimationDuration: number
  resetDuration: number
  resetDampingRatio: number
}

export interface EngineHost {
  /** The mounted card view at `position`, or undefined when that position is not mounted. */
  viewAt(position: number): CardView | undefined
  /** Whether a card exists at `position` (finite decks end). */
  hasCard(position: number): boolean
  onCommit(position: number, direction: Direction): void
  onSettle(position: number, direction: Direction): void
  onAbort(): void
  onDragStart(): void
  onDragEnd(): void
  /** Only called when the app passed `onSwiping`. */
  onSwiping: ((x: number, y: number) => void) | undefined
  /** No drag, no flight: the window may move to `top`. */
  onIdle(): void
}

/** At most this many cards fly at once. A swipe beyond it returns false. */
export const MAX_FLIGHTS = 2
/** How often the settle check looks again while a card is still on screen, ms. */
const SETTLE_RETRY_MS = 50

interface Flight {
  position: number
  direction: Direction
  view: CardView
  animator: Animator
  settled: boolean
  tries: number
  maxTries: number
}

export class Engine {
  readonly pan: PanGestureRecognizer
  readonly config: EngineConfig
  top = 0
  settled = 0
  dragging = false
  private flights: Flight[] = []
  private container: ContainerView | null = null
  private startX = 0
  private startY = 0
  private reset: Animator | null = null
  private resetPosition = -1
  private disposed = false
  private readonly out = placement()
  private readonly unit: Vector = { x: 0, y: 0 }
  private readonly exit: Vector = { x: 0, y: 0 }

  constructor(
    readonly host: EngineHost,
    config: EngineConfig,
  ) {
    this.config = config
    const pan = new PanGestureRecognizer()
    pan.onPan = (recognizer, view) => this.onPan(recognizer, view)
    this.pan = pan
  }

  setContainer(view: ContainerView | null) {
    this.container = view
  }

  /** Start over at `position` (mount, jump). Drops flights without callbacks. */
  resetTo(position: number) {
    this.stopReset()
    for (const flight of this.flights) flight.animator.stopAnimation(true)
    this.flights.length = 0
    this.top = position
    this.settled = position
    this.dragging = false
  }

  get inFlight(): number {
    return this.flights.length
  }

  get idle(): boolean {
    return !this.dragging && this.flights.length === 0
  }

  dispose() {
    this.disposed = true
    this.stopReset()
    this.pan.dispose()
  }

  // Size, read once per gesture or command, and when the window is placed (plan 7.4).
  measure(): boolean {
    const container = this.container
    if (container === null) return false
    const frame = container.getFrame()
    if (!(frame.width > 0 && frame.height > 0)) return false
    const c = this.config
    c.width = frame.width
    c.height = frame.height
    c.horizontalThreshold = c.horizontalThresholdOption ?? frame.width / 4
    c.verticalThreshold = c.verticalThresholdOption ?? frame.height / 5
    return true
  }

  /** Put the card at `position` where it rests, given the current top. Used after a window commit. */
  placeAtRest(position: number, view: CardView) {
    const depth = position - this.top
    const c = this.config
    const visible = depth < c.stackSize
    // Rotation goes to 0 before scale changes, so a view never carries both (invariant 3).
    view.setRotation(0)
    rest(visible ? depth : c.stackSize - 1, c, this.out)
    view.setTranslation(this.out.tx, this.out.ty, 0)
    view.setScale(this.out.scale, this.out.scale, 1)
    view.opacity = visible ? 1 : 0
  }

  // `view` is the container the recognizer is attached to. Translation is read against it, never against the
  // rotated card (spike P5: reading against the card skews by the full rotation on iOS).
  private onPan(recognizer: PanGestureRecognizer, view: ViewSpec) {
    const state = recognizer.state
    if (state === GestureRecognizerState.Changed) {
      if (this.dragging) this.frame(recognizer, view)
      return
    }
    if (state === GestureRecognizerState.Began) this.began(recognizer, view)
    else if (state === GestureRecognizerState.Ended) this.ended(recognizer, view)
    else if (state === GestureRecognizerState.Cancelled || state === GestureRecognizerState.Failed) this.cancelled()
  }

  private began(recognizer: PanGestureRecognizer, container: ViewSpec) {
    if (this.disposed || !this.measure()) return
    const view = this.host.viewAt(this.top)
    if (view === undefined) return
    this.startX = 0
    this.startY = 0
    if (this.reset !== null && this.resetPosition === this.top) {
      // Catch the card in its reset spring and carry on from where it is on screen (spike P7: 0 pt jump).
      this.reset.stopAnimation(true)
      this.reset = null
      const t = view.translation
      this.startX = t.x
      this.startY = t.y
    }
    this.dragging = true
    this.host.onDragStart()
    this.frame(recognizer, container)
  }

  /** The per-frame path: 9 JSI crossings with a 3-card stack (plan 4.3). No allocation. */
  private frame(recognizer: PanGestureRecognizer, container: ViewSpec) {
    const view = this.host.viewAt(this.top)
    if (view === undefined) return
    const t = recognizer.translation(container)
    const x = this.startX + t.x
    const y = this.startY + t.y
    const c = this.config
    const out = this.out
    place(0, x, y, c, out)
    view.setTranslation(out.tx, out.ty, 0)
    view.setRotation(out.rotation)
    const progress = dragProgress(x, y, c)
    for (let d = 1; d < c.stackSize; d++) {
      const behind = this.host.viewAt(this.top + d)
      if (behind === undefined) break
      rest(d - progress, c, out)
      behind.setTranslation(out.tx, out.ty, 0)
      behind.setScale(out.scale, out.scale, 1)
    }
    const onSwiping = this.host.onSwiping
    if (onSwiping !== undefined) onSwiping(x, y)
  }

  private ended(recognizer: PanGestureRecognizer, container: ViewSpec) {
    if (!this.dragging) return
    this.dragging = false
    const t = recognizer.translation(container)
    const v = recognizer.velocity(container)
    const x = this.startX + t.x
    const y = this.startY + t.y
    const vx = v.x
    const vy = v.y
    this.host.onDragEnd()
    const direction = decide(x, y, vx, vy, this.config)
    if (direction !== null && this.commit(direction, x, y, vx, vy)) return
    this.springBack()
    if (direction === null) this.host.onAbort()
    this.maybeIdle()
  }

  private cancelled() {
    if (!this.dragging) return
    this.dragging = false
    this.host.onDragEnd()
    this.springBack()
    this.maybeIdle()
  }

  /** Programmatic swipe: the same path as a release with no movement. */
  swipe(direction: Direction): boolean {
    if (this.disposed || this.dragging || !this.measure()) return false
    return this.commit(direction, 0, 0, 0, 0)
  }

  private commit(direction: Direction, x: number, y: number, vx: number, vy: number): boolean {
    const view = this.host.viewAt(this.top)
    if (view === undefined || !this.host.hasCard(this.top) || this.flights.length >= MAX_FLIGHTS) return false
    const c = this.config
    if (this.resetPosition === this.top) this.stopReset()

    const u = exitVector(direction, x, y, vx, vy, this.unit)
    const startRotation = place(0, x, y, c, this.out).rotation
    const rotation = u.x === 0 ? startRotation : c.maxRotation * EXIT_ROTATION * Math.sign(u.x)
    const end = exitPoint(x, y, u, c.width, c.height, Math.max(Math.abs(rotation), Math.abs(startRotation)), this.exit)
    const ex = end.x
    const ey = end.y
    const duration = flyDuration(Math.hypot(ex - x, ey - y), Math.hypot(vx, vy), c.swipeAnimationDuration)
    const animator = view.animate(duration, AnimationCurve.EaseOut, () => {
      view.setTranslation(ex, ey, 0)
      view.setRotation(rotation)
    })
    animator.startAnimation()

    // The cards behind move up one place. They are already most of the way there from the drag.
    for (let d = 1; d <= c.stackSize; d++) {
      const behind = this.host.viewAt(this.top + d)
      if (behind === undefined) break
      if (d === c.stackSize) {
        // The preload card becomes the back card: it is already in place, it only shows.
        behind.opacity = 1
        continue
      }
      rest(d - 1, c, this.out)
      const ty = this.out.ty
      const scale = this.out.scale
      behind
        .animateSpring(0.35, 0.9, () => {
          behind.setTranslation(0, ty, 0)
          behind.setScale(scale, scale, 1)
        })
        .startAnimation()
    }

    const position = this.top
    const flight: Flight = {
      position,
      direction,
      view,
      animator,
      settled: false,
      tries: 0,
      maxTries: Math.ceil((duration * 3000) / SETTLE_RETRY_MS),
    }
    this.flights.push(flight)
    this.top++
    this.host.onCommit(position, direction)
    setTimeout(() => this.settleCheck(flight), duration * 1000 + 16)
    return true
  }

  // Animator has no completion callback in NitroUI 0.4.0, and Android scales durations by the system animator
  // scale. So a card settles when it is seen outside the container, not when a timer says so (plan 7.5).
  private settleCheck(flight: Flight) {
    if (this.disposed || !this.flights.includes(flight)) return
    const container = this.container
    let outside = true
    if (container !== null) {
      const f = flight.view.getFrameInWindow()
      const c = container.getFrameInWindow()
      outside = f.x + f.width <= c.x || f.x >= c.x + c.width || f.y + f.height <= c.y || f.y >= c.y + c.height
    }
    if (!outside && ++flight.tries < flight.maxTries) {
      setTimeout(() => this.settleCheck(flight), SETTLE_RETRY_MS)
      return
    }
    if (!outside) flight.animator.stopAnimation(true)
    flight.view.opacity = 0
    flight.settled = true
    // Callbacks run in commit order, even when a later flick leaves first.
    while (this.flights.length > 0 && this.flights[0]!.settled) {
      const done = this.flights.shift()!
      this.settled = done.position + 1
      this.host.onSettle(done.position, done.direction)
      if (this.disposed) return
    }
    this.maybeIdle()
  }

  private springBack() {
    const view = this.host.viewAt(this.top)
    if (view === undefined) return
    const c = this.config
    this.stopReset()
    const reset = view.animateSpring(c.resetDuration, c.resetDampingRatio, () => {
      view.setTranslation(0, 0, 0)
      view.setRotation(0)
    })
    reset.startAnimation()
    this.reset = reset
    this.resetPosition = this.top
    for (let d = 1; d < c.stackSize; d++) {
      const behind = this.host.viewAt(this.top + d)
      if (behind === undefined) break
      rest(d, c, this.out)
      const ty = this.out.ty
      const scale = this.out.scale
      behind
        .animateSpring(c.resetDuration, 0.9, () => {
          behind.setTranslation(0, ty, 0)
          behind.setScale(scale, scale, 1)
        })
        .startAnimation()
    }
  }

  private stopReset() {
    if (this.reset !== null) this.reset.stopAnimation(true)
    this.reset = null
    this.resetPosition = -1
  }

  private maybeIdle() {
    if (this.idle && !this.disposed) this.host.onIdle()
  }
}
