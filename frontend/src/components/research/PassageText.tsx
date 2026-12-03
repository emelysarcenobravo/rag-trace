import { ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { hasText } from './citationText'
import { highlightTerms } from './highlightTerms'

export interface PassageTextProps {
  /** The short excerpt the backend returned (up to 300 characters). */
  preview: string
  /** The whole passage, when the backend returned it. */
  full?: string
  /** Words from the question to highlight. */
  terms: readonly string[]
  /** Quotes are shown as a <blockquote>; retrieved excerpts as a paragraph. */
  variant: 'quote' | 'excerpt'
  /** Shown when there is no text at all, instead of an empty box. */
  emptyMessage: string
}

const textClasses = {
  quote: 'border-l-2 border-brand-200 pl-3 text-xs leading-relaxed whitespace-pre-line text-ink-muted',
  excerpt: 'text-xs leading-relaxed whitespace-pre-line text-ink-muted',
}

/**
 * A passage from a document: the short preview, with a button to expand to
 * the full text when the backend sent more than the preview shows. Words from
 * the question are highlighted so the relevant part is easy to spot.
 */
export function PassageText({ preview, full, terms, variant, emptyMessage }: PassageTextProps) {
  const [expanded, setExpanded] = useState(false)
  const textId = useId()

  // Only offer the full passage if it actually adds something.
  const canExpand = full !== undefined && hasText(full) && full.trim() !== preview.trim()
  const text = expanded && canExpand ? full : preview

  const Tag = variant === 'quote' ? 'blockquote' : 'p'

  return (
    <div className="flex flex-col items-start gap-1">
      {hasText(text) ? (
        <Tag id={textId} className={textClasses[variant]}>
          {highlightTerms(text, terms)}
        </Tag>
      ) : (
        <p id={textId} className="text-xs text-ink-subtle italic">
          {emptyMessage}
        </p>
      )}
      {canExpand && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={textId}
          onClick={() => setExpanded((value) => !value)}
          className="inline-flex items-center gap-1 rounded text-xs font-medium text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-brand-500"
        >
          {expanded ? 'Show less' : 'Show full passage'}
          <ChevronDown
            aria-hidden="true"
            className={expanded ? 'size-3.5 rotate-180 transition-transform' : 'size-3.5 transition-transform'}
          />
        </button>
      )}
    </div>
  )
}
