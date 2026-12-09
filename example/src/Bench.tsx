// The bench screen (plan section 6). Every number is shown as plain text, so scripts and Maestro can read it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimationCurve, Text, View, type ViewRef } from 'nitro-ui-renderer'
import { CardSwipe, type CardSwipeRef, type Direction } from 'nitro-ui-card-swipe'
import { probe } from 'nitro-ui-card-swipe/probe'
import { Button } from './Button'
import { ProfileCard, profiles, type CardKind } from './Cards'
import { Samples, busy, fixed } from './stats'

const frames = new Samples()
const commits = new Samples()
const rafs = new Samples()
const mountDeck = new Samples(64)
const mountPlain = new Samples(64)

const DECKS = { 10: profiles(10), 5000: profiles(5000) } as const
const DIRECTIONS: Direction[] = ['right', 'left', 'top', 'bottom']

interface HermesStats {
  js_heapSize?: number
  js_allocatedBytes?: number
  js_numGCs?: number
}
const hermes = (globalThis as { HermesInternal?: { getInstrumentedStats?: () => HermesStats } }).HermesInternal
const gc = (globalThis as { gc?: () => void }).gc

function heapLine() {
  const s = hermes?.getInstrumentedStats?.()
  if (s === undefined) return 'Heap n/a'
  const mb = (b = 0) => (b / 1048576).toFixed(2)
  return `Heap size=${mb(s.js_heapSize)} used=${mb(s.js_allocatedBytes)} gcs=${s.js_numGCs ?? 0} gc()=${gc ? 'yes' : 'no'}`
}

function line(name: string, s: Samples) {
  const r = s.summary()
  return `${name} n=${r.n} p50=${fixed(r.p50)} p95=${fixed(r.p95)} p99=${fixed(r.p99)} max=${fixed(r.max)}`
}

// B12: JS from the first render of a subtree to its parent's layout effect (child effects run first).
function Timed({ onDone, children }: { onDone: (ms: number) => void; children: React.ReactNode }) {
  const start = useRef(performance.now())
  useLayoutEffect(() => onDone(performance.now() - start.current), [onDone])
  return <>{children}</>
}

