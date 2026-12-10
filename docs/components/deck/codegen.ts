import { DEFAULTS, type DeckConfig, type Direction } from './web-deck'
import type { Preset } from './presets'

const DIRS: Direction[] = ['left', 'right', 'top', 'bottom']
const CAP: Record<Direction, string> = { left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' }

/** CSS `#rrggbb` to a NitroUI RGBA number literal. */
export function nitroColor(css: string): string {
  return `0x${css.replace('#', '').toLowerCase()}ff`
}

const num = (n: number) => String(Math.round(n * 1000) / 1000)

export function allowed(config: DeckConfig, d: Direction): boolean {
  if (d === 'left' || d === 'right') return config.horizontalSwipe && !config[`disable${CAP[d]}Swipe` as keyof DeckConfig]
  return config.verticalSwipe && !config[`disable${CAP[d]}Swipe` as keyof DeckConfig]
}

/** The props that differ from the package's defaults, as JSX attribute lines. */
export function propLines(config: DeckConfig): string[] {
  const lines: string[] = []
  const c = config
  if (c.infinite) lines.push('infinite')
  if (c.stackSize !== DEFAULTS.stackSize) lines.push(`stackSize={${c.stackSize}}`)
  if (c.stackScale !== DEFAULTS.stackScale) lines.push(`stackScale={${num(c.stackScale)}}`)
  if (c.stackSeparation !== DEFAULTS.stackSeparation) lines.push(`stackSeparation={${num(c.stackSeparation)}}`)
  if (c.horizontalThreshold !== null) lines.push(`horizontalThreshold={${num(c.horizontalThreshold)}}`)
  if (c.verticalThreshold !== null) lines.push(`verticalThreshold={${num(c.verticalThreshold)}}`)
  if (c.swipeVelocityThreshold !== DEFAULTS.swipeVelocityThreshold) {
    lines.push(`swipeVelocityThreshold={${Number.isFinite(c.swipeVelocityThreshold) ? num(c.swipeVelocityThreshold) : 'Infinity'}}`)
  }
  if (!c.horizontalSwipe) lines.push('horizontalSwipe={false}')
  if (!c.verticalSwipe) lines.push('verticalSwipe={false}')
  for (const d of DIRS) {
    const key = `disable${CAP[d]}Swipe` as keyof DeckConfig
    if (c[key]) lines.push(key)
  }
  if (c.maxRotation !== DEFAULTS.maxRotation) lines.push(`maxRotation={${num(c.maxRotation)}}`)
  if (c.swipeAnimationDuration !== DEFAULTS.swipeAnimationDuration) lines.push(`swipeAnimationDuration={${num(c.swipeAnimationDuration)}}`)
  if (
    c.resetSpring.duration !== DEFAULTS.resetSpring.duration ||
    c.resetSpring.dampingRatio !== DEFAULTS.resetSpring.dampingRatio
  ) {
    lines.push(`resetSpring={{ duration: ${num(c.resetSpring.duration)}, dampingRatio: ${num(c.resetSpring.dampingRatio)} }}`)
  }
  return lines
}

export interface CodeOptions {
  labels: Partial<Record<Direction, boolean>>
  buttons: boolean
}

export interface GeneratedCode {
  deck: string
  card: string
  install: string
}

export function generate(preset: Preset, config: DeckConfig, options: CodeOptions): GeneratedCode {
  const { type, item, list, component, actions } = preset.code
  const labelDirs = DIRS.filter((d) => options.labels[d] && preset.labels[d] && allowed(config, d))
  const callbackDirs = DIRS.filter((d) => allowed(config, d) && actions[d])
  const prop = component === 'ProfileCard' ? 'profile' : component === 'WordCard' ? 'word' : component === 'ProductCard' ? 'product' : 'item'

  const out: string[] = []
  const reactImports = ['useCallback']
  if (options.buttons) reactImports.push('useRef')
  out.push(`import { ${reactImports.join(', ')} } from 'react'`)
  out.push(`import { View } from 'nitro-ui-renderer'`)
  out.push(`import { CardSwipe${options.buttons ? ', type CardSwipeRef' : ''} } from 'nitro-ui-card-swipe'`)
  out.push(`import { ${component}, type ${type} } from './${component}'`)
  if (labelDirs.length > 0) out.push(`import { Stamp } from './Stamp'`)
  if (options.buttons) out.push(`import { Button } from './Button'`)
  out.push('')

  if (labelDirs.length > 0) {
    out.push('// Defined once, outside the component, so the labels keep their identity.')
    out.push('const LABELS = {')
    for (const d of labelDirs) {
      const spec = preset.labels[d]!
      const side = d === 'right' ? 'left' : d === 'left' ? 'right' : 'center'
      out.push(`  ${d}: () => <Stamp text="${spec.text}" color={${nitroColor(spec.color)}} side="${side}" />,`)
    }
    out.push('}')
    out.push('')
  }

  const handlers = [...new Set(callbackDirs.map((d) => actions[d]!.split('(')[0]!))]
  if (!config.infinite) handlers.push('loadMore')
  if (handlers.length > 0) out.push(`// ${handlers.join(', ')}: your app's own handlers.`)
  const fn = `${component.replace('Card', '')}Deck`
  out.push(`export function ${fn}({ ${list} }: { ${list}: ${type}[] }) {`)
  if (options.buttons) out.push('  const deck = useRef<CardSwipeRef>(null)')
  out.push(`  const renderCard = useCallback((${item}: ${type}) => <${component} ${prop}={${item}} />, [])`)
  out.push('')
  out.push('  return (')
  out.push('    <View layout={{ flex: 1, padding: 16, paddingBottom: 40 }}>')
  out.push('      <CardSwipe')
  if (options.buttons) out.push('        ref={deck}')
  out.push(`        cards={${list}}`)
  out.push(`        keyExtractor={(${item}) => ${item}.id}`)
  out.push('        renderCard={renderCard}')
  if (labelDirs.length > 0) out.push('        overlayLabels={LABELS}')
  for (const line of propLines(config)) out.push(`        ${line}`)
  for (const d of callbackDirs) out.push(`        onSwiped${CAP[d]}={(index, ${item}) => ${actions[d]}}`)
  if (!config.infinite) out.push('        onSwipedAll={loadMore}')
  out.push('        layout={{ flex: 1 }}')
  out.push('      />')
  if (options.buttons) {
    const buttonDirs = DIRS.filter((d) => allowed(config, d))
    out.push(`      <View layout={{ flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 24 }}>`)
    out.push(`        <Button label="Undo" onTap={() => deck.current?.swipeBack()} />`)
    for (const d of buttonDirs) out.push(`        <Button label="${CAP[d]}" onTap={() => deck.current?.swipe${CAP[d]}()} />`)
    out.push('      </View>')
  }
  out.push('    </View>')
  out.push('  )')
  out.push('}')

  const card = [`// ${component}.tsx`, preset.code.card]
  if (labelDirs.length > 0) {
    card.push(
      '',
      '// Stamp.tsx',
      `import { Text, View } from 'nitro-ui-renderer'`,
      '',
      `export function Stamp({ text, color, side }: { text: string; color: number; side: 'left' | 'right' | 'center' }) {`,
      `  const position = side === 'left' ? { left: 24 } : side === 'right' ? { right: 24 } : { left: 0, right: 0, alignItems: 'center' as const }`,
      '  return (',
      `    <View layout={{ position: 'absolute', top: 32, ...position }}>`,
      `      <View layout={{ paddingHorizontal: 12, paddingVertical: 4, borderWidth: 4 }} style={{ borderColor: color, cornerRadius: 10 }}>`,
      '        <Text fontSize={32} color={color}>{text}</Text>',
      '      </View>',
      '    </View>',
      '  )',
      '}',
    )
  }

  if (options.buttons) {
    card.push(
      '',
      '// Button.tsx: NitroUI has no onPress on Text, so a View with a tap recognizer.',
      `import { useMemo } from 'react'`,
      `import { TapGestureRecognizer, Text, View } from 'nitro-ui-renderer'`,
      '',
      'export function Button({ label, onTap }: { label: string; onTap: () => void }) {',
      '  const latest = useMemo(() => ({ onTap }), [])',
      '  latest.onTap = onTap',
      '  const recognizers = useMemo(() => {',
      '    const tap = new TapGestureRecognizer()',
      '    tap.onTap = () => latest.onTap()',
      '    return [tap]',
      '  }, [latest])',
      '  return (',
      '    <View',
      '      gestureRecognizers={recognizers}',
      '      layout={{ paddingVertical: 10, paddingHorizontal: 14 }}',
      '      style={{ background: 0xdee2e6ff, cornerRadius: 10 }}',
      '    >',
      '      <Text fontSize={16}>{label}</Text>',
      '    </View>',
      '  )',
      '}',
    )
  }

  return { deck: out.join('\n'), card: card.join('\n'), install: 'bun add nitro-ui-card-swipe' }
}
