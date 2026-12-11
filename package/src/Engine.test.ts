// The engine with fake views and recognizers: the plan's state tests (11.1) and budgets B2 and B4.
import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { heapStats } from 'bun:jsc'

enum State {
  Possible,
  Began,
  Changed,
  Ended,
  Cancelled,
  Failed,
}

/** Counts calls that would cross into native code on a device. */
let crossings = 0
const point = { x: 0, y: 0 }
const speed = { x: 0, y: 0 }

class FakeRecognizer {
  state = State.Possible
  isEnabled = true
  onPan: ((r: FakeRecognizer, view: unknown) => void) | undefined
  onTap: (() => void) | undefined
  gestureRecognizerShouldBegin: unknown
  translation() {
    crossings++
    return point
  }
  velocity() {
    crossings++
    return speed
  }
  dispose() {}
}

mock.module('nitro-ui-renderer', () => ({
  AnimationCurve: { Linear: 0, EaseIn: 1, EaseOut: 2, EaseInOut: 3 },
  GestureRecognizerState: State,
  PanGestureRecognizer: FakeRecognizer,
  TapGestureRecognizer: FakeRecognizer,
}))

const { Engine, HISTORY, MAX_FLIGHTS } = await import('./Engine')
type Engine = InstanceType<typeof Engine>
type Direction = 'left' | 'right' | 'top' | 'bottom'

interface FakeAnimator {
  stopped: boolean
  startAnimation(): void
  stopAnimation(finish: boolean): void
}

class FakeView {
  x = 0
  y = 0
  rotation = 0
  scale = 1
  alpha = 1
  readonly translation = { x: 0, y: 0 }
  readonly frame = { x: 0, y: 0, width: 300, height: 450 }
  setTranslation(x: number, y: number) {
    crossings++
    this.x = x
    this.y = y
  }
  setRotation(degrees: number) {
    crossings++
    this.rotation = degrees
  }
  setScale(x: number) {
    crossings++
    this.scale = x
  }
  get opacity() {
    return this.alpha
  }
  set opacity(value: number) {
    crossings++
    this.alpha = value
  }
  private animator(changes: () => void): FakeAnimator {
    // Applies the end state at once, as a finished animation would.
    return {
      stopped: false,
      startAnimation: () => changes(),
      stopAnimation() {
        this.stopped = true
      },
    }
  }
  animate(_d: number, _c: number, changes: () => void) {
    return this.animator(changes)
  }
  animateSpring(_d: number, _r: number, changes: () => void) {
    return this.animator(changes)
  }
  getFrameInWindow() {
    this.frame.x = this.x
    this.frame.y = this.y
    return this.frame
  }
}

const container = {
  getFrame: () => ({ x: 0, y: 0, width: 300, height: 450 }),
  getFrameInWindow: () => ({ x: 0, y: 0, width: 300, height: 450 }),
}

let views: FakeView[]
let length: number
let log: string[]
let engine: Engine

function make(cards = 10, stackSize = 3) {
  length = cards
  // Each engine writes to its own log, so timers left over from an earlier test cannot leak into this one.
  const own: string[] = []
  log = own
  views = Array.from({ length: 50 }, () => new FakeView())
  engine = new Engine(
    {
      viewAt: (p) => (p >= 0 && p < length ? views[p] : undefined),
      labelAt: () => undefined,
      hasCard: (p) => p >= 0 && p < length,
      onCommit: (p, d) => own.push(`commit ${p} ${d}`),
      capture: (p) => `card${p}`,
      onSettle: (p, d, t) => own.push(`settle ${p} ${d}${t === `card${p}` ? '' : ` token ${String(t)}`}`),
      onAbort: () => own.push('abort'),
      onDragStart: () => {},
      onDragEnd: () => {},
      onTap: (p) => own.push(`tap ${p}`),
      onSwiping: undefined,
      onIdle: () => own.push('idle'),
      requestWindow: (p) => own.push(`window ${p}`),
    },
    {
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
      stackSize,
      swipeAnimationDuration: 0.3,
      resetDuration: 0.4,
      resetDampingRatio: 0.7,
    },
  )
  engine.setContainer(container)
}

const pan = () => engine.pan as unknown as FakeRecognizer
function drag(state: State, x: number, y = 0) {
  point.x = x
  point.y = y
  pan().state = state
  pan().onPan!(pan(), container)
}
const flown = () => new Promise<void>((resolve) => setTimeout(resolve, 340))

