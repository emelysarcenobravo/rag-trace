import type { ReactNode } from 'react'

/** Common words that would highlight almost every sentence if we marked them. */
const STOP_WORDS = new Set([
  'about', 'after', 'also', 'and', 'any', 'are', 'because', 'been', 'before', 'being',
  'between', 'both', 'but', 'can', 'could', 'did', 'does', 'doing', 'document',
  'documents', 'during', 'each', 'for', 'from', 'had', 'has', 'have', 'how', 'into',
  'its', 'just', 'like', 'more', 'most', 'not', 'other', 'our', 'out', 'over', 'said',
  'say', 'says', 'should', 'some', 'such', 'than', 'that', 'the', 'their', 'them',
  'then', 'there', 'these', 'they', 'this', 'those', 'through', 'under', 'was', 'were',
  'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with',
  'would', 'you', 'your',
])

/** Letters and digits in any language. */
const WORD_PATTERN = /[\p{L}\p{N}]+/gu

/**
 * The meaningful words of a question, used to highlight them in passages.
 * "How did revenue change?" -> ["revenue", "change"]
 */
export function extractSearchTerms(question: string): string[] {
  const words = question.toLowerCase().match(WORD_PATTERN) ?? []
  const terms = words.filter((word) => word.length >= 3 && !STOP_WORDS.has(word))
  return [...new Set(terms)]
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Wraps each word that starts with one of the terms in <mark>, ignoring case.
 * Matches from the start of a word, so "change" also marks "changed" and
 * "changes", but not "exchange". Only marks text that is really there.
 */
export function highlightTerms(text: string, terms: readonly string[]): ReactNode[] {
  if (terms.length === 0) return [text]

  // Longest first, so "revenues" wins over "revenue" when both are terms.
  const alternatives = [...terms].sort((a, b) => b.length - a.length).map(escapeRegExp)
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${alternatives.join('|')})[\\p{L}\\p{N}]*`,
    'giu',
  )

  const parts: ReactNode[] = []
  let lastIndex = 0
  for (const match of text.matchAll(pattern)) {
    parts.push(text.slice(lastIndex, match.index))
    parts.push(
      <mark key={match.index} className="rounded-sm bg-highlight px-0.5 text-ink">
        {match[0]}
      </mark>,
    )
    lastIndex = match.index + match[0].length
  }
  parts.push(text.slice(lastIndex))
  return parts
}
