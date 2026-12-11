// The deck's state machine. Not React state: a drag, a fly-out and a settle never render (invariant 1).
//
// `top` is the position the next gesture or command acts on. It advances at release (ghost flights, plan 7.2).
// `settled` is the public position. It advances at settle, in commit order.
import {
  AnimationCurve,
  GestureRecognizerState,
  PanGestureRecognizer,
  TapGestureRecognizer,
  type Animator,
  type ViewSpec,
} from 'nitro-ui-renderer'
import { decide, type DecideConfig } from './logic/decide'
import { EXIT_ROTATION, exitPoint, exitVector, flyDuration, type Vector } from './logic/flight'
import { labelDirection, labelOpacity } from './logic/label'
import { dragProgress, place, rest, type PlaceConfig } from './logic/place'
import { DIRECTIONS, placement, type Direction } from './logic/types'
import { probe } from './probe'

/** The part of a NitroUI `ViewRef` the engine uses. Tests pass a fake. */
export interface CardView {
  setTranslation(x: number, y: number, z: number): void
  setRotation(degrees: number): void
  setScale(x: number, y: number, z: number): void
  opacity: number
  readonly translation: { x: number; y: number }
  animate(duration: number, curve: AnimationCurve, changes: () => void): Animator
  animateSpring(duration: number, dampingRatio: number, changes: () => void): Animator
  getFrameInWindow(): { x: number; y: number; width: number; height: number }
}

/** A label only fades. */
export interface LabelView {
  opacity: number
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
  /** The overlay label for `direction` on the card at `position`, if the app passed one. */
  labelAt(position: number, direction: Direction): LabelView | undefined
  /** Whether a card exists at `position` (finite decks end). */
  hasCard(position: number): boolean
  /** What the host needs later about the card at `position` (its card and key), read at commit. */
  capture(position: number): unknown
  onCommit(position: number, direction: Direction): void
  /** `token` is what `capture` returned at commit, so the callback names the swiped card even if `cards` changed. */
  onSettle(position: number, direction: Direction, token: unknown): void
  onAbort(): void
  onDragStart(): void
  onDragEnd(): void
  onTap(position: number): void
  /** Only called when the app passed `onSwiping`. */
  onSwiping: ((x: number, y: number) => void) | undefined
  /** No drag, no flight: the window may move to `top`. */
  onIdle(): void
  /** Move the window to `position` now (undo, jump). */
  requestWindow(position: number): void
}

/** At most this many cards fly at once. A swipe beyond it returns false. */
export const MAX_FLIGHTS = 2
/** Undo history length. */
export const HISTORY = 20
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
  /** Where it went, for undo. */
  x: number
  y: number
  rotation: number
  token: unknown
}

interface Gone {
  position: number
  direction: Direction
  x: number
  y: number
  rotation: number
  token: unknown
}

/** A card that was in flight when the deck was rebased. Its settle callbacks are the host's to run, after the commit. */
export interface Landed {
  position: number
  direction: Direction
  token: unknown
}

/** A swiped card's position in the new `cards`, or `null` when it is gone. */
export type Remap = (position: number, token: unknown) => number | null

