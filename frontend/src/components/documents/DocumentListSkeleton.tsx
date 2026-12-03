export interface DocumentListSkeletonProps {
  /** How many placeholder rows to show. */
  rows?: number
}

/**
 * Grey placeholder rows shown while documents load, so the page doesn't jump
 * when the real list appears. The visible blocks are hidden from screen readers;
 * they hear "Loading documents…" instead (role="status" announces it politely).
 */
export function DocumentListSkeleton({ rows = 3 }: DocumentListSkeletonProps) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading documents…</span>
      <ul aria-hidden="true" className="divide-y divide-line">
        {Array.from({ length: rows }, (_, index) => (
          <li key={index} className="flex items-start gap-3 px-5 py-4">
            <div className="size-10 shrink-0 rounded-lg bg-line motion-safe:animate-pulse" />
            <div className="flex flex-1 flex-col gap-2 pt-1">
              <div className="h-3.5 w-1/2 rounded bg-line motion-safe:animate-pulse" />
              <div className="h-3 w-1/3 rounded bg-line motion-safe:animate-pulse" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
