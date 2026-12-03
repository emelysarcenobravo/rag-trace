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
