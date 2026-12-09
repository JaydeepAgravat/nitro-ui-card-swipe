// The screen the Maestro flows in e2e/ drive. Everything a flow checks is plain text.
import { useMemo, useState } from 'react'
import { ScrollView, ScrollViewContent, Text, View } from 'nitro-ui-renderer'
import { CardSwipe, type Direction } from 'nitro-ui-card-swipe'
import { Button } from './Button'
import { ProfileCard, profiles, type Profile } from './Cards'

const INFINITE = profiles(50)
const FINITE = profiles(3)

export function E2E() {
  const [finite, setFinite] = useState(false)
  const [noRight, setNoRight] = useState(false)
  const [scroll, setScroll] = useState(false)
  const [cards, setCards] = useState<Profile[]>(INFINITE)
  const [index, setIndex] = useState(0)
  const [last, setLast] = useState('none')
  const [aborted, setAborted] = useState(0)
  const [all, setAll] = useState(0)
  const renderCard = useMemo(() => (p: Profile, i: number) => <ProfileCard profile={p} index={i} />, [])

  const deck = (
    <CardSwipe
      key={`${finite}${scroll}`}
      cards={finite ? FINITE : cards}
      keyExtractor={(p) => p.id}
      infinite={!finite}
      disableRightSwipe={noRight}
      verticalSwipe={!scroll}
      renderCard={renderCard}
      layout={scroll ? { height: 420 } : { flex: 1 }}
      onSwiped={(_, p, direction: Direction) => setLast(`${direction} ${p.id}`)}
      onIndexChange={setIndex}
      onSwipedAborted={() => setAborted((n) => n + 1)}
      onSwipedAll={() => setAll((n) => n + 1)}
    />
  )

  return (
    <View layout={{ flex: 1, paddingTop: 60, paddingBottom: 40, paddingHorizontal: 16 }} style={{ background: 0xf1f3f5ff }}>
      <View layout={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Button small label={finite ? 'Finite on' : 'Finite off'} onTap={() => setFinite(!finite)} />
        <Button small label={noRight ? 'No right on' : 'No right off'} onTap={() => setNoRight(!noRight)} />
        <Button small label={scroll ? 'Scroll on' : 'Scroll off'} onTap={() => setScroll(!scroll)} />
        <Button small label="Prepend card" onTap={() => setCards((c) => [{ id: `new${c.length}`, name: 'New card', color: 0x343a40ff }, ...c])} />
      </View>
      <View layout={{ flex: 1, marginTop: 8, marginBottom: 30 }}>
        {scroll ? (
          <ScrollView layout={{ flex: 1 }}>
            <ScrollViewContent>
              <Text fontSize={14}>Top marker</Text>
              <View layout={{ paddingVertical: 12 }}>{deck}</View>
              <View layout={{ height: 600 }} style={{ background: 0xe9ecefff }} />
              <Text fontSize={14}>Bottom marker</Text>
            </ScrollViewContent>
          </ScrollView>
        ) : (
          deck
        )}
      </View>
      <View style={{ background: 0xf1f3f5ff }}>
        <Text fontSize={16}>{`Index: ${index}`}</Text>
        <Text fontSize={16}>{`Last: ${last}`}</Text>
        <Text fontSize={14}>{`Aborted: ${aborted}  All swiped: ${all}`}</Text>
      </View>
    </View>
  )
}
