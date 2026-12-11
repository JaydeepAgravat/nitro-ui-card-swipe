'use client'

import { ArrowDown, ArrowUp, Heart, Link2, RotateCcw, Star, Undo2, X } from 'lucide-react'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { allowed, generate } from './codegen'
import { PRESETS, WebStamp, type Preset } from './presets'
import { Code, CopyButton, Phone, RoundButton } from './ui'
import { DEFAULTS, WebDeck, type DeckConfig, type DeckState, type Direction, type DragInfo, type WebDeckRef } from './web-deck'

const Deck = memo(WebDeck) as typeof WebDeck
const DIRS: Direction[] = ['left', 'right', 'top', 'bottom']

interface LogEntry {
  id: number
  t: number
  name: string
  args: string
}

function presetConfig(p: Preset): DeckConfig {
  return { ...DEFAULTS, ...p.config, resetSpring: { ...DEFAULTS.resetSpring, ...p.config.resetSpring } }
}

function presetLabels(p: Preset): Record<Direction, boolean> {
  return { left: !!p.labels.left, right: !!p.labels.right, top: !!p.labels.top, bottom: !!p.labels.bottom }
}

// Share links carry the preset and the props in the hash, so nothing is sent anywhere.
function encodeShare(presetId: string, config: DeckConfig, labels: Record<Direction, boolean>) {
  const c: Record<string, unknown> = { ...config }
  if (!Number.isFinite(config.swipeVelocityThreshold)) c.swipeVelocityThreshold = 'Infinity'
  return btoa(JSON.stringify({ p: presetId, c, l: labels })).replace(/=+$/, '')
}

function decodeShare(hash: string): { p: string; c: DeckConfig; l: Record<Direction, boolean> } | null {
  try {
    const data = JSON.parse(atob(hash)) as { p: string; c: Record<string, unknown>; l: Record<Direction, boolean> }
    if (data.c.swipeVelocityThreshold === 'Infinity') data.c.swipeVelocityThreshold = Infinity
    return { p: data.p, c: { ...DEFAULTS, ...(data.c as Partial<DeckConfig>) }, l: data.l }
  } catch {
    return null
  }
}

