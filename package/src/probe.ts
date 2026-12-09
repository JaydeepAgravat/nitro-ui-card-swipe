// Timing hooks for the example app's bench. Not part of the API: they may change in any release.
// Both are null unless a bench sets them, and then cost one null check per drag frame and per window commit.

export const probe: {
  /** JS time of one drag frame (B1), in ms. */
  frame: ((ms: number) => void) | null
  /** JS time of one window commit, from render start to the end of the layout effect (B13), in ms. */
  commit: ((ms: number) => void) | null
} = { frame: null, commit: null }
