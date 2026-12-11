# Bench log

## 2026-12-09, day 6

First full run of the section 6 table, numbers in `results.md`, raw files in this folder.

- Added the bench screen (`example/src/Bench.tsx`): card type, stack size, deck length, busy-JS toggles, a JS clock,
  Auto 100, Mount 20, an Animator-only control, GC, and a text readout of B1, B6, B12, B13 and the Hermes heap.
- Added `nitro-ui-card-swipe/probe`: two null-by-default timing hooks for B1 and B13. Not part of the API.
- Engine: the cards behind are only written when drag progress changes, so past the threshold a frame makes 3 native
  calls instead of 7. B1 barely moved on the iOS simulator (p95 0.27 to 0.26 ms).
- Added Engine unit tests with fake views: B2, B4, commit and abort, flick, disabled direction, flight cap, quick
  commits, idle deferral, history cap, undo, end of deck, dispose, invariant 3.
- Found: NitroUI Animators keep about 1 KB of native memory each on Android (control run). Most of Android's B14
  growth. Candidate upstream issue.
  Corrected 2026-12-11: wrong. A forced ART GC gives it all back; see `bench/mem-2026-12-11.txt`. Not an
  upstream issue.

The spike's numbers (2026-12-09, days 1 and 2) are in `reports/nitro-ui-card-swipe spike results (2026-12-09).md` in
the owner's notes, not in this repo.

## 2026-12-09, day 6 follow-up: Maestro flows

- Added the E2E screen and five flows: `flick`, `disabled`, `scroll`, `finite`, `cards-change`. With `deck.yaml`, all
  six pass on the Android API 35 emulator. On the iPhone 17 simulator five pass; `flick` runs its swipe on Android only.
- **iOS flick, checked by hand:** Maestro's 80 pt, 60 ms swipe never committed on iOS (3 tries). The same swipe sent
  with the iOS Simulator tool (`swipe`, 0.06 s) committed: `Last: right p0`, `Index: 1`, `Aborted: 0`. So the deck
  handles the flick; Maestro's iOS swipe probably lifts at no speed.
- `cards-change` found that prepending a card moved the top card's index without `onIndexChange`. Fixed: it now
  fires after the commit (also for a new `cardIndex` prop). Harness test added, passes on iOS. The Android harness
  was not rerun (its debug build was deleted to free disk space); the Android `cards-change` flow covers the fix.