export function Playground() {
  const [presetId, setPresetId] = useState<Preset['id']>('profiles')
  const preset = PRESETS.find((p) => p.id === presetId)!
  const [config, setConfig] = useState<DeckConfig>(() => presetConfig(PRESETS[0]!))
  const [labelsOn, setLabelsOn] = useState(() => presetLabels(PRESETS[0]!))
  const [buttons, setButtons] = useState(true)
  const [slow, setSlow] = useState(false)
  const [guides, setGuides] = useState(false)
  const [deckKey, setDeckKey] = useState(0)
  const [log, setLog] = useState<LogEntry[]>([])
  const [state, setState] = useState<DeckState>({ index: 0, flying: 0, canUndo: false, done: false })
  const [tab, setTab] = useState<'deck' | 'components'>('deck')
  const deck = useRef<WebDeckRef>(null)
  const readout = useRef<ReadoutHandle>(null)
  const started = useRef(performance.now())
  const nextId = useRef(0)

  // Read a shared setup from the URL once.
  useEffect(() => {
    const hash = window.location.hash.slice(1)
    if (!hash) return
    const shared = decodeShare(hash)
    const p = PRESETS.find((x) => x.id === shared?.p)
    if (shared === null || p === undefined) return
    setPresetId(p.id)
    setConfig(shared.c)
    setLabelsOn(shared.l)
    setDeckKey((k) => k + 1)
  }, [])

  const choosePreset = (p: Preset) => {
    setPresetId(p.id)
    setConfig(presetConfig(p))
    setLabelsOn(presetLabels(p))
    setLog([])
    setDeckKey((k) => k + 1)
  }

  const update = useCallback(<K extends keyof DeckConfig>(key: K, value: DeckConfig[K]) => {
    setConfig((c) => ({ ...c, [key]: value }))
  }, [])

  const cards = useMemo(() => Array.from({ length: preset.count }, (_, i) => i), [preset])
  const renderCard = useCallback((i: number) => preset.render(i), [preset])
  const overlayLabels = useMemo(() => {
    const out: Partial<Record<Direction, () => ReactNode>> = {}
    for (const d of DIRS) {
      const spec = preset.labels[d]
      if (spec && labelsOn[d]) out[d] = () => <WebStamp spec={spec} direction={d} />
    }
    return out
  }, [preset, labelsOn])

  const onEvent = useCallback((name: string, args: string) => {
    if (name === 'onSwiping') {
      readout.current?.swiping(args)
      return
    }
    const t = performance.now() - started.current
    setLog((l) => [{ id: nextId.current++, t, name, args }, ...l].slice(0, 80))
  }, [])
  const onDrag = useCallback((info: DragInfo | null) => readout.current?.update(info), [])

  const restart = useCallback(() => {
    if (!deck.current?.jumpToCardIndex(0)) setDeckKey((k) => k + 1)
  }, [])

  // Keyboard: arrows swipe, Z or Backspace undoes, R restarts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return
      const map: Record<string, Direction> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'top', ArrowDown: 'bottom' }
      if (map[e.key]) {
        e.preventDefault()
        deck.current?.swipe(map[e.key]!)
      } else if (e.key === 'z' || e.key === 'Backspace') deck.current?.swipeBack()
      else if (e.key === 'r') restart()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [restart])

  const code = useMemo(() => generate(preset, config, { labels: labelsOn, buttons }), [preset, config, labelsOn, buttons])
  const peek = config.stackSeparation * Math.max(config.stackSize - 1, 0)
  const shareUrl = () => {
    const url = new URL(window.location.href)
    url.hash = encodeShare(presetId, config, labelsOn)
    window.history.replaceState(null, '', url)
    return url.toString()
  }

  return (
    <div className="mx-auto grid w-full max-w-[1480px] gap-6 px-4 pb-16 pt-6 lg:grid-cols-[290px_minmax(380px,1fr)] lg:px-6 xl:grid-cols-[290px_minmax(380px,1fr)_minmax(400px,540px)]">
      {/* Controls */}
      <aside className="order-2 lg:order-1 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1">
        <Controls
          preset={preset}
          config={config}
          update={update}
          labelsOn={labelsOn}
          setLabelsOn={setLabelsOn}
          reset={() => {
            setConfig(presetConfig(preset))
            setLabelsOn(presetLabels(preset))
          }}
        />
      </aside>

      {/* Stage */}
      <section className="order-1 flex flex-col items-center gap-4 lg:order-2">
        <div className="flex w-full flex-wrap items-center justify-center gap-2">
          <div className="flex rounded-full border bg-fd-card p-1">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => choosePreset(p)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${p.id === presetId ? 'bg-fd-primary text-fd-primary-foreground shadow-sm' : 'text-fd-muted-foreground hover:text-fd-foreground'}`}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <p className="-mt-1 text-center text-sm text-fd-muted-foreground">{preset.blurb}</p>

        <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
          <Chip on={slow} onClick={() => setSlow((s) => !s)}>Slow motion 4×</Chip>
          <Chip on={guides} onClick={() => setGuides((g) => !g)}>Show thresholds</Chip>
          <Chip on={false} onClick={restart}>
            <RotateCcw className="size-3.5" /> Restart
          </Chip>
          <Chip on={false} onClick={() => void navigator.clipboard.writeText(shareUrl())}>
            <Link2 className="size-3.5" /> Copy share link
          </Chip>
        </div>

        <Phone className="h-[660px] w-[352px] max-w-full" title={preset.name === 'Flashcards' ? 'Practice' : preset.name === 'Products' ? 'For you' : 'Discover'}>
          <div className="relative flex-1 px-4 pt-2" style={{ paddingBottom: peek + 14 }}>
            <Deck
              key={`${presetId}-${deckKey}`}
              ref={deck}
              cards={cards}
              renderCard={renderCard}
              config={config}
              overlayLabels={overlayLabels}
              onEvent={onEvent}
              onState={setState}
              onDrag={onDrag}
              timeScale={slow ? 4 : 1}
              showGuides={guides}
              className="size-full"
              renderEmpty={() => (
                <div className="flex size-full flex-col items-center justify-center gap-3 rounded-[22px] border-2 border-dashed border-[#e4d5c8] text-center dark:border-[#3a2a22]">
                  <div className="font-display text-2xl">All caught up</div>
                  <div className="max-w-[220px] text-sm text-fd-muted-foreground">
                    <code>onSwipedAll</code> fired. Append cards there to keep going.
                  </div>
                  <button type="button" onClick={restart} className="mt-1 rounded-full bg-fd-primary px-4 py-1.5 text-sm font-medium text-fd-primary-foreground">
                    Start over
                  </button>
                </div>
              )}
            />
          </div>
          <div className="flex shrink-0 items-center justify-center gap-3 pb-7 pt-1">
            <RoundButton size="sm" label="Undo (swipeBack)" onClick={() => deck.current?.swipeBack()} disabled={!state.canUndo}>
              <Undo2 className="size-[18px]" />
            </RoundButton>
            {allowed(config, 'left') ? (
              <RoundButton tone="red" label="swipeLeft()" onClick={() => deck.current?.swipe('left')}>
                <X className="size-6" strokeWidth={2.6} />
              </RoundButton>
            ) : null}
            {allowed(config, 'top') ? (
              <RoundButton size="sm" tone="blue" label="swipeTop()" onClick={() => deck.current?.swipe('top')}>
                {presetId === 'products' ? <ArrowUp className="size-5" /> : <Star className="size-5" fill="currentColor" />}
              </RoundButton>
            ) : null}
            {allowed(config, 'right') ? (
              <RoundButton tone="green" label="swipeRight()" onClick={() => deck.current?.swipe('right')}>
                <Heart className="size-6" fill="currentColor" />
              </RoundButton>
            ) : null}
            {allowed(config, 'bottom') ? (
              <RoundButton size="sm" tone="violet" label="swipeBottom()" onClick={() => deck.current?.swipe('bottom')}>
                <ArrowDown className="size-5" />
              </RoundButton>
            ) : null}
          </div>
        </Phone>

        <Readout ref={readout} state={state} total={cards.length} infinite={config.infinite} />
        <p className="text-center text-xs text-fd-muted-foreground">
          Drag or flick a card, or swipe with two fingers on a trackpad. Keys: <Kbd>←</Kbd> <Kbd>→</Kbd> <Kbd>↑</Kbd> <Kbd>↓</Kbd> swipe, <Kbd>Z</Kbd> undo, <Kbd>R</Kbd> restart.
        </p>
      </section>

      {/* Code and events */}
      <section className="order-3 flex min-w-0 flex-col gap-5 lg:col-span-2 xl:col-span-1">
        <div className="rounded-2xl border bg-fd-card">
          <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
            <div className="flex gap-1">
              {(['deck', 'components'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`rounded-md px-2.5 py-1 text-sm font-medium ${tab === t ? 'bg-fd-muted text-fd-foreground' : 'text-fd-muted-foreground hover:text-fd-foreground'}`}
                >
                  {t === 'deck' ? `${preset.code.component.replace('Card', '')}Deck.tsx` : 'Components'}
                </button>
              ))}
            </div>
            <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-xs text-fd-muted-foreground">
              <input type="checkbox" checked={buttons} onChange={(e) => setButtons(e.target.checked)} className="accent-[var(--color-fd-primary)]" />
              Buttons and undo
            </label>
          </div>
          <div className="p-3">
            <Code code={tab === 'deck' ? code.deck : code.card} className="[&_pre]:max-h-[520px]" />
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-fd-muted-foreground">
              <span>Only props that differ from the defaults are written.</span>
              <CopyButton text={code.install} label="Copy install" className="ml-auto" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border bg-fd-card">
          <div className="flex items-center justify-between border-b px-4 py-2.5">
            <div className="text-sm font-medium">Callbacks, in the order they fire</div>
            <button type="button" onClick={() => setLog([])} className="text-xs text-fd-muted-foreground hover:text-fd-foreground">
              Clear
            </button>
          </div>
          <ol className="h-[300px] overflow-y-auto px-2 py-2 font-mono text-[12px]">
            {log.length === 0 ? (
              <li className="px-2 py-8 text-center font-sans text-sm text-fd-muted-foreground">Swipe a card to see its callbacks.</li>
            ) : (
              log.map((e) => (
                <li key={e.id} className="flex items-baseline gap-3 rounded-md px-2 py-1 hover:bg-fd-muted/60">
                  <span className="w-14 shrink-0 text-right tabular-nums text-fd-muted-foreground">{(e.t / 1000).toFixed(2)}s</span>
                  <span className={eventColor(e.name)}>{e.name}</span>
                  <span className="truncate text-fd-muted-foreground">({e.args})</span>
                </li>
              ))
            )}
          </ol>
          <div className="border-t px-4 py-2.5 text-xs text-fd-muted-foreground">
            <code>onSwipeCommit</code> fires at release. The rest fire once the card has left the screen.
          </div>
        </div>

        <div className="rounded-2xl border border-dashed px-4 py-3 text-xs leading-relaxed text-fd-muted-foreground">
          This preview runs in your browser with the package&apos;s own decision and placement code (<code>src/logic</code>) and
          the same rules: the next card is draggable at release, 2 cards can fly at once, callbacks run in swipe order. In your app
          the same math moves native NitroUI views.
        </div>
      </section>
    </div>
  )
}

function eventColor(name: string) {
  if (name === 'onSwipeCommit') return 'text-amber-600 dark:text-amber-400'
  if (name.startsWith('onSwiped') && name !== 'onSwipedAborted' && name !== 'onSwipedAll') return 'text-emerald-600 dark:text-emerald-400'
  if (name === 'onSwipedAborted') return 'text-rose-600 dark:text-rose-400'
  if (name === 'onSwipedAll') return 'text-fuchsia-600 dark:text-fuchsia-400'
  if (name === 'onIndexChange') return 'text-sky-600 dark:text-sky-400'
  return 'text-fd-foreground'
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border bg-fd-card px-1.5 py-0.5 font-mono text-[11px]">{children}</kbd>
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition ${on ? 'border-fd-primary bg-fd-primary/10 text-fd-primary' : 'bg-fd-card text-fd-muted-foreground hover:text-fd-foreground'}`}
    >
      {children}
    </button>
  )
}

