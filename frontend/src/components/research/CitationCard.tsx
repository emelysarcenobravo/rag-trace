import { FileText } from 'lucide-react'
import { formatPage, formatSimilarity } from '../../lib/format'
import type { Citation } from '../../types/question'
import { citationAnchorId } from './anchors'
import { describeFilename } from './citationText'
import { PassageText } from './PassageText'

export interface CitationCardProps {
  turnId: string
  citation: Citation
  /**
   * The match score of the retrieved passage this citation points to, when the
   * backend returned it. Left out rather than guessed when it's missing.
   */
  similarity?: number
  /** The whole passage, when the backend returned it. */
  fullText?: string
  /** Words from the question to highlight in the passage. */
  terms: readonly string[]
}

/**
 * One cited passage: its number (the same as "[n]" in the answer), the
 * document, the page, the match score, and the quoted text.
 *
 * Only shows what the backend returned. Missing values are labeled as missing
 * ("Page not recorded") instead of being filled in.
 */
export function CitationCard({ turnId, citation, similarity, fullText, terms }: CitationCardProps) {
  const filename = describeFilename(citation.filename)

  return (
    <li
      id={citationAnchorId(turnId, citation.source)}
      // scroll-mt keeps the card from hiding under the sticky top bar when a
      // "[n]" link jumps here; target: highlights the card that was jumped to.
      className="scroll-mt-20 rounded-lg border border-line bg-canvas p-3 target:border-brand-500 target:ring-2 target:ring-brand-200"
    >
      <div className="flex items-start gap-2.5">
        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded bg-brand-50 px-1 text-xs font-semibold text-brand-700">
          <span className="sr-only">Source </span>
          {citation.source}
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="flex min-w-0 items-center gap-1.5 text-xs">
            <FileText aria-hidden="true" className="size-3.5 shrink-0 text-ink-subtle" />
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
          </p>

          {/* A description list pairs each label with its value for screen readers. */}
          <dl className="flex flex-wrap gap-x-3 text-xs text-ink-subtle">
            <div className="flex gap-1">
              <dt className="sr-only">Page</dt>
              <dd className={citation.page_number === null ? 'italic' : undefined}>
                {formatPage(citation.page_number)}
              </dd>
            </div>
            {similarity !== undefined && (
              <div className="flex gap-1">
                <dt className="sr-only">Relevance</dt>
                <dd>{formatSimilarity(similarity)}</dd>
              </div>
            )}
          </dl>
        </div>
      </div>

      <div className="mt-2">
        <PassageText
          preview={citation.quote}
          full={fullText}
          terms={terms}
          variant="quote"
          emptyMessage="No excerpt was returned for this source."
        />
      </div>
    </li>
  )
}
