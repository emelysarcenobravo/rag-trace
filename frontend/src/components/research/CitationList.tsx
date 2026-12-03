import { FileText } from 'lucide-react'
import { formatPage } from '../../lib/format'
import type { Citation } from '../../types/question'
import { citationAnchorId } from './anchors'

export interface CitationListProps {
  turnId: string
  citations: readonly Citation[]
}

/** The passages the answer cites: number, document, page, and quoted text. */
export function CitationList({ turnId, citations }: CitationListProps) {
  return (
    <section aria-label="Sources" className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold tracking-wide text-ink-subtle uppercase">Sources</h3>
      <ol className="flex flex-col gap-2">
        {citations.map((citation) => (
          <li
            key={citation.source}
            id={citationAnchorId(turnId, citation.source)}
            // scroll-mt keeps the card from hiding under the sticky top bar.
            className="scroll-mt-20 rounded-lg border border-line bg-canvas p-3 target:border-brand-500 target:ring-2 target:ring-brand-200"
          >
            <div className="flex items-center gap-2 text-xs">
              <span className="flex size-5 shrink-0 items-center justify-center rounded bg-brand-50 font-semibold text-brand-700">
                <span className="sr-only">Source </span>
                {citation.source}
              </span>
              <FileText aria-hidden="true" className="size-3.5 shrink-0 text-ink-subtle" />
              <span className="min-w-0 truncate font-medium text-ink" title={citation.filename}>
                {citation.filename}
              </span>
              <span className="shrink-0 text-ink-subtle">· {formatPage(citation.page_number)}</span>
            </div>
            <blockquote className="mt-2 border-l-2 border-line-strong pl-3 text-xs leading-relaxed text-ink-muted">
              {citation.quote}
            </blockquote>
          </li>
        ))}
      </ol>
    </section>
  )
}