// The drag readout is written straight to the DOM, so dragging re-renders nothing, as in the package.
interface ReadoutHandle {
  update(info: DragInfo | null): void
  swiping(args: string): void
}

function Readout({ ref, state, total, infinite }: { ref: React.Ref<ReadoutHandle>; state: DeckState; total: number; infinite: boolean }) {
  const xy = useRef<HTMLSpanElement>(null)
  const v = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const verdict = useRef<HTMLSpanElement>(null)
  const count = useRef<HTMLSpanElement>(null)
  const frames = useRef(0)

  useEffect(() => {
    const handle: ReadoutHandle = {
      update(info) {
        if (info === null) {
          if (verdict.current) verdict.current.textContent = 'released'
          return
        }
        if (xy.current) xy.current.textContent = `${Math.round(info.x)}, ${Math.round(info.y)}`
        if (v.current) v.current.textContent = `${Math.round(Math.hypot(info.vx, info.vy))} pt/s`
        if (bar.current) bar.current.style.transform = `scaleX(${info.progress})`
        if (verdict.current) {
          verdict.current.textContent = info.decision === null ? 'springs back' : `swipes ${info.decision}`
          verdict.current.dataset.commit = info.decision === null ? 'no' : 'yes'
        }
      },
      swiping() {
        frames.current++
        if (count.current) count.current.textContent = String(frames.current)
      },
    }
    if (typeof ref === 'function') ref(handle)
    else if (ref) (ref as React.RefObject<ReadoutHandle | null>).current = handle
  }, [ref])

  const position = state.done && !infinite ? total : state.index + 1
  return (
    <div className="grid w-[352px] max-w-full grid-cols-3 gap-2 text-center text-xs">
      <Stat label="Card">
        {Math.min(position, total)} / {infinite ? '∞' : total}
      </Stat>
      <Stat label="Drag x, y">
        <span ref={xy}>0, 0</span>
      </Stat>
      <Stat label="Speed">
        <span ref={v}>0 pt/s</span>
      </Stat>
      <div className="col-span-3 rounded-xl border bg-fd-card px-3 py-2">
        <div className="flex items-center justify-between text-[11px] text-fd-muted-foreground">
          <span>Toward the threshold</span>
          <span>
            Release now:{' '}
            <span ref={verdict} className="font-semibold text-fd-foreground data-[commit=yes]:text-emerald-600 dark:data-[commit=yes]:text-emerald-400">
              —
            </span>
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fd-muted">
          <div ref={bar} className="h-full origin-left rounded-full bg-fd-primary" style={{ transform: 'scaleX(0)' }} />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-fd-muted-foreground">
          <span>
            In flight: <span className="font-medium text-fd-foreground">{state.flying}</span> / 2
          </span>
          <span>
            <code>onSwiping</code> calls: <span ref={count} className="font-medium tabular-nums text-fd-foreground">0</span>
          </span>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border bg-fd-card px-2 py-2">
      <div className="text-[11px] text-fd-muted-foreground">{label}</div>
      <div className="mt-0.5 font-mono text-[13px] tabular-nums">{children}</div>
    </div>
  )
}

