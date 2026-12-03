import type { DocumentSummary } from '../../types/document'

/**
 * Builds a document for tests. Override only the fields a test cares about.
 * Timestamps are midday UTC so formatted dates are the same in every timezone.
 */
export function makeDocument(overrides: Partial<DocumentSummary> = {}): DocumentSummary {
  return {
    id: 'doc-1',
    filename: 'report.pdf',
    status: 'completed',
    created_at: '2026-11-28T12:00:00Z',
    page_count: 12,
    chunk_count: 34,
    ...overrides,
  }
}
