import { useMemo } from 'react'
import { TapGestureRecognizer, Text, View } from 'nitro-ui-renderer'

export function Button({ label, onTap, small = false }: { label: string; onTap: () => void; small?: boolean }) {
  const latest = useMemo(() => ({ onTap }), [])
  latest.onTap = onTap
  const recognizers = useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.onTap = () => latest.onTap()
    return [tap]
  }, [latest])
  return (
    <View
      gestureRecognizers={recognizers}
      layout={small ? { paddingVertical: 6, paddingHorizontal: 8, margin: 3 } : { paddingVertical: 10, paddingHorizontal: 14, margin: 4 }}
      style={{ background: 0xdee2e6ff, cornerRadius: 10 }}
    >
      <Text fontSize={small ? 12 : 16}>{label}</Text>
    </View>
  )
}
