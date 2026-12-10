import { ImageResponse } from 'next/og'

// The home-screen icon, drawn from the same shapes as public/icon.svg.
export const dynamic = 'force-static'
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

const card = (left: number, top: number, color: string, rotate: number) => (
  <div
    style={{
      position: 'absolute',
      left,
      top,
      width: 73,
      height: 101,
      borderRadius: 17,
      background: color,
      transform: `rotate(${rotate}deg)`,
    }}
  />
)

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: 180, height: 180, display: 'flex', position: 'relative', background: 'linear-gradient(135deg, #ff8a3d, #d43f00)' }}>
        {card(25, 39, '#ffb98f', -14)}
        {card(45, 37, '#ffdcc6', 0)}
        {card(67, 34, '#ffffff', 14)}
      </div>
    ),
    size,
  )
}
