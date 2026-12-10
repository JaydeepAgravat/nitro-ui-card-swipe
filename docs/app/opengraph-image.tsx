import { ImageResponse } from 'next/og'

// The social preview: the name, the line, and a fanned deck with a LIKE stamp.
export const dynamic = 'force-static'
export const alt = 'nitro-ui-card-swipe: a card deck you swipe, for NitroUI apps'
export const size = { width: 1280, height: 640 }
export const contentType = 'image/png'

function Card({ left, top, rotate, from, to, name }: { left: number; top: number; rotate: number; from: string; to: string; name?: string }) {
  return (
    <div
      style={{
        position: 'absolute',
        left,
        top,
        width: 300,
        height: 420,
        borderRadius: 34,
        background: `linear-gradient(160deg, ${from}, ${to})`,
        transform: `rotate(${rotate}deg)`,
        boxShadow: '0 30px 60px -20px rgba(60,30,10,0.45)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        padding: 28,
        color: 'white',
      }}
    >
      {name ? <div style={{ fontSize: 40, fontWeight: 700 }}>{name}</div> : null}
      {name ? <div style={{ fontSize: 20, opacity: 0.85, marginTop: 6 }}>Product designer · 3 km</div> : null}
    </div>
  )
}

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: 1280, height: 640, display: 'flex', position: 'relative', background: '#f3f0e8', fontFamily: 'sans-serif' }}>
        <div style={{ position: 'absolute', left: 80, top: 150, display: 'flex', flexDirection: 'column', width: 660 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <div style={{ width: 64, height: 64, borderRadius: 16, background: 'linear-gradient(135deg, #ff8a3d, #d43f00)', display: 'flex', position: 'relative' }}>
              <div style={{ position: 'absolute', left: 9, top: 14, width: 26, height: 36, borderRadius: 6, background: '#ffb98f', transform: 'rotate(-14deg)' }} />
              <div style={{ position: 'absolute', left: 16, top: 13, width: 26, height: 36, borderRadius: 6, background: '#ffdcc6' }} />
              <div style={{ position: 'absolute', left: 24, top: 12, width: 26, height: 36, borderRadius: 6, background: '#ffffff', transform: 'rotate(14deg)' }} />
            </div>
            <div style={{ fontSize: 30, color: '#7a685e' }}>for NitroUI</div>
          </div>
          <div style={{ fontSize: 66, color: '#3b2720', fontWeight: 700, letterSpacing: -2, marginTop: 28, lineHeight: 1.02 }}>nitro-ui-card-swipe</div>
          <div style={{ fontSize: 32, color: '#7a685e', marginTop: 24, lineHeight: 1.35 }}>
            A card deck you swipe. Pure TypeScript, no native code, no React renders while you drag.
          </div>
        </div>
        <Card left={760} top={130} rotate={-10} from="#b197fc" to="#5f3dc4" />
        <Card left={820} top={110} rotate={-2} from="#4dabf7" to="#0b7285" />
        <Card left={890} top={95} rotate={12} from="#ff8a5b" to="#c2255c" name="Aanya, 27" />
        <div
          style={{
            position: 'absolute',
            left: 930,
            top: 150,
            transform: 'rotate(-6deg)',
            border: '6px solid #2fd27a',
            color: '#2fd27a',
            borderRadius: 16,
            padding: '2px 18px',
            fontSize: 52,
            fontWeight: 800,
            background: 'rgba(255,255,255,0.15)',
          }}
        >
          LIKE
        </div>
      </div>
    ),
    size,
  )
}
