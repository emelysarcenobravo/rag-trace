/** Shown while the backend searches documents and writes an answer. */
export function ThinkingIndicator() {
  return (
    <div role="status" className="flex items-center gap-2 text-sm text-ink-muted">
      <span aria-hidden="true" className="flex gap-1">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="size-1.5 rounded-full bg-brand-500 motion-safe:animate-bounce"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
      Searching your documents…
    </div>
  )
}
