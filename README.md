# nitro-ui-card-swipe

A card deck you swipe left, right, up or down, for [NitroUI](https://nitro-ui.com) apps. Think of a Tinder-style stack of profiles, flashcards or products.

**Docs: https://jaydeepagravat.github.io/nitro-ui-card-swipe/**

- Pure TypeScript. No native code, so it adds 0 bytes to your binary and needs no rebuild.
- No React renders while a card is dragged. A drag frame is 7 native calls with a stack of 3.
- The next card can be grabbed while the last one is still flying out.
- Mounts 4 cards whether the deck has 5 cards or 5,000.

> **Status: 0.x.** Tested on NitroUI 0.4.0 with the iPhone 17 simulator (iOS 26) and the Android 15 (API 35) emulator. Not yet on physical devices.

## Install

```sh
bun add nitro-ui-card-swipe
```

Needs `nitro-ui-renderer` 0.4.x and React 19. Nothing to link, no rebuild.

## Usage

```tsx
import { useCallback, useRef } from 'react'
import { CardSwipe, type CardSwipeRef } from 'nitro-ui-card-swipe'

function Deck({ profiles }: { profiles: Profile[] }) {
  const deck = useRef<CardSwipeRef>(null)
  const renderCard = useCallback((p: Profile) => <ProfileCard profile={p} />, [])
  return (
    <CardSwipe
      ref={deck}
      cards={profiles}
      keyExtractor={(p) => p.id}
      renderCard={renderCard}
      onSwipedLeft={(index, p) => pass(p)}
      onSwipedRight={(index, p) => like(p)}
      onSwipedAll={loadMore}
      overlayLabels={{
        left: () => <Stamp text="NOPE" />,
        right: () => <Stamp text="LIKE" />,
      }}
      layout={{ flex: 1 }}
    />
  )
}

// From your buttons:
deck.current?.swipeRight()
deck.current?.swipeBack()
```

Cards fill the deck, so give the deck a size with `layout`. Pass a stable `renderCard` (`useCallback`), so a parent re-render does not re-render the cards.

## Props

| Prop | Default | |
| --- | --- | --- |
| `cards` | required | The data. |
| `renderCard(card, index)` | required | Never called because of a drag frame. Runs again when the parent re-renders, so cards can show app state. |
| `keyExtractor(card, index)` | the index | Identifies cards when `cards` changes, so the deck stays on the same card. |
| `cardIndex` | `0` | Start index. A later change jumps there. |
| `infinite` | `false` | Start over after the last card. |
| `stackSize` | `3` | Visible cards including the top. One more is mounted, hidden, so its images can load. |
| `stackScale` | `0.05` | Scale lost per place in the stack. |
| `stackSeparation` | `10` | Points each card shows below the one in front. |
| `horizontalThreshold` | width / 4 | Points of drag that commit a left or right swipe. |
| `verticalThreshold` | height / 5 | Points of drag that commit a top or bottom swipe. |
| `swipeVelocityThreshold` | `800` | Points per second. A faster flick commits below the distance threshold. `Infinity` turns it off. |
| `horizontalSwipe`, `verticalSwipe` | `true` | `false`: drags on that axis do not start, so a parent ScrollView gets them. |
| `disableLeftSwipe`, `disableRightSwipe`, `disableTopSwipe`, `disableBottomSwipe` | `false` | A disabled direction springs back. Buttons still swipe that way. |
| `maxRotation` | `10` | Degrees, reached at half the deck's width. `0` turns rotation off. |
| `overlayLabels` | none | `{ left?, right?, top?, bottom? }`, each `() => ReactNode`. Fades in over the top card as it is dragged that way. |
| `swipeAnimationDuration` | `0.3` | Seconds. Upper bound of a fly-out; flicks are shorter. |
| `resetSpring` | `{ duration: 0.4, dampingRatio: 0.7 }` | The spring that brings a card back. |
| `style`, `layout` | | The deck container's NitroUI style and layout. |

## Callbacks

| Callback | When |
| --- | --- |
| `onSwiped(index, card, direction)` | After the card has left the screen. |
| `onSwipedLeft`, `onSwipedRight`, `onSwipedTop`, `onSwipedBottom` `(index, card)` | Right after `onSwiped`. |
| `onIndexChange(index)` | After the direction callback, with the new top index. Also after `swipeBack`, jumps, and a `cards` change that moves the top card. |
| `onSwipedAll()` | When a finite deck runs out. Append cards here to keep going. |
| `onSwipedAborted()` | Released below the thresholds. |
| `onSwipeCommit(direction, index, card)` | At release, before the fly-out. For haptics. Keep it cheap. |
| `onDragStart()`, `onDragEnd()` | Finger down and up. |
| `onSwiping(x, y)` | Every drag frame. Hot path: no `setState` here. |
| `onTapCard(index)` | A tap on the top card. |

Swipe callbacks fire after the fly-out, in swipe order, even when a later flick lands first. On Android your code runs on the same thread as the animations, so heavy work at release would stall the card. After the fly-out it costs nothing visible.

## Ref

| Method | |
| --- | --- |
| `swipeLeft()`, `swipeRight()`, `swipeTop()`, `swipeBottom()` | Swipe the top card. Up to 2 cards fly at once. `false` when the deck is empty, a finger is down, or 2 cards are already flying. |
| `swipeBack()` | Bring the last swiped card back from where it left. History of 20. `false` with nothing to undo or while a card moves. |
| `jumpToCardIndex(index)` | Show `index` on top, without animation. Clears the undo history. |
| `getCardIndex()` | The index of the card on top once every flying card has left. |

## Performance

Measured on 2026-12-09 on the iPhone 17 simulator (iOS 26) and the Android API 35 emulator, release builds. Full table, method and raw files: [`bench/results.md`](https://github.com/JaydeepAgravat/nitro-ui-card-swipe/blob/main/bench/results.md).

| | iOS simulator | Android emulator |
| --- | --- | --- |
| JavaScript per drag frame, p95 | 0.27 ms | 0.19 ms |
| Window commit after a swipe, p95 | 0.36 ms | 1.43 ms |
| Mounting a 3-card deck, more than 3 plain views | +0.22 ms | +0.14 ms |
| Views mounted for 5 or 5,000 cards | 4 | 4 |

These are simulator and emulator numbers. Frame rates are not claimed until they are measured on a phone.

## Known limits

- **Android, blocking JavaScript mid-flight.** NitroUI runs JavaScript on the main thread, and Android animations run there too. If your code blocks while a card is flying out, the card stops until it is done. Do heavy work in `onSwiped`, which runs after the fly-out. iOS animations keep running.
- **Same-frame commands after a jump or undo.** `jumpToCardIndex` and `swipeBack` move the deck on the next frame. A swipe command in that same frame returns `false`.
- **Android memory.** On the Android emulator, total app memory (PSS) grew by about 1 MB per 100 swipes after warm-up, and the cause is not traced yet. The deck's views, JavaScript heap and native heap stay level, and NitroUI animators free their memory. iOS stays flat after warm-up. Not yet measured on a real phone.
- **No `zIndex` in NitroUI 0.4.0.** Cards draw in child order, and back cards peek out below the deck's bottom edge by `stackSeparation` per card. Leave room under the deck.

## How it works

The deck keeps `stackSize + 1` card slots and recycles them: when a card leaves, its slot moves to the back and renders the next card. A drag moves native views directly through refs, with no React state. A card counts as gone when it is seen outside the deck, not when a timer says so, because Android scales animation durations by a system setting. More in [ARCHITECTURE.md](https://github.com/JaydeepAgravat/nitro-ui-card-swipe/blob/main/ARCHITECTURE.md).

## Development

```sh
bun install
bun run typecheck
bun run test        # unit tests
bun run size        # size budget
```

The example app in `example/` has a demo, a bench screen and an E2E screen. Harness tests: `bun run nitro-ui test --platform ios` in `example/`. Maestro flows: `example/e2e/*.yaml`.

## License

MIT, Jaydeep Agravat
