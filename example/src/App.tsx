import { useMemo, useRef, useState } from 'react'
import { Text, View } from 'nitro-ui-renderer'
import { CardSwipe, type CardSwipeRef, type Direction } from 'nitro-ui-card-swipe'
import { Bench } from './Bench'
import { E2E } from './E2E'
import { Button } from './Button'
import { ProfileCard, profiles } from './Cards'

const PROFILES = profiles(50)

function Stamp({ text, color, side }: { text: string; color: number; side: 'left' | 'right' | 'center' }) {
  const position = side === 'left' ? { left: 24 } : side === 'right' ? { right: 24 } : { left: 0, right: 0, alignItems: 'center' as const }
  return (
    <View layout={{ position: 'absolute', top: 32, ...position }}>
      <View layout={{ paddingHorizontal: 12, paddingVertical: 4, borderWidth: 4 }} style={{ borderColor: color, cornerRadius: 10 }}>
        <Text fontSize={34} color={color}>{text}</Text>
      </View>
    </View>
  )
}

const LABELS = {
  left: () => <Stamp text="NOPE" color={0xffffffff} side="right" />,
  right: () => <Stamp text="LIKE" color={0xffffffff} side="left" />,
  top: () => <Stamp text="SUPER" color={0xffffffff} side="center" />,
}

export function App() {
  const [screen, setScreen] = useState<'demo' | 'bench' | 'e2e'>('demo')
  if (screen === 'bench') return <Bench />
  if (screen === 'e2e') return <E2E />
  return <Demo openBench={() => setScreen('bench')} openE2E={() => setScreen('e2e')} />
}

function Demo({ openBench, openE2E }: { openBench: () => void; openE2E: () => void }) {
  const deck = useRef<CardSwipeRef>(null)
  const [index, setIndex] = useState(0)
  const [last, setLast] = useState<Direction | 'none'>('none')
  const [renders, setRenders] = useState(0)
  const [tapped, setTapped] = useState(-1)
  const swipe = useMemo(
    () => ({
      left: () => deck.current?.swipeLeft(),
      right: () => deck.current?.swipeRight(),
      top: () => deck.current?.swipeTop(),
      bottom: () => deck.current?.swipeBottom(),
      back: () => deck.current?.swipeBack(),
    }),
    [],
  )
  return (
    <View layout={{ flex: 1, paddingTop: 70, paddingBottom: 60, paddingHorizontal: 16 }} style={{ background: 0xf1f3f5ff }}>
      <CardSwipe
        ref={deck}
        cards={PROFILES}
        infinite
        overlayLabels={LABELS}
        onTapCard={setTapped}
        renderCard={(profile, i) => <ProfileCard profile={profile} index={i} />}
        layout={{ flex: 1, marginBottom: 24 }}
        onSwiped={(_, __, direction) => setLast(direction)}
        onIndexChange={(i) => {
          setIndex(i)
          setRenders((r) => r + 1)
        }}
      />
      <View layout={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
        <Button label="Left" onTap={swipe.left} />
        <Button label="Right" onTap={swipe.right} />
        <Button label="Top" onTap={swipe.top} />
        <Button label="Bottom" onTap={swipe.bottom} />
        <Button label="Undo" onTap={swipe.back} />
        <Button label="Bench" onTap={openBench} />
        <Button label="E2E" onTap={openE2E} />
      </View>
      <Text fontSize={16} layout={{ marginTop: 12 }}>{`Index: ${index}`}</Text>
      <Text fontSize={16}>{`Last: ${last}`}</Text>
      <Text fontSize={13} color={0x868e96ff}>{`Settles: ${renders}  Tapped: ${tapped}`}</Text>
    </View>
  )
}
