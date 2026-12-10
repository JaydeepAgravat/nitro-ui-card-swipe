import type { ReactNode } from 'react'
import type { DeckConfig, Direction } from './web-deck'

// The playground's sample decks. Each has a web card (drawn here) and the NitroUI code for the same card, which the
// playground shows and copies.

export interface LabelSpec {
  text: string
  /** CSS colour, also turned into a NitroUI RGBA number for the generated code. */
  color: string
}

export interface Preset {
  id: 'profiles' | 'flashcards' | 'products' | 'minimal'
  name: string
  blurb: string
  count: number
  config: Partial<DeckConfig>
  labels: Partial<Record<Direction, LabelSpec>>
  render: (index: number) => ReactNode
  code: {
    /** The item type and its variable names in generated code. */
    type: string
    item: string
    list: string
    component: string
    /** What each direction callback does in the sample. */
    actions: Partial<Record<Direction, string>>
    /** The NitroUI card component, shown in the Card tab. */
    card: string
  }
}

const PEOPLE = [
  { name: 'Aanya', age: 27, job: 'Product designer', km: 3, tags: ['Pottery', 'Jazz', 'Hiking'], hues: ['#ff8a5b', '#e83e8c', '#6f42c1'] },
  { name: 'Leo', age: 29, job: 'Climbing coach', km: 5, tags: ['Bouldering', 'Coffee'], hues: ['#20c997', '#0d6efd', '#1b1f3b'] },
  { name: 'Mira', age: 26, job: 'Marine biologist', km: 12, tags: ['Diving', 'Sci-fi', 'Tea'], hues: ['#4dabf7', '#3bc9db', '#0b7285'] },
  { name: 'Kabir', age: 31, job: 'Chef', km: 2, tags: ['Street food', 'Vinyl'], hues: ['#ffd43b', '#ff922b', '#c92a2a'] },
  { name: 'Sofia', age: 28, job: 'Architect', km: 8, tags: ['Sketching', 'Running'], hues: ['#b197fc', '#f783ac', '#5f3dc4'] },
  { name: 'Noah', age: 30, job: 'Game developer', km: 4, tags: ['Chess', 'Synths', 'Ramen'], hues: ['#69db7c', '#2b8a3e', '#0b3d20'] },
  { name: 'Isha', age: 25, job: 'Photographer', km: 6, tags: ['Film', 'Travel'], hues: ['#ffa8a8', '#fa5252', '#862e9c'] },
  { name: 'Elias', age: 32, job: 'Cellist', km: 10, tags: ['Opera', 'Cycling'], hues: ['#74c0fc', '#5c7cfa', '#364fc7'] },
]

const WORDS = [
  ['der Apfel', 'the apple', 'noun'],
  ['laufen', 'to run', 'verb'],
  ['die Brücke', 'the bridge', 'noun'],
  ['gemütlich', 'cosy, snug', 'adjective'],
  ['das Fernweh', 'longing for far places', 'noun'],
  ['vielleicht', 'maybe', 'adverb'],
  ['die Sehnsucht', 'longing', 'noun'],
  ['erklären', 'to explain', 'verb'],
  ['der Schmetterling', 'the butterfly', 'noun'],
  ['eigentlich', 'actually', 'adverb'],
] as const

const PRODUCTS = [
  { name: 'Trail Runner 2', brand: 'Northbound', price: 129, glyph: '👟', rating: 4.7, tint: ['#ffe8cc', '#ffc078'] },
  { name: 'Studio Headphones', brand: 'Halcyon', price: 249, glyph: '🎧', rating: 4.8, tint: ['#e5dbff', '#b197fc'] },
  { name: 'Field Watch', brand: 'Kestrel', price: 189, glyph: '⌚', rating: 4.5, tint: ['#d3f9d8', '#8ce99a'] },
  { name: 'Daypack 22L', brand: 'Northbound', price: 89, glyph: '🎒', rating: 4.6, tint: ['#d0ebff', '#74c0fc'] },
  { name: 'Pour-over Kettle', brand: 'Morrow', price: 59, glyph: '🫖', rating: 4.4, tint: ['#fff3bf', '#ffd43b'] },
  { name: 'Desk Lamp', brand: 'Lumen & Co', price: 99, glyph: '💡', rating: 4.3, tint: ['#ffe3e3', '#ffa8a8'] },
  { name: 'Film Camera', brand: 'Halide', price: 349, glyph: '📷', rating: 4.9, tint: ['#e9ecef', '#adb5bd'] },
]

const SOLIDS = ['#e8590c', '#1c7ed6', '#2f9e44', '#ae3ec9', '#f08c00', '#0c8599', '#c2255c', '#5c940d']