beforeEach(() => {
  speed.x = 0
  speed.y = 0
  make()
})

describe('budgets', () => {
  test('B2: at most 10 native calls per drag frame with a 3-card stack', () => {
    drag(State.Began, 0)
    for (const x of [5, 30, 60]) {
      crossings = 0
      drag(State.Changed, x)
      expect(crossings).toBeLessThanOrEqual(10)
    }
  })

  test('B2: past the threshold the cards behind are not written again', () => {
    drag(State.Began, 0)
    drag(State.Changed, 150)
    crossings = 0
    drag(State.Changed, 170)
    expect(crossings).toBe(3)
  })

  test('B2: stackSize 5 stays at 2 calls per extra card', () => {
    make(10, 5)
    drag(State.Began, 0)
    crossings = 0
    drag(State.Changed, 40)
    expect(crossings).toBe(1 + 2 + 2 * 4)
    // Exactly 7 with the default stack of 3.
    make()
    drag(State.Began, 0)
    crossings = 0
    drag(State.Changed, 40)
    expect(crossings).toBe(7)
  })

  test('B4: no allocations per drag frame', () => {
    drag(State.Began, 0)
    for (let i = 0; i < 1000; i++) drag(State.Changed, i % 80)
    Bun.gc(true)
    const before = heapStats().objectCount
    for (let i = 0; i < 100_000; i++) drag(State.Changed, i % 80)
    Bun.gc(true)
    const after = heapStats().objectCount
    // A few objects of slack for the runtime itself; a per-frame allocation would add 100,000.
    expect(after - before).toBeLessThan(100)
  })
})

describe('state', () => {
  test('a drag past the threshold commits; a short one aborts', async () => {
    drag(State.Began, 0)
    drag(State.Changed, 20)
    drag(State.Ended, 20)
    expect(log).toEqual(['abort', 'idle'])
    expect(engine.top).toBe(0)
    drag(State.Began, 0)
    drag(State.Changed, 120)
    drag(State.Ended, 120)
    expect(log.slice(2)).toEqual(['commit 0 right'])
    expect(engine.top).toBe(1)
    expect(engine.settled).toBe(0)
    await flown()
    expect(log.slice(3)).toEqual(['settle 0 right', 'idle'])
    expect(engine.settled).toBe(1)
  })

  test('a flick below the distance commits', () => {
    drag(State.Began, 0)
    speed.x = -1500
    drag(State.Ended, -30)
    expect(log).toEqual(['commit 0 left'])
  })

  test('a disabled direction springs back', () => {
    engine.config.enabled.right = false
    drag(State.Began, 0)
    drag(State.Ended, 200)
    expect(log).toEqual(['abort', 'idle'])
    expect(views[0]!.x).toBe(0)
  })

  test('three quick commits advance exactly three; the flight cap returns false', async () => {
    expect(engine.swipe('right')).toBe(true)
    expect(engine.swipe('left')).toBe(true)
    expect(engine.inFlight).toBe(MAX_FLIGHTS)
    expect(engine.swipe('right')).toBe(false)
    await flown()
    expect(engine.swipe('right')).toBe(true)
    await flown()
    expect(engine.settled).toBe(3)
    expect(log.filter((l) => l.startsWith('settle'))).toEqual(['settle 0 right', 'settle 1 left', 'settle 2 right'])
  })

  test('the next card can be grabbed while the last one flies (B9)', () => {
    engine.swipe('right')
    drag(State.Began, 0)
    drag(State.Changed, 150)
    drag(State.Ended, 150)
    expect(log).toEqual(['commit 0 right', 'commit 1 right'])
  })

  test('the window commit waits for idle (invariant 7)', async () => {
    engine.swipe('right')
    await new Promise((r) => setTimeout(r, 200))
    drag(State.Began, 0)
    await flown()
    expect(log).toContain('settle 0 right')
    expect(log).not.toContain('idle')
    drag(State.Ended, 0)
    expect(log.at(-1)).toBe('idle')
  })

  test('commands are refused while a finger is down', () => {
    drag(State.Began, 0)
    expect(engine.swipe('left')).toBe(false)
  })

  test('undo history is capped and jump clears it', async () => {
    make(100)
    engine.config.swipeAnimationDuration = 0.15
    for (let i = 0; i < HISTORY + 5; i++) {
      expect(engine.swipe('right')).toBe(true)
      await new Promise((r) => setTimeout(r, 90))
    }
    await flown()
    let undone = 0
    while (engine.swipeBack()) {
      undone++
      engine.placeAtRest(engine.top, views[engine.top]!, true)
    }
    expect(undone).toBe(HISTORY)
    expect(engine.settled).toBe(5)
    engine.swipe('right')
    await flown()
    expect(engine.jump(40)).toBe(true)
    expect(engine.swipeBack()).toBe(false)
  })

  test('swipeBack brings the card back to rest from where it left', async () => {
    engine.swipe('left')
    await flown()
    const gone = views[0]!
    expect(gone.alpha).toBe(0)
    expect(engine.swipeBack()).toBe(true)
    expect(log.at(-1)).toBe('window 0')
    engine.placeAtRest(0, gone, true)
    expect([gone.x, gone.y, gone.rotation, gone.alpha]).toEqual([0, 0, 0, 1])
  })

  test('a finite deck ends: no swipe past the last card', async () => {
    make(1)
    expect(engine.swipe('right')).toBe(true)
    await flown()
    expect(engine.swipe('right')).toBe(false)
  })

  test('dispose mid-flight fires nothing', async () => {
    engine.swipe('right')
    engine.dispose()
    await flown()
    expect(log).toEqual(['commit 0 right'])
  })

  test('back cards never rotate and the top card never scales (invariant 3)', () => {
    drag(State.Began, 0)
    for (const x of [-140, -60, 0, 60, 140]) {
      drag(State.Changed, x, x / 3)
      expect(views[0]!.scale).toBe(1)
      expect(views[1]!.rotation).toBe(0)
      expect(views[2]!.rotation).toBe(0)
    }
  })
})

