import { formatCount } from '../../lib/format'
import type { Citation, Source } from '../../types/question'
import { CitationCard } from './CitationCard'

export interface CitationListProps {
  turnId: string
  citations: readonly Citation[]
  /** Every retrieved passage; gives each citation its match score and full text. */
  sources: readonly Source[]
  /** Words from the question to highlight. */
  terms: readonly string[]
}

/**
 * The passages the answer cites, shown below a divider so they read as
 * evidence for the answer rather than part of it. Sorted by number so they
 * line up with the "[1]", "[2]" markers in the text.
 */
export function CitationList({ turnId, citations, sources, terms }: CitationListProps) {
  if (citations.length === 0) return null

  // A citation and its retrieved passage share a chunk_id.
  const sourceByChunk = new Map(sources.map((source) => [source.chunk_id, source]))
  const sorted = [...citations].sort((a, b) => a.source - b.source)

  return (
    <section aria-label="Sources" className="flex flex-col gap-2 border-t border-line pt-3">
      <h3 className="flex items-baseline gap-2 text-xs font-semibold tracking-wide text-ink-subtle uppercase">
        Sources
        <span className="font-normal tracking-normal normal-case">
          {formatCount(citations.length, 'cited passage')}
        </span>
      </h3>
      <ol className="flex flex-col gap-2">
        {sorted.map((citation) => (
          <CitationCard
            key={citation.source}
            turnId={turnId}
            citation={citation}
            similarity={sourceByChunk.get(citation.chunk_id)?.similarity}
            fullText={sourceByChunk.get(citation.chunk_id)?.content}
            terms={terms}
          />
        ))}
      </ol>
    </section>
  )
}
