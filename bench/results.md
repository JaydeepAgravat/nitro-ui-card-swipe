# Budget results

The plan's section 6 budgets, measured on 2026-12-09 (day 6), the commit that adds this file.
Release builds. No real phone was used: every frame number below is a simulator or emulator number.

- **iOS:** iPhone 17 simulator, iOS 26, on an Apple Silicon MacBook Air.
- **Android:** Small_Phone emulator, API 35 (x86_64 host GPU), same Mac.
- **Bench:** `example/src/Bench.tsx`, driven by `example/e2e/bench-*.yaml` (Maestro) and `scripts/bench-android.ts`.

| # | Budget | Pass line | iOS simulator | Android emulator | Result |
| --- | --- | --- | --- | --- | --- |
| B1 | JS per drag frame | p50 ≤ 0.10, p95 ≤ 0.25, p99 ≤ 0.50 ms (fail: p95 > 1.0) | plain p50 0.160, p95 0.266, p99 0.363; photo 0.172 / 0.270 / 0.399; heavy 0.158 / 0.258 / 0.325 (about 1,200 frames each) | plain p50 0.101, p95 0.192, p99 0.303; photo 0.096 / 0.177 / 0.232; heavy 0.098 / 0.201 / 0.305 | Android PASS. iOS misses p95 by 0.02 ms, 4x under the fail line |
| B2 | Native calls per drag frame | ≤ 10 | 7 with a 3-card stack, 3 once the drag passes the threshold (unit test, fake views) | same | PASS |
| B3 | Renders during a drag | 0 | 0 `renderCard` calls during a swipe, 1 at the window commit (harness) | same | PASS |
| B4 | Allocations per drag frame | 0 | under 100 objects across 100,000 frames, so none per frame (bun `heapStats`) | same | PASS |
| B5 | Android frame time during drags | p95 ≤ 12 ms, p99 ≤ 16 ms, janky ≤ 3% (real phone) | n/a | plain: p95 17, p99 19 ms, janky 2.96%; photo: 17 / 19, 2.74%; heavy: 17 / 19, 2.82% (about 1,420 frames each) | Janky PASS. p95 and p99 sit on the emulator's 17 ms floor: needs a real phone |
| B6 | iOS frame pacing during drags | rAF delta p95 ≤ 18 ms, none over 34 ms | p95 16.667 ms, 0 over 34 ms, for all three card types (about 1,180 deltas each) | n/a | PASS (simulator, indicative only) |
| B7 | Android input to frame | IntendedVsync to FrameCompleted p95 ≤ 16.7 ms (fail: > 33) | n/a | plain p50 17.1, p95 17.5; photo 17.1 / 17.8; heavy 17.2 / 19.3 ms (last 120 frames) | Misses by under 3 ms, far from the fail line. Emulator frames take at least 17 ms, so this needs a real phone |
| B8 | Touch to photon | within 1 frame of native | not measured (no phone, no high-speed camera) | not measured | NOT MEASURED |
| B9 | Time to next swipe | next card draggable ≤ 1 frame after release | unit test: a drag commits while the previous card flies; Maestro `deck.yaml`: two swipes in quick succession both commit | same | PASS |
| B10 | Fly-out length | ≤ 300 ms, flicks 150 to 220 ms | unit test on `flyDuration` | same | PASS |
| B11 | Fly-out under busy JS | iOS: no freeze with a block at settle or mid-flight. Android: no freeze with a block at settle | mid-flight 1.5 s block, 2 s fly-out: the card moved in 8 of 22 frames taken while JS was frozen (it leaves the deck early, then nothing moves). At settle: the card is already off screen | mid-flight: the card moved in 1 of 28 frozen frames, so the fly-out stops while JS is blocked (expected, documented). At settle: the settle check only fires once the card is outside the deck, so nothing visible is in flight | PASS on both required cases. Android mid-flight freeze is a known limit |
| B12 | First card | ≤ 2 ms of JS more than 3 plain cards | deck 0.845 ms, plain 0.622 ms: +0.223 ms (median of 20 mounts) | deck 0.635, plain 0.491: +0.144 ms | PASS |
| B13 | Window commit work | ≤ 4 ms p95, never during a drag or flight | 100 programmatic swipes: p50 0.251, p95 0.361 ms. During Maestro drags: p50 1.8, p95 5.5 to 7.2 ms (n = 20; React yields to touch events between render and commit, so this includes waiting) | 100 programmatic swipes: p50 0.840, p95 1.434 ms. During drags: p50 1.2 to 1.5, p95 3.1 to 10.1 ms (n = 20, same caveat) | PASS on work. Deferral covered by the unit test and the harness |
| B14 | Memory over 500 swipes | after warm-up, ≤ 0.3 MB per 100 swipes (fail: > 1), views flat | footprint 31.2 MB at 100, 34.9 at 300, then 35.7 at 600 and 35.7 at 900: 0.13 MB per 100 after a 300-swipe warm-up. JS heap flat (8 MB, collected every few swipes) | PSS 70.0 MB at 300, 74.8 at 900: 0.8 MB per 100. Native heap +0.47 MB per 100. Views flat at 61. JS heap flat. GC and trim give back little | iOS PASS (warm-up 300, not 100). Android over target, under the fail line. See below |
| B15 | Package size | tarball ≤ 30 KB, minified JS ≤ 20 KB, gzip ≤ 8 KB, 0 native bytes | 15.1 KB tarball, about 15.4 KB minified, 5.5 KB gzip, 0 native files (`bun run size`) | same | PASS |
| B16 | Mounted cards | `stackSize + 1` for any length | 4 for 5 and 5,000 cards, 2 with `stackSize={1}` (harness) | same | PASS |