export class Engine {
  readonly pan: PanGestureRecognizer
  readonly tap: TapGestureRecognizer
  readonly config: EngineConfig
  top = 0
  settled = 0
  dragging = false
  /** Set by `swipeBack` until the window commit brings the card back. */
  pendingBack: Gone | null = null
  private flights: Flight[] = []
  private history: Gone[] = []
  private container: ContainerView | null = null
  private startX = 0
  private startY = 0
  private reset: Animator | null = null
  private resetPosition = -1
  private disposed = false
  /** Last opacity written per label direction during a drag, so unchanged values are not written again. */
  private readonly shown = [0, 0, 0, 0]
  /** Drag progress the cards behind were last placed for. Past the threshold it stays at 1, so they are left alone. */
  private behindProgress = -1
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
    // With one axis off, a drag along it never starts, so a parent ScrollView gets it.
    pan.gestureRecognizerShouldBegin = (recognizer, view) => {
      const c = this.config
      if (c.horizontalSwipe && c.verticalSwipe) return true
      if (!c.horizontalSwipe && !c.verticalSwipe) return false
      const v = recognizer.velocity(view)
      const horizontal = Math.abs(v.x) >= Math.abs(v.y)
      return c.horizontalSwipe ? horizontal : !horizontal
    }
    this.pan = pan
    const tap = new TapGestureRecognizer()
    tap.onTap = () => {
      if (!this.disposed && this.pendingBack === null && this.host.hasCard(this.top)) this.host.onTap(this.top)
    }
    this.tap = tap
  }

  setContainer(view: ContainerView | null) {
    this.container = view
  }

  /** Start over at `position` (mount, jump while idle). Drops flights and history without callbacks. */
  resetTo(position: number) {
    this.stopReset()
    for (const flight of this.flights) flight.animator.stopAnimation(true)
    this.flights.length = 0
    this.history.length = 0
    this.pendingBack = null
    this.top = position
    this.settled = position
    this.dragging = false
  }

  /**
   * The top card moved without a swipe (`cards` changed, or a new `cardIndex`). Cards in flight land at once and
   * are returned in swipe order: they were swiped, so the host runs their callbacks, after the commit (never during
   * render). With `remap`, the undo history (and a pending undo) follows the cards to their new positions; cards that
   * are gone drop out of it. With `null` it is cleared, as for a jump. `dragEnded` says a finger was down: the drag is
   * dropped and the host owes `onDragEnd`.
   */
  rebase(position: number, remap: Remap | null): { landed: Landed[]; dragEnded: boolean } {
    this.stopReset()
    const landed: Landed[] = []
    for (const flight of this.flights) {
      flight.animator.stopAnimation(true)
      flight.view.opacity = 0
      landed.push({ position: flight.position, direction: flight.direction, token: flight.token })
      this.history.push({ position: flight.position, direction: flight.direction, x: flight.x, y: flight.y, rotation: flight.rotation, token: flight.token })
    }
    this.flights.length = 0
    if (this.history.length > HISTORY) this.history.splice(0, this.history.length - HISTORY)
    if (remap === null) {
      this.history.length = 0
      this.pendingBack = null
    } else {
      this.history = this.history.filter((gone) => {
        const next = remap(gone.position, gone.token)
        if (next === null) return false
        gone.position = next
        return true
      })
      const back = this.pendingBack
      if (back !== null) {
        const next = remap(back.position, back.token)
        if (next === null) this.pendingBack = null
        else back.position = next
      }
    }
    const dragEnded = this.dragging
    this.dragging = false
    this.top = position
    this.settled = position
    return { landed, dragEnded }
  }

  get inFlight(): number {
    return this.flights.length
  }

  get idle(): boolean {
    return !this.dragging && this.flights.length === 0
  }

  get canUndo(): boolean {
    return this.history.length > 0
  }

  dispose() {
    this.disposed = true
    this.stopReset()
    this.pan.dispose()
    this.tap.dispose()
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

  /**
   * Put the card at `position` where it rests, given the current top. Used after a window commit. `animated`
   * springs it there (undo moves the stack back one place).
   */
  placeAtRest(position: number, view: CardView, animated: boolean) {
    const back = this.pendingBack
    if (back !== null && back.position === position) {
      this.bringBack(back, view)
      return
    }
    const depth = position - this.top
    const c = this.config
    const visible = depth < c.stackSize
    rest(visible ? depth : c.stackSize - 1, c, this.out)
    const ty = this.out.ty
    const scale = this.out.scale
    for (const direction of DIRECTIONS) {
      const label = this.host.labelAt(position, direction)
      if (label !== undefined) label.opacity = 0
    }
    if (!animated) {
      // Rotation goes to 0 before scale changes, so a view never carries both (invariant 3).
      view.setRotation(0)
      view.setTranslation(0, ty, 0)
      view.setScale(scale, scale, 1)
      view.opacity = visible ? 1 : 0
      return
    }
    view.opacity = visible ? 1 : 0
    view
      .animateSpring(c.resetDuration, 0.9, () => {
        view.setTranslation(0, ty, 0)
        view.setScale(scale, scale, 1)
      })
      .startAnimation()
  }

  private onPan(recognizer: PanGestureRecognizer, view: ViewSpec) {
    // `view` is the container the recognizer is attached to. Translation is read against it, never against the
    // rotated card (spike P5: reading against the card skews by the full rotation on iOS).
    const state = recognizer.state
    if (state === GestureRecognizerState.Changed) {
      if (!this.dragging) return
      const timed = probe.frame
      if (timed === null) {
        this.frame(recognizer, view)
        return
      }
      const start = performance.now()
      this.frame(recognizer, view)
      timed(performance.now() - start)
      return
    }
    if (state === GestureRecognizerState.Began) this.began(recognizer, view)
    else if (state === GestureRecognizerState.Ended) this.ended(recognizer, view)
    else if (state === GestureRecognizerState.Cancelled || state === GestureRecognizerState.Failed) this.cancelled()
  }

  private began(recognizer: PanGestureRecognizer, container: ViewSpec) {
    if (this.disposed || this.pendingBack !== null || !this.measure()) return
    const view = this.host.viewAt(this.top)
    if (view === undefined || !this.host.hasCard(this.top)) return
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
    for (let i = 0; i < 4; i++) this.shown[i] = -1
    this.behindProgress = -1
    this.dragging = true
    this.host.onDragStart()
    this.frame(recognizer, container)
  }

  /**
   * The per-frame path: 7 JSI crossings with a 3-card stack (B2), 3 once the drag is past the threshold, plus a
   * label write when its step changes.
   */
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
    if (progress !== this.behindProgress) this.placeBehind(progress)
    this.showLabels(x, y)
    const onSwiping = this.host.onSwiping
    if (onSwiping !== undefined) onSwiping(x, y)
  }

  private placeBehind(progress: number) {
    this.behindProgress = progress
    const c = this.config
    const out = this.out
    for (let d = 1; d < c.stackSize; d++) {
      const behind = this.host.viewAt(this.top + d)
      if (behind === undefined) break
      rest(d - progress, c, out)
      behind.setTranslation(out.tx, out.ty, 0)
      behind.setScale(out.scale, out.scale, 1)
    }
  }

  private showLabels(x: number, y: number) {
    const c = this.config
    const active = labelDirection(x, y, c.horizontalThreshold, c.verticalThreshold)
    const along = active === 'left' || active === 'right' ? Math.abs(x) / c.horizontalThreshold : Math.abs(y) / c.verticalThreshold
    const opacity = active === null ? 0 : labelOpacity(along)
    for (let i = 0; i < 4; i++) {
      const direction = DIRECTIONS[i]!
      const value = direction === active && c.enabled[direction] ? opacity : 0
      if (this.shown[i] === value) continue
      const label = this.host.labelAt(this.top, direction)
      if (label !== undefined) label.opacity = value
      this.shown[i] = value
    }
  }

  private ended(recognizer: PanGestureRecognizer, container: ViewSpec) {
    if (!this.dragging) return
    this.dragging = false
    const t = recognizer.translation(container)
    const v = recognizer.velocity(container)
    const x = this.startX + t.x
    const y = this.startY + t.y
    this.host.onDragEnd()
    const direction = decide(x, y, v.x, v.y, this.config)
    if (direction !== null && this.commit(direction, x, y, v.x, v.y)) return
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

  /** Programmatic swipe: the same path as a release with no movement. Works for disabled directions, as in RN. */
  swipe(direction: Direction): boolean {
    if (this.disposed || this.dragging || this.pendingBack !== null || !this.measure()) return false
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
    const position = this.top
    const token = this.host.capture(position)
    const label = this.host.labelAt(position, direction)
    const animator = view.animate(duration, AnimationCurve.EaseOut, () => {
      view.setTranslation(ex, ey, 0)
      view.setRotation(rotation)
      // The direction's label shows fully as the card leaves, also for buttons.
      if (label !== undefined) label.opacity = 1
    })
    animator.startAnimation()
    for (const other of DIRECTIONS) {
      if (other === direction) continue
      const l = this.host.labelAt(position, other)
      if (l !== undefined) l.opacity = 0
    }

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

    const flight: Flight = {
      position,
      direction,
      view,
      animator,
      settled: false,
      tries: 0,
      maxTries: Math.ceil((duration * 3000) / SETTLE_RETRY_MS),
      x: ex,
      y: ey,
      rotation,
      token,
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
      this.history.push({ position: done.position, direction: done.direction, x: done.x, y: done.y, rotation: done.rotation, token: done.token })
      if (this.history.length > HISTORY) this.history.shift()
      this.host.onSettle(done.position, done.direction, done.token)
      if (this.disposed) return
    }
    this.maybeIdle()
  }

  /**
   * Undo: the last card comes back from where it left. `false` while a finger is down, a card is flying, or there
   * is nothing to undo. The window moves first; the card animates in when the commit places it.
   */
  swipeBack(): boolean {
    if (this.disposed || !this.idle || this.pendingBack !== null) return false
    const gone = this.history.pop()
    if (gone === undefined) return false
    this.stopReset()
    this.pendingBack = gone
    this.top = gone.position
    this.settled = gone.position
    this.host.requestWindow(gone.position)
    return true
  }

  private bringBack(gone: Gone, view: CardView) {
    const c = this.config
    this.pendingBack = null
    // Scale back to 1 while rotation is still 0, then put it where it left (invariant 3).
    view.setRotation(0)
    view.setScale(1, 1, 1)
    view.setTranslation(gone.x, gone.y, 0)
    view.setRotation(gone.rotation)
    view.opacity = 1
    const label = this.host.labelAt(gone.position, gone.direction)
    if (label !== undefined) label.opacity = 1
    const reset = view.animateSpring(c.resetDuration, c.resetDampingRatio, () => {
      view.setTranslation(0, 0, 0)
      view.setRotation(0)
      if (label !== undefined) label.opacity = 0
    })
    reset.startAnimation()
    this.reset = reset
    this.resetPosition = gone.position
  }

  /** Jump without animation. Clears the undo history. */
  jump(position: number): boolean {
    if (this.disposed || !this.idle || this.pendingBack !== null) return false
    this.resetTo(position)
    this.host.requestWindow(position)
    return true
  }

  private springBack() {
    const position = this.top
    const view = this.host.viewAt(position)
    if (view === undefined) return
    const c = this.config
    this.stopReset()
    const reset = view.animateSpring(c.resetDuration, c.resetDampingRatio, () => {
      view.setTranslation(0, 0, 0)
      view.setRotation(0)
      for (const direction of DIRECTIONS) {
        const label = this.host.labelAt(position, direction)
        if (label !== undefined) label.opacity = 0
      }
    })
    reset.startAnimation()
    this.reset = reset
    this.resetPosition = position
    for (let d = 1; d < c.stackSize; d++) {
      const behind = this.host.viewAt(position + d)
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