function PlainThree() {
  const cards = DECKS[10]
  return (
    <View layout={{ flex: 1 }}>
      {[2, 1, 0].map((i) => (
        <View key={i} layout={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          <ProfileCard profile={cards[i]!} index={i} />
        </View>
      ))}
    </View>
  )
}

export function Bench() {
  const deck = useRef<CardSwipeRef>(null)
  const [kind, setKind] = useState<CardKind>('plain')
  const [stackSize, setStackSize] = useState(3)
  const [length, setLength] = useState<10 | 5000>(10)
  const [busyFrame, setBusyFrame] = useState(false)
  const [block, setBlock] = useState<'none' | 'settle' | 'flight'>('none')
  const [blockMs, setBlockMs] = useState(100)
  const [slow, setSlow] = useState(false)
  const [, refresh] = useState(0)
  const [swipes, setSwipes] = useState(0)
  // A clock that only ticks while JS runs, for the freeze test (B11): a card region that changes while the clock
  // does not was animated by the platform, not by JS.
  const [clock, setClock] = useState<number | null>(null)
  useEffect(() => {
    if (clock === null) return
    const id = setInterval(() => setClock((n) => (n ?? 0) + 1), 100)
    return () => clearInterval(id)
  }, [clock === null])
  const [mount, setMount] = useState<{ n: number; what: 'deck' | 'plain' } | null>(null)
  const auto = useRef(0)
  // Control for B14: Animators alone, on a hidden view, with no swipes and no card renders.
  const probeView = useRef<ViewRef>(null)
  const [animators, setAnimators] = useState(0)
  const runAnimators = (n: number) => {
    let left = n
    const step = () => {
      const v = probeView.current
      if (v === null || left <= 0) return
      for (let i = 0; i < 10 && left > 0; i++, left--) {
        const x = left % 2
        v.animate(0.02, AnimationCurve.EaseOut, () => v.setTranslation(x, 0, 0)).startAnimation()
      }
      setTimeout(step, 30)
    }
    step()
    setTimeout(() => setAnimators((a) => a + n), (n / 10) * 30 + 200)
  }
  const raf = useRef({ id: 0, last: 0 })

  useEffect(() => {
    probe.frame = (ms) => frames.push(ms)
    probe.commit = (ms) => commits.push(ms)
    return () => {
      probe.frame = null
      probe.commit = null
    }
  }, [])

  // Readout refresh, never during a drag.
  const later = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const show = () => {
    clearTimeout(later.current)
    later.current = setTimeout(() => refresh((n) => n + 1), 400)
  }

  const startRaf = () => {
    const r = raf.current
    r.last = 0
    const tick = (t: number) => {
      if (r.last > 0) rafs.push(t - r.last)
      r.last = t
      r.id = requestAnimationFrame(tick)
    }
    r.id = requestAnimationFrame(tick)
  }
  const stopRaf = () => cancelAnimationFrame(raf.current.id)

  const runAuto = (n: number) => {
    auto.current = n
    const step = () => {
      if (auto.current <= 0) return
      const d = deck.current
      if (d === null) return
      const direction = DIRECTIONS[auto.current % 4]!
      const ok = direction === 'right' ? d.swipeRight() : direction === 'left' ? d.swipeLeft() : direction === 'top' ? d.swipeTop() : d.swipeBottom()
      if (ok) auto.current--
      setTimeout(step, slow ? 2200 : 400)
    }
    step()
  }

  const onMountDone = useMemo(
    () => (ms: number) => {
      setMount((m) => {
        if (m === null) return null
        ;(m.what === 'deck' ? mountDeck : mountPlain).push(ms)
        if (m.n <= 1 && m.what === 'plain') {
          show()
          return null
        }
        return m.what === 'deck' ? { n: m.n, what: 'plain' } : { n: m.n - 1, what: 'deck' }
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const deckMount = mountDeck.summary()
  const plainMount = mountPlain.summary()
  const raf34 = rafs.over(34)
  const cards = DECKS[length]
  // Stable, so a bench re-render does not re-render the cards (an app should do the same).
  const renderCard = useMemo(() => (p: (typeof cards)[number], i: number) => <ProfileCard profile={p} index={i} kind={kind} />, [kind])

  return (
    <View layout={{ flex: 1, paddingTop: 60, paddingBottom: 40, paddingHorizontal: 12 }} style={{ background: 0xf1f3f5ff }}>
      <View layout={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Button small label={`Card ${kind}`} onTap={() => setKind(kind === 'plain' ? 'photo' : kind === 'photo' ? 'heavy' : 'plain')} />
        <Button small label={`Stack ${stackSize}`} onTap={() => setStackSize(stackSize === 1 ? 3 : stackSize === 3 ? 5 : 1)} />
        <Button small label={`Deck ${length}`} onTap={() => setLength(length === 10 ? 5000 : 10)} />
        <Button small label={busyFrame ? 'JS 4ms on' : 'JS 4ms off'} onTap={() => setBusyFrame(!busyFrame)} />
        <Button small label={`Block ${block}`} onTap={() => setBlock(block === 'none' ? 'settle' : block === 'settle' ? 'flight' : 'none')} />
        <Button small label={`Block ${blockMs}ms`} onTap={() => setBlockMs(blockMs === 100 ? 1500 : 100)} />
        <Button small label={slow ? 'Fly 2s' : 'Fly 0.3s'} onTap={() => setSlow(!slow)} />
        <Button small label="Auto 100" onTap={() => runAuto(100)} />
        <Button small label={clock === null ? 'Clock off' : 'Clock on'} onTap={() => setClock(clock === null ? 0 : null)} />
        <Button small label="Anim 300" onTap={() => runAnimators(300)} />
        <Button small label="Mount 20" onTap={() => setMount({ n: 20, what: 'deck' })} />
        <Button
          small
          label="GC"
          onTap={() => {
            gc?.()
            refresh((n) => n + 1)
          }}
        />
        <Button
          small
          label="Reset"
          onTap={() => {
            for (const s of [frames, commits, rafs, mountDeck, mountPlain]) s.reset()
            refresh((n) => n + 1)
          }}
        />
      </View>
      <View layout={{ flex: 1, marginTop: 10, marginBottom: 30 }}>
        {mount !== null ? (
          <Timed key={`${mount.what}${mount.n}`} onDone={onMountDone}>
            {mount.what === 'deck' ? (
              <CardSwipe cards={DECKS[10]} layout={{ flex: 1 }} renderCard={(p, i) => <ProfileCard profile={p} index={i} />} />
            ) : (
              <PlainThree />
            )}
          </Timed>
        ) : (
          <CardSwipe
            key={`${kind}${stackSize}${length}`}
            ref={deck}
            cards={cards}
            infinite
            stackSize={stackSize}
            swipeAnimationDuration={slow ? 2 : 0.3}
            layout={{ flex: 1 }}
            renderCard={renderCard}
            onSwiping={busyFrame ? () => busy(4) : undefined}
            onDragStart={startRaf}
            onDragEnd={() => {
              stopRaf()
              show()
            }}
            onSwipeCommit={block === 'flight' ? () => setTimeout(() => busy(blockMs), 50) : undefined}
            onSwiped={() => {
              if (block === 'settle') busy(blockMs)
              setSwipes((n) => n + 1)
              show()
            }}
          />
        )}
      </View>
      <View ref={probeView} layout={{ position: 'absolute', width: 1, height: 1, left: 0, top: 0 }} />
      {/* Opaque, and after the deck in child order, so cards flying under it do not change the clock's pixels. */}
      <View style={{ background: 0xf1f3f5ff }}>
      <Text fontSize={11}>{`Swipes: ${swipes}  Clock: ${clock ?? '-'}  Animators: ${animators}`}</Text>
      <Text fontSize={11}>{heapLine()}</Text>
      <Text fontSize={11}>{line('B1 frame', frames)}</Text>
      <Text fontSize={11}>{line('B6 raf', rafs) + ` over34=${raf34}`}</Text>
      <Text fontSize={11}>{line('B13 commit', commits)}</Text>
      <Text fontSize={11}>{`B12 deck p50=${fixed(deckMount.p50)} plain p50=${fixed(plainMount.p50)} diff=${fixed(deckMount.p50 - plainMount.p50)} n=${deckMount.n}`}</Text>
      </View>
    </View>
  )
}
