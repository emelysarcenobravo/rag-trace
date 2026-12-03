const dateFormatter = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' })

/** Formats an ISO timestamp as a short date, e.g. "Nov 28, 2026". */
export function formatDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp)
  return Number.isNaN(date.getTime()) ? 'Unknown date' : dateFormatter.format(date)
}

/** Formats a count with the right singular/plural word, e.g. "1 page", "12 pages". */
export function formatCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? singular : plural}`
}

/** Formats a page number for citations, e.g. "Page 4". */
export function formatPage(pageNumber: number | null): string {
  return pageNumber === null ? 'Page not recorded' : `Page ${pageNumber}`
}

/**
 * Formats a similarity score (0–1) as a percentage, e.g. 0.823 -> "82% match".
 * Clamped to 0–100% because cosine similarity can be slightly negative.
 */
export function formatSimilarity(similarity: number): string {
  const percent = Math.round(Math.min(Math.max(similarity, 0), 1) * 100)
  return `${percent}% match`
}