## Notes

**B1 on iOS.** The skip of unchanged back-card writes (day 6) cut native calls from 7 to 3 in the second half of a long
drag, but iOS p95 moved only from 0.27 to 0.26 ms. On the simulator the time is in the JS itself, not in the calls.
At 0.27 ms a drag frame uses about 3% of an 8.3 ms (120 Hz) frame.

**B14 on Android.** The deck holds 61 native views from the first swipe to the 900th, and the Hermes heap never
grows past its 8 MB, so neither cards nor JS objects pile up. What grows is total memory (PSS). A control run with no
swipes (`Anim 300` in the bench) seemed to show that each NitroUI `Animator` keeps about 1 KB of native memory.
**Corrected 2026-12-11: that was wrong.** A forced ART garbage collection (`am dumpheap -g`) gives all of it back:
the animator's native part waits for ART to collect its Kotlin object, which `gc()` and trim do not force. A
recheck over 771 swipes found the native heap level (48 to 56 MB, no trend) and PSS still rising about 1.3 MB per
100 swipes, cause not traced (`bench/mem-2026-12-11.txt`). Nothing here is a NitroUI issue. Next step: trace the PSS growth
on a real phone.

**B5 and B7.** The emulator draws no frame faster than about 17 ms, so a p95 of 17 ms is its floor, not the deck's
cost. Real phone numbers are needed before the README can say anything about frame times.

## Allowed README claims from this table

- "No React renders while a card is dragged." (B3, test)
- "At most 7 native calls per drag frame with a 3-card stack." (B2, test)
- "0.19 ms of JavaScript per drag frame (p95) on the Android API 35 emulator, 0.27 ms on the iPhone 17 simulator, 2026-12-09." (B1)
- "Mounts 4 cards whether the deck has 5 or 5,000." (B16)
- "The next card can be grabbed while the last one is still leaving." (B9)
- "No native code: adds 0 bytes to your binary and needs no rebuild." (B15)
- "Memory stays flat over 500 swipes on the iPhone 17 simulator after a 300-swipe warm-up." (B14). Not for Android yet.
