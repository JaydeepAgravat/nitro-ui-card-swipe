import { siteName } from '@/lib/site'

/**
 * The mark: a fanned stack of three cards, the front one tilted as it leaves. Three solid tones (not opacity), so
 * overlaps stay crisp at 16 px and on any background. Colours come from --mark-1..3 in global.css (light and dark).
 */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <rect x="5" y="10" width="21" height="30" rx="5" transform="rotate(-14 15.5 25)" fill="var(--mark-1)" />
      <rect x="11" y="9" width="21" height="30" rx="5" fill="var(--mark-2)" />
      <rect x="18" y="8" width="21" height="30" rx="5" transform="rotate(14 28.5 23)" fill="var(--mark-3)" />
    </svg>
  )
}

/** The mark and the package name, for the nav bar. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ''}`}>
      <Mark className="size-[1.35em]" />
      <span className="font-medium tracking-tight">{siteName}</span>
    </span>
  )
}