/* Controls */

function Controls({
  preset,
  config,
  update,
  labelsOn,
  setLabelsOn,
  reset,
}: {
  preset: Preset
  config: DeckConfig
  update: <K extends keyof DeckConfig>(key: K, value: DeckConfig[K]) => void
  labelsOn: Record<Direction, boolean>
  setLabelsOn: (fn: (l: Record<Direction, boolean>) => Record<Direction, boolean>) => void
  reset: () => void
}) {
  const base = presetConfig(preset)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl">Props</h2>
        <button type="button" onClick={reset} className="text-xs text-fd-muted-foreground hover:text-fd-foreground">
          Reset
        </button>
      </div>

      <Group title="Deck">
        <Toggle name="infinite" checked={config.infinite} onChange={(v) => update('infinite', v)} hint="Start over after the last card." />
      </Group>

      <Group title="Stack">
        <Slider name="stackSize" value={config.stackSize} def={base.stackSize} min={1} max={5} step={1} onChange={(v) => update('stackSize', v)} hint="Visible cards. One more is mounted, hidden." />
        <Slider name="stackScale" value={config.stackScale} def={base.stackScale} min={0} max={0.15} step={0.01} onChange={(v) => update('stackScale', v)} format={(v) => v.toFixed(2)} />
        <Slider name="stackSeparation" value={config.stackSeparation} def={base.stackSeparation} min={0} max={30} step={1} unit="pt" onChange={(v) => update('stackSeparation', v)} />
      </Group>

      <Group title="Gesture">
        <div className="flex flex-col gap-2">
          <Toggle name="horizontalSwipe" checked={config.horizontalSwipe} onChange={(v) => update('horizontalSwipe', v)} compact />
          <Toggle name="verticalSwipe" checked={config.verticalSwipe} onChange={(v) => update('verticalSwipe', v)} compact />
          <Toggle name="disableLeftSwipe" checked={config.disableLeftSwipe} onChange={(v) => update('disableLeftSwipe', v)} compact />
          <Toggle name="disableRightSwipe" checked={config.disableRightSwipe} onChange={(v) => update('disableRightSwipe', v)} compact />
          <Toggle name="disableTopSwipe" checked={config.disableTopSwipe} onChange={(v) => update('disableTopSwipe', v)} compact />
          <Toggle name="disableBottomSwipe" checked={config.disableBottomSwipe} onChange={(v) => update('disableBottomSwipe', v)} compact />
        </div>
        <Threshold name="horizontalThreshold" value={config.horizontalThreshold} auto="width / 4" max={200} onChange={(v) => update('horizontalThreshold', v)} />
        <Threshold name="verticalThreshold" value={config.verticalThreshold} auto="height / 5" max={260} onChange={(v) => update('verticalThreshold', v)} />
        <Slider
          name="swipeVelocityThreshold"
          value={Number.isFinite(config.swipeVelocityThreshold) ? config.swipeVelocityThreshold : 3000}
          def={base.swipeVelocityThreshold}
          min={200}
          max={3000}
          step={50}
          onChange={(v) => update('swipeVelocityThreshold', v >= 3000 ? Infinity : v)}
          format={(v) => (v >= 3000 ? 'Infinity' : String(v))}
          unit={Number.isFinite(config.swipeVelocityThreshold) ? 'pt/s' : ''}
          hint="A faster flick commits below the distance. Far right turns flicks off."
        />
      </Group>

      <Group title="Motion">
        <Slider name="maxRotation" value={config.maxRotation} def={base.maxRotation} min={0} max={30} step={1} unit="°" onChange={(v) => update('maxRotation', v)} />
        <Slider name="swipeAnimationDuration" value={config.swipeAnimationDuration} def={base.swipeAnimationDuration} min={0.15} max={1} step={0.05} unit="s" format={(v) => v.toFixed(2)} onChange={(v) => update('swipeAnimationDuration', v)} hint="Upper bound. Flicks leave at the finger's speed." />
        <Slider name="resetSpring.duration" value={config.resetSpring.duration} def={base.resetSpring.duration} min={0.1} max={1.2} step={0.05} unit="s" format={(v) => v.toFixed(2)} onChange={(v) => update('resetSpring', { ...config.resetSpring, duration: v })} />
        <Slider name="resetSpring.dampingRatio" value={config.resetSpring.dampingRatio} def={base.resetSpring.dampingRatio} min={0.2} max={1} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => update('resetSpring', { ...config.resetSpring, dampingRatio: v })} hint="Lower bounces more. Let go of a short drag to feel it." />
      </Group>

      <Group title="overlayLabels">
        {DIRS.some((d) => preset.labels[d]) ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            {DIRS.filter((d) => preset.labels[d]).map((d) => (
              <Toggle key={d} name={`${d}: ${preset.labels[d]!.text}`} checked={labelsOn[d]} onChange={(v) => setLabelsOn((l) => ({ ...l, [d]: v }))} compact />
            ))}
          </div>
        ) : (
          <p className="text-xs text-fd-muted-foreground">This deck has no labels. Try Profiles or Products.</p>
        )}
      </Group>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border bg-fd-card p-4">
      <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-fd-muted-foreground">{title}</div>
      <div className="flex flex-col gap-3.5">{children}</div>
    </div>
  )
}

