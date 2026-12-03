import { ChevronDown } from 'lucide-react'
import { formatCount, formatPage, formatSimilarity } from '../../lib/format'
import type { Citation, Source } from '../../types/question'
import { describeFilename } from './citationText'
import { PassageText } from './PassageText'

export interface RetrievedSourcesProps {
  sources: readonly Source[]
  /** The answer's citations; used to mark which passages were cited. */
  citations: readonly Citation[]
  /** Words from the question to highlight. */
  terms: readonly string[]
}

/**
 * Every passage the backend retrieved for the question, cited or not, with its
 * match score. Collapsed by default; this is the "trace" behind an answer.
 */
export function RetrievedSources({ sources, citations, terms }: RetrievedSourcesProps) {
  if (sources.length === 0) return null

  // A citation and its retrieved passage share a chunk_id.
  const citedAs = new Map(citations.map((citation) => [citation.chunk_id, citation.source]))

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
        {sources.map((source, index) => {
          const filename = describeFilename(source.filename)
          const sourceNumber = citedAs.get(source.chunk_id)

          return (
            <li key={source.chunk_id} className="px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                <span className="font-semibold text-ink-subtle">#{index + 1}</span>
                <span
                  className={
                    filename.known
                      ? 'min-w-0 truncate font-medium text-ink'
                      : 'min-w-0 truncate text-ink-subtle italic'
                  }
                  title={filename.text}
                >
                  {filename.text}
                </span>
                <span className="text-ink-subtle">· {formatPage(source.page_number)}</span>
                <span className="text-ink-subtle">· {formatSimilarity(source.similarity)}</span>
                {sourceNumber === undefined ? (
                  <span className="text-ink-subtle">· Not cited</span>
                ) : (
                  <span className="rounded bg-brand-50 px-1.5 font-medium text-brand-700">
                    Cited as [{sourceNumber}]
                  </span>
                )}
              </div>
              <div className="mt-1">
                <PassageText
                  preview={source.excerpt}
                  full={source.content}
                  terms={terms}
                  variant="excerpt"
                  emptyMessage="No excerpt was returned for this passage."
                />
              </div>
            </li>
          )
        })}
      </ol>
    </details>
  )
}
