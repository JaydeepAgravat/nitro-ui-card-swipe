import { Image, Text, View } from 'nitro-ui-renderer'
import photo0 from './assets/photo0.jpg'
import photo1 from './assets/photo1.jpg'
import photo2 from './assets/photo2.jpg'
import photo3 from './assets/photo3.jpg'

export type CardKind = 'plain' | 'photo' | 'heavy'

export interface Profile {
  id: string
  name: string
  color: number
}

const COLORS = [0xe8590cff, 0x1c7ed6ff, 0x2f9e44ff, 0xae3ec9ff, 0xf08c00ff, 0x0c8599ff, 0xc2255cff, 0x5c940dff]
const PHOTOS = [photo0, photo1, photo2, photo3]

export const profiles = (n: number): Profile[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Card ${i}`, color: COLORS[i % COLORS.length]! }))

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const

function HeavyRows({ index }: { index: number }) {
  const rows = []
  for (let r = 0; r < 10; r++) {
    rows.push(
      <View key={r} layout={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
        <View layout={{ width: 28, height: 28 }} style={{ background: 0xffffff55, cornerRadius: 14 }} />
        <View layout={{ flex: 1 }}>
          <Text fontSize={12} color={0xffffffff} numberOfLines={1}>{`Row ${r} of card ${index}`}</Text>
          <Text fontSize={10} color={0xffffffcc} numberOfLines={1}>Some secondary text for weight</Text>
        </View>
      </View>,
    )
  }
  return <View layout={{ padding: 12 }}>{rows}</View>
}

export function ProfileCard({ profile, index, kind = 'plain' }: { profile: Profile; index: number; kind?: CardKind }) {
  return (
    <View
      layout={{ flex: 1, justifyContent: 'flex-end', overflow: kind === 'photo' ? 'hidden' : 'visible' }}
      style={{
        background: profile.color,
        cornerRadius: 20,
        boxShadow: kind === 'heavy' ? [{ offsetX: 0, offsetY: 6, blurRadius: 16, color: 0x00000055 }] : undefined,
      }}
    >
      {kind === 'photo' ? <Image image={PHOTOS[index % PHOTOS.length]} resizeMode="cover" layout={FILL} /> : null}
      {kind === 'heavy' ? (
        <View layout={FILL}>
          <HeavyRows index={index} />
        </View>
      ) : null}
      <View layout={{ padding: 24 }}>
        <Text fontSize={40} color={0xffffffff}>{profile.name}</Text>
        <Text fontSize={16} color={0xffffffcc} layout={{ marginTop: 6 }}>{profile.id}</Text>
      </View>
    </View>
  )
}
