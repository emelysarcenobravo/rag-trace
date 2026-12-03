import { Fragment, type ReactNode } from 'react'
import { citationAnchorId } from './anchors'

export interface AnswerTextProps {
  turnId: string
  answer: string
  /** Source numbers that have a citation card to link to. */
  citedSources: ReadonlySet<number>
}

/** Matches citation markers such as "[1]" or "[12]". */
const MARKER_PATTERN = /\[(\d+)\]/g

/**
 * Turns "[1]" markers into small links that jump to that citation card.
 * Markers without a matching citation are left as plain text, so the UI never
 * links to a source the backend didn't return.
 */
function renderWithCitationLinks(text: string, turnId: string, citedSources: ReadonlySet<number>) {
  const parts: ReactNode[] = []
  let lastIndex = 0

  for (const match of text.matchAll(MARKER_PATTERN)) {
    const source = Number(match[1])
    if (!citedSources.has(source)) continue

    parts.push(text.slice(lastIndex, match.index))
    parts.push(
      <a
        key={`${match.index}-${source}`}
        href={`#${citationAnchorId(turnId, source)}`}
        aria-label={`Source ${source}`}
        className="mx-0.5 inline-flex min-w-5 items-center justify-center rounded bg-brand-50 px-1 align-super text-[0.65rem] font-semibold text-brand-700 no-underline hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-brand-500"
      >
        {source}
      </a>,
    )
    lastIndex = match.index + match[0].length
  }

  parts.push(text.slice(lastIndex))
  return parts
}

/**
 * Matches "**key phrase**". The phrase must not start or end with a space, so
 * stray asterisks like "5 ** 2" are left alone. Unmatched "**" stays as text.
 */
const BOLD_PATTERN = /\*\*(?=\S)(.+?)(?<=\S)\*\*/g

/**
 * Renders the backend's only formatting, **bold**, as <strong>, and the
 * citation markers inside it as links. Text is never parsed as HTML.
 */
function renderParagraph(text: string, turnId: string, citedSources: ReadonlySet<number>) {
  const parts: ReactNode[] = []
  let lastIndex = 0

  for (const match of text.matchAll(BOLD_PATTERN)) {
    parts.push(
      <Fragment key={`text-${lastIndex}`}>
        {renderWithCitationLinks(text.slice(lastIndex, match.index), turnId, citedSources)}
      </Fragment>,
    )
    parts.push(
      <strong key={`bold-${match.index}`} className="font-semibold text-ink">
        {renderWithCitationLinks(match[1], turnId, citedSources)}
      </strong>,
    )
    lastIndex = match.index + match[0].length
  }

  parts.push(
    <Fragment key={`text-${lastIndex}`}>
      {renderWithCitationLinks(text.slice(lastIndex), turnId, citedSources)}
    </Fragment>,
  )
  return parts
}

export function AnswerText({ turnId, answer, citedSources }: AnswerTextProps) {
  // Blank lines separate paragraphs; single line breaks are kept inside a paragraph.
  const paragraphs = answer.split(/\n{2,}/).filter((paragraph) => paragraph.trim())

  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed text-ink">
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="whitespace-pre-line">
          {renderParagraph(paragraph, turnId, citedSources)}
        </p>
      ))}
    </div>
  )
}
