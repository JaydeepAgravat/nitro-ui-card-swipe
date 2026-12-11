# Architecture

How `nitro-ui-card-swipe` keeps a drag cheap. The plan and the spike that chose this design are in the owner's notes;
this file describes the code as it is.

## Files

| File | What it does |
| --- | --- |
| `package/src/CardSwipe.tsx` | The React component: slots, refs, props into the engine's config, the window commit. |
| `package/src/Engine.ts` | The state machine: gestures, fly-outs, settle checks, undo. Not React state. |
| `package/src/logic/*.ts` | Pure functions: `place`, `decide`, `exitPoint`, `flyDuration`, `labelOpacity`, `visibleWindow`. Most unit tests live here. |
| `package/src/probe.ts` | Two timing hooks for the bench. Null unless a bench sets them. Not part of the API. |

## Render tree

```
<View container>                     owns 1 pan and 1 tap recognizer, never transformed
  <Slot key=3>  preload card         opacity 0, so its images load before it is seen
  <Slot key=2>  back card            translation + scale, rotation 0
  <Slot key=1>  next card            translation + scale, rotation 0
  <Slot key=0>  top card             translation + rotation, scale 1
    {renderCard(card)}
    <View label left  opacity 0>     one per direction the app passed in overlayLabels
    <View label right opacity 0>
```

- **Gestures are on the container and read against it.** iOS converts a pan's translation into the coordinate space
  of the view passed in, so reading against a rotated card would skew the vector. The container never moves, so the
  recognizers never need to be re-attached when the top card changes.
- **Child order is draw order.** NitroUI 0.4.0 has no `zIndex`, so slots render back to front.
- **Slots are recycled.** There are `stackSize + 1` slots, keyed by `position % slots`. `position` is a counter that
  never wraps; only `cardAt` wraps it to find the card, so an infinite deck never has two slots with the same key.
  When a card leaves, its slot moves to the front of the child list (the back of the stack) and renders the next
  card into its existing native views. The other slots keep their props, so `memo` skips them. Unmounting a card per
  swipe instead piled up native views until Hermes collected them (1,431 to 12,666 views in the spike).

## State

`Engine` holds:

- `top`: the position the next gesture or command acts on. It advances at release.
- `settled`: the public position. It advances when the card is seen outside the deck, in commit order.
- `flights`: committed cards still on screen, at most 2.
- `history`: the last 20 swiped cards and where they left, for undo.
- `pendingBack`: an undo waiting for the window commit that brings its card back.

Flow:

1. **Pan began.** If the top card is in its reset spring, stop the spring and carry on from where the card is.
2. **Pan changed.** Place the top card, place the cards behind if the drag's progress changed, fade the labels in
   20 steps, call `onSwiping` only if the app passed it.
3. **Pan ended.** Read the velocity once and call `decide`. On commit: start the fly-out, spring the cards behind up
   one place, show the preload card, advance `top`, call `onSwipeCommit`, arm the settle check. The next card is
   draggable at once. On abort: spring back and call `onSwipedAborted`.
4. **Settle check.** One frame after the fly-out's duration, compare the card's on-screen frame with the deck's. If it
   is outside, hide it and settle. If not (Android scales durations by the system animator setting), look again every
   50 ms, up to 3 times the duration, then stop the animation and settle anyway. Settles run callbacks in commit order.
5. **Idle.** No drag and no flight: one `setState` moves the window to `top`. This is the only render a swipe causes.

Programmatic swipes take step 3 with a release at rest, so three button presses swipe exactly three cards, and a
fourth while two are flying returns `false` instead of getting lost.

`swipeBack` pops the history, moves `top` back and asks for a window commit. When the commit places that card, it
starts where the card left and springs to the middle. `jumpToCardIndex` resets the engine and asks for a commit. Both
are refused while a card moves.

## Invariants

1. No React render, `setState` or allocation of ours between touch down and settle. (Unit test B4, harness B3.)
2. At most 10 native calls per drag frame: 7 with a stack of 3, 3 once the drag passes the threshold. (Unit test B2.)
3. Rotation and scale are never both set on one view. The top card rotates, the cards behind scale.
4. The public index and the swipe callbacks change only at settle.
5. Public indices refer to the `cards` array, never to slots or positions.
6. One engine owns the index. Gestures and ref commands go through the same commit path.
7. The window moves only when the deck is idle.
8. Gestures and commands do nothing while the deck has no size.
9. Recognizers are created once per mount and disposed on unmount.
10. Exports: `.`, `./probe` (bench hooks, unstable) and `./package.json`.

## Size without a layout event

NitroUI 0.4.0 has no `onLayout`. Cards fill the deck by absolute layout, so rendering needs no numbers. Thresholds and
exit points read the container's frame once per gesture or command. The stack offsets need the height at mount, so
the first layout effect retries on the next animation frame until the size is known (up to about a second).

## Animators

NitroUI's `Animator` has no completion callback, hence the settle check. The engine only calls
`stopAnimation(true)`: on iOS `stopAnimation(false)` leaves a property animator stopped but not finished, and NitroUI
does not expose `finishAnimation`. On Android, an Animator's native part is freed when ART collects its Kotlin
object, so native memory can sit high until an ART garbage collection runs. It is not kept
(`bench/mem-2026-12-11.txt`).

## Tests

- `package/src/**/*.test.ts` (bun): the pure functions, and the engine with fake views and recognizers.
- `example/__tests__/*.harness.tsx` (nitro-ui-harness, on a simulator or emulator): the component with real views,
  programmatic swipes only.
- `example/e2e/*.yaml` (Maestro): real touches on the demo and E2E screens.
- `example/src/Bench.tsx`, `scripts/bench-android.ts`, `scripts/freeze-test.ts`: the budgets in `bench/results.md`.
