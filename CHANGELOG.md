# Changelog

## 0.1.0 (unreleased)

First release.

- `<CardSwipe>`: drag in four directions, flick to commit, overlay labels, tap, a stack with a hidden preload card.
- Up to 2 cards in flight, so the next card can be grabbed at once.
- Ref: `swipeLeft`, `swipeRight`, `swipeTop`, `swipeBottom`, `swipeBack`, `jumpToCardIndex`, `getCardIndex`.
- Finite and infinite decks, `onSwipedAll` with appending, `cards` changes tracked by `keyExtractor`.
- One-axis mode for decks inside a ScrollView.
- Pure TypeScript, no native code. NitroUI 0.4.x, React 19.
