import { useMemo, useRef, useState } from 'react'
import { TapGestureRecognizer, Text, View } from 'nitro-ui-renderer'
import { CardSwipe, type CardSwipeRef, type Direction } from 'nitro-ui-card-swipe'

interface Profile {
  id: string
  name: string
  color: number
}

const COLORS = [0xe8590cff, 0x1c7ed6ff, 0x2f9e44ff, 0xae3ec9ff, 0xf08c00ff, 0x0c8599ff, 0xc2255cff, 0x5c940dff]

const PROFILES: Profile[] = Array.from({ length: 50 }, (_, i) => ({
  id: `p${i}`,
  name: `Card ${i}`,
  color: COLORS[i % COLORS.length]!,
}))

function ProfileCard({ profile }: { profile: Profile }) {
  return (
    <View layout={{ flex: 1, padding: 24, justifyContent: 'flex-end' }} style={{ background: profile.color, cornerRadius: 20 }}>
      <Text fontSize={40} color={0xffffffff}>{profile.name}</Text>
      <Text fontSize={16} color={0xffffffcc} layout={{ marginTop: 6 }}>{profile.id}</Text>
    </View>
  )
}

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

function Button({ label, onTap }: { label: string; onTap: () => void }) {
  const recognizers = useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.onTap = () => onTap()
    return [tap]
  }, [onTap])
  return (
    <View
      gestureRecognizers={recognizers}
      layout={{ paddingVertical: 10, paddingHorizontal: 14, margin: 4 }}
      style={{ background: 0xdee2e6ff, cornerRadius: 10 }}
    >
      <Text fontSize={16}>{label}</Text>
    </View>
  )
}

export function App() {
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
        renderCard={(profile) => <ProfileCard profile={profile} />}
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
      </View>
      <Text fontSize={16} layout={{ marginTop: 12 }}>{`Index: ${index}`}</Text>
      <Text fontSize={16}>{`Last: ${last}`}</Text>
      <Text fontSize={13} color={0x868e96ff}>{`Settles: ${renders}  Tapped: ${tapped}`}</Text>
    </View>
  )
}