function Slider({
  name,
  value,
  def,
  min,
  max,
  step,
  unit = '',
  format = String,
  hint,
  onChange,
}: {
  name: string
  value: number
  def: number
  min: number
  max: number
  step: number
  unit?: string
  format?: (v: number) => string
  hint?: string
  onChange: (v: number) => void
}) {
  const changed = Math.abs(value - (Number.isFinite(def) ? def : 3000)) > 1e-9
  return (
    <label className="block">
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-1.5 font-mono text-[12px]">
          {name}
          {changed ? <span className="size-1.5 rounded-full bg-fd-primary" title="Differs from the default" /> : null}
        </span>
        <span className="font-mono text-[12px] tabular-nums text-fd-muted-foreground">
          {format(value)}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <input
        type="range"
        aria-label={name}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 w-full accent-[var(--color-fd-primary)]"
      />
      {hint ? <div className="mt-0.5 text-[11px] leading-snug text-fd-muted-foreground">{hint}</div> : null}
    </label>
  )
}

function Toggle({ name, checked, onChange, hint, compact }: { name: string; checked: boolean; onChange: (v: boolean) => void; hint?: string; compact?: boolean }) {
  return (
    <div>
      <button type="button" role="switch" aria-checked={checked} aria-label={name} onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-2 text-left">
        <span className={`font-mono ${compact ? 'truncate text-[11px]' : 'text-[12px]'}`}>{name}</span>
        <span className={`relative h-[18px] w-8 shrink-0 rounded-full transition ${checked ? 'bg-fd-primary' : 'bg-fd-muted ring-1 ring-inset ring-fd-border'}`}>
          <span className={`absolute top-[2px] size-[14px] rounded-full bg-white shadow transition-all ${checked ? 'left-[16px]' : 'left-[2px]'}`} />
        </span>
      </button>
      {hint ? <div className="mt-0.5 text-[11px] text-fd-muted-foreground">{hint}</div> : null}
    </div>
  )
}

function Threshold({ name, value, auto, max, onChange }: { name: string; value: number | null; auto: string; max: number; onChange: (v: number | null) => void }) {
  const isAuto = value === null
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="flex items-center gap-1.5 font-mono text-[12px]">
          {name}
          {!isAuto ? <span className="size-1.5 rounded-full bg-fd-primary" /> : null}
        </span>
        <button type="button" onClick={() => onChange(isAuto ? Math.round(max / 2) : null)} className="text-[11px] text-fd-primary">
          {isAuto ? `default: ${auto}` : 'use default'}
        </button>
      </div>
      {!isAuto ? (
        <div className="mt-1.5 flex items-center gap-2">
          <input type="range" aria-label={name} min={20} max={max} step={5} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--color-fd-primary)]" />
          <span className="w-12 text-right font-mono text-[12px] tabular-nums text-fd-muted-foreground">{value} pt</span>
        </div>
      ) : null}
    </div>
  )
}
