import { siteName } from '@/lib/site'

/** The mark: three cards, the top one tilted as if mid-swipe, in the accent colour. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <rect x="16" y="14" width="32" height="42" rx="6" fill="currentColor" opacity="0.3" />
      <rect x="14" y="10" width="34" height="44" rx="6" fill="currentColor" opacity="0.55" />
      <rect x="14" y="6" width="34" height="46" rx="6" fill="currentColor" transform="rotate(12 31 29)" />
    </svg>
  )
}

/** The mark and the package name, for the nav bar and the landing page. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ''}`}>
      <Mark className="size-[1.15em] text-fd-primary" />
      <span className="font-medium tracking-tight">{siteName}</span>
    </span>
  )
}
