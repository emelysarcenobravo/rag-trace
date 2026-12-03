import { ChevronDown } from 'lucide-react'
import { formatCount, formatPage, formatSimilarity } from '../../lib/format'
import type { Source } from '../../types/question'

export interface RetrievedSourcesProps {
  sources: readonly Source[]
}

/**
 * Every passage the backend retrieved for the question, cited or not, with its
 * similarity score. Collapsed by default; this is the "trace" behind an answer.
 */
export function RetrievedSources({ sources }: RetrievedSourcesProps) {
  if (sources.length === 0) return null

  return (
    // <details>/<summary> is a built-in, keyboard-accessible expand/collapse.
    <details className="group rounded-lg border border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-500 [&::-webkit-details-marker]:hidden">
        Show all {formatCount(sources.length, 'retrieved passage')}
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      <ol className="flex flex-col divide-y divide-line border-t border-line">
        {sources.map((source, index) => (
          <li key={source.chunk_id} className="px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="font-semibold text-ink-subtle">#{index + 1}</span>
              <span className="min-w-0 truncate font-medium text-ink" title={source.filename}>
                {source.filename}
              </span>
              <span className="text-ink-subtle">· {formatPage(source.page_number)}</span>
              <span className="text-ink-subtle">· {formatSimilarity(source.similarity)}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">{source.excerpt}</p>
          </li>
        ))}
      </ol>
    </details>
  )
}