describe('rebase (cards changed, or a new cardIndex)', () => {
  // A prepend: every swiped card moves one place down.
  const prepend = (position: number) => position + 1

  test('cards in flight land at once and are handed back in swipe order, not dropped', () => {
    engine.swipe('right')
    engine.swipe('left')
    const r = engine.rebase(3, prepend)
    expect(r.landed).toEqual([
      { position: 0, direction: 'right', token: 'card0' },
      { position: 1, direction: 'left', token: 'card1' },
    ])
    expect(r.dragEnded).toBe(false)
    expect(engine.inFlight).toBe(0)
    expect([engine.top, engine.settled]).toEqual([3, 3])
    expect(views[0]!.alpha).toBe(0)
    expect(views[1]!.alpha).toBe(0)
  })

  test('a landed card is never settled a second time by its old timer', async () => {
    engine.swipe('right')
    engine.rebase(2, prepend)
    await flown()
    expect(log.filter((l) => l.startsWith('settle'))).toEqual([])
  })

  test('the undo history follows the cards to their new places', async () => {
    engine.swipe('right')
    await flown()
    engine.swipe('left')
    engine.rebase(3, prepend)
    expect(engine.swipeBack()).toBe(true)
    expect(engine.top).toBe(2)
    expect(log.at(-1)).toBe('window 2')
    engine.placeAtRest(2, views[2]!, true)
    expect(engine.swipeBack()).toBe(true)
    expect(log.at(-1)).toBe('window 1')
  })

  test('a swiped card that is gone from cards drops out of the history', async () => {
    engine.swipe('right')
    await flown()
    engine.swipe('right')
    await flown()
    // card0 removed: card1 moves to 0, the top card (2) to 1.
    engine.rebase(1, (p, token) => (token === 'card0' ? null : p - 1))
    expect(engine.swipeBack()).toBe(true)
    expect(engine.top).toBe(0)
    engine.placeAtRest(0, views[0]!, true)
    expect(engine.swipeBack()).toBe(false)
  })

  test('without a remap (a new cardIndex) the history is cleared but flights still land', () => {
    engine.swipe('right')
    const r = engine.rebase(7, null)
    expect(r.landed.map((l) => l.token)).toEqual(['card0'])
    expect(engine.swipeBack()).toBe(false)
  })

  test('a finger down is dropped and reported, and its release does nothing', () => {
    drag(State.Began, 0)
    drag(State.Changed, 150)
    const r = engine.rebase(1, prepend)
    expect(r.dragEnded).toBe(true)
    drag(State.Ended, 150)
    expect(log.filter((l) => l.startsWith('commit'))).toEqual([])
    expect(engine.swipe('right')).toBe(true)
  })
})

test('settle callbacks carry the token captured at commit', async () => {
  engine.swipe('right')
  await flown()
  expect(log).toContain('settle 0 right')
})