function ProfileCard({ index }: { index: number }) {
  const p = PEOPLE[index % PEOPLE.length]!
  const [a, b, c] = p.hues
  return (
    <div className="relative size-full overflow-hidden rounded-[22px] shadow-[0_10px_30px_-12px_rgba(0,0,0,0.45)]" style={{ background: c }}>
      <div className="absolute -left-1/4 -top-1/4 size-[120%] rounded-full blur-2xl" style={{ background: a, opacity: 0.9 }} />
      <div className="absolute -bottom-1/3 -right-1/4 size-[110%] rounded-full blur-3xl" style={{ background: b, opacity: 0.85 }} />
      <div className="absolute left-[18%] top-[16%] size-[46%] rounded-full bg-white/15 blur-xl" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-5 text-white">
        <div className="flex items-baseline gap-2">
          <span className="text-[28px] font-semibold leading-none tracking-tight">{p.name}</span>
          <span className="text-xl font-light opacity-90">{p.age}</span>
        </div>
        <div className="mt-1.5 text-[13px] opacity-85">
          {p.job} · {p.km} km away
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {p.tags.map((t) => (
            <span key={t} className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm">
              {t}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function FlashCard({ index }: { index: number }) {
  const [word, meaning, kind] = WORDS[index % WORDS.length]!
  return (
    <div className="flex size-full flex-col rounded-[22px] border border-black/5 bg-[#fffdf7] p-6 text-[#2b2118] shadow-[0_10px_30px_-14px_rgba(60,40,20,0.45)]">
      <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.14em] text-[#a08c78]">
        <span>German · {kind}</span>
        <span>
          {(index % WORDS.length) + 1} / {WORDS.length}
        </span>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="font-display text-[34px] leading-tight">{word}</div>
        <div className="my-4 h-px w-12 bg-[#e8dccb]" />
        <div className="text-[15px] text-[#8a7766]">{meaning}</div>
      </div>
      <div className="text-center text-[11px] text-[#b8a690]">Swipe right if you knew it</div>
    </div>
  )
}

function ProductCard({ index }: { index: number }) {
  const p = PRODUCTS[index % PRODUCTS.length]!
  return (
    <div className="flex size-full flex-col overflow-hidden rounded-[22px] bg-white text-[#1d1d1f] shadow-[0_10px_30px_-14px_rgba(0,0,0,0.4)]">
      <div className="relative flex flex-[3] items-center justify-center" style={{ background: `linear-gradient(145deg, ${p.tint[0]}, ${p.tint[1]})` }}>
        <span className="text-[88px] drop-shadow-[0_12px_14px_rgba(0,0,0,0.2)]">{p.glyph}</span>
        <span className="absolute left-4 top-4 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold">New</span>
      </div>
      <div className="flex flex-[2] flex-col justify-center gap-1 px-5">
        <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-neutral-500">{p.brand}</div>
        <div className="text-[20px] font-semibold leading-tight">{p.name}</div>
        <div className="mt-1 flex items-center justify-between">
          <span className="text-[18px] font-semibold">€{p.price}</span>
          <span className="text-[13px] text-neutral-500">★ {p.rating}</span>
        </div>
      </div>
    </div>
  )
}

function MinimalCard({ index }: { index: number }) {
  return (
    <div className="flex size-full flex-col justify-end rounded-[20px] p-6 text-white" style={{ background: SOLIDS[index % SOLIDS.length] }}>
      <div className="text-[40px] leading-none">Card {index}</div>
      <div className="mt-2 text-[15px] opacity-80">p{index}</div>
    </div>
  )
}

export const PRESETS: Preset[] = [
  {
    id: 'profiles',
    name: 'Profiles',
    blurb: 'A dating-style deck: like, nope, super like.',
    count: 24,
    config: { stackSize: 3 },
    labels: {
      left: { text: 'NOPE', color: '#ff4d6d' },
      right: { text: 'LIKE', color: '#2fd27a' },
      top: { text: 'SUPER', color: '#3ba3ff' },
    },
    render: (i) => <ProfileCard index={i} />,
    code: {
      type: 'Profile',
      item: 'p',
      list: 'profiles',
      component: 'ProfileCard',
      actions: { left: 'pass(p)', right: 'like(p)', top: 'superLike(p)', bottom: 'later(p)' },
      card: `import { Image, Text, View, type ImageProps } from 'nitro-ui-renderer'

export interface Profile {
  id: string
  name: string
  age: number
  job: string
  photo: ImageProps['image']
}

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const

export function ProfileCard({ profile }: { profile: Profile }) {
  return (
    <View
      layout={{ flex: 1, justifyContent: 'flex-end', overflow: 'hidden' }}
      style={{ cornerRadius: 22, background: 0x1b1f3bff }}
    >
      <Image image={profile.photo} resizeMode="cover" layout={FILL} />
      <View layout={{ padding: 20 }}>
        <Text fontSize={28} color={0xffffffff}>{\`\${profile.name}, \${profile.age}\`}</Text>
        <Text fontSize={14} color={0xffffffd9} layout={{ marginTop: 6 }}>{profile.job}</Text>
      </View>
    </View>
  )
}`,
    },
  },
  {
    id: 'flashcards',
    name: 'Flashcards',
    blurb: 'Left and right only, so the page can still scroll.',
    count: 10,
    config: { stackSize: 2, verticalSwipe: false, maxRotation: 6, stackSeparation: 8 },
    labels: {
      left: { text: 'AGAIN', color: '#f76707' },
      right: { text: 'GOT IT', color: '#2b8a3e' },
    },
    render: (i) => <FlashCard index={i} />,
    code: {
      type: 'Word',
      item: 'w',
      list: 'words',
      component: 'WordCard',
      actions: { left: 'again(w)', right: 'known(w)' },
      card: `import { Text, View } from 'nitro-ui-renderer'

export interface Word {
  id: string
  german: string
  english: string
}

export function WordCard({ word }: { word: Word }) {
  return (
    <View
      layout={{ flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center' }}
      style={{ background: 0xfffdf7ff, cornerRadius: 22 }}
    >
      <Text fontSize={34} color={0x2b2118ff}>{word.german}</Text>
      <Text fontSize={15} color={0x8a7766ff} layout={{ marginTop: 16 }}>{word.english}</Text>
    </View>
  )
}`,
    },
  },
  {
    id: 'products',
    name: 'Products',
    blurb: 'Want, pass or save for later.',
    count: 14,
    config: { stackSize: 3, disableBottomSwipe: true, stackScale: 0.06, maxRotation: 8 },
    labels: {
      left: { text: 'PASS', color: '#868e96' },
      right: { text: 'WANT', color: '#e8590c' },
      top: { text: 'SAVE', color: '#7048e8' },
    },
    render: (i) => <ProductCard index={i} />,
    code: {
      type: 'Product',
      item: 'item',
      list: 'products',
      component: 'ProductCard',
      actions: { left: 'pass(item)', right: 'addToCart(item)', top: 'save(item)' },
      card: `import { Image, Text, View, type ImageProps } from 'nitro-ui-renderer'

export interface Product {
  id: string
  brand: string
  name: string
  price: string
  image: ImageProps['image']
}

export function ProductCard({ product }: { product: Product }) {
  return (
    <View layout={{ flex: 1, overflow: 'hidden' }} style={{ background: 0xffffffff, cornerRadius: 22 }}>
      <Image image={product.image} resizeMode="cover" layout={{ flex: 3 }} />
      <View layout={{ flex: 2, paddingHorizontal: 20, justifyContent: 'center' }}>
        <Text fontSize={11} color={0x868e96ff}>{product.brand.toUpperCase()}</Text>
        <Text fontSize={20} color={0x1d1d1fff}>{product.name}</Text>
        <Text fontSize={18} color={0x1d1d1fff} layout={{ marginTop: 4 }}>{product.price}</Text>
      </View>
    </View>
  )
}`,
    },
  },
  {
    id: 'minimal',
    name: 'Minimal',
    blurb: 'Plain cards, every direction, no labels.',
    count: 50,
    config: {},
    labels: {},
    render: (i) => <MinimalCard index={i} />,
    code: {
      type: 'Item',
      item: 'item',
      list: 'items',
      component: 'ItemCard',
      actions: { left: 'onLeft(item)', right: 'onRight(item)', top: 'onTop(item)', bottom: 'onBottom(item)' },
      card: `import { Text, View } from 'nitro-ui-renderer'

export interface Item {
  id: string
  title: string
  color: number
}

export function ItemCard({ item }: { item: Item }) {
  return (
    <View layout={{ flex: 1, padding: 24, justifyContent: 'flex-end' }} style={{ background: item.color, cornerRadius: 20 }}>
      <Text fontSize={40} color={0xffffffff}>{item.title}</Text>
    </View>
  )
}`,
    },
  },
]

/** A web stamp for overlay labels, tilted like the rubber stamps in dating apps. */
export function WebStamp({ spec, direction }: { spec: LabelSpec; direction: Direction }) {
  const pos =
    direction === 'right'
      ? 'left-5 top-7 -rotate-12'
      : direction === 'left'
        ? 'right-5 top-7 rotate-12'
        : direction === 'top'
          ? 'inset-x-0 bottom-28 mx-auto w-fit'
          : 'inset-x-0 top-10 mx-auto w-fit'
  return (
    <div className={`absolute ${pos} rounded-xl border-[3.5px] bg-white/10 px-3 py-0.5 text-[30px] font-extrabold tracking-wide backdrop-blur-[1px]`} style={{ color: spec.color, borderColor: spec.color }}>
      {spec.text}
    </div>
  )
}
