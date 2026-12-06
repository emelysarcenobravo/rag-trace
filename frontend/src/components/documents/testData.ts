import type { DocumentSummary, SampleDocument } from '../../types/document'

/**
 * Builds a document for tests. Override only the fields a test cares about.
 * Timestamps are midday UTC so formatted dates are the same in every timezone.
 */
export function makeDocument(overrides: Partial<DocumentSummary> = {}): DocumentSummary {
  return {
    id: 'doc-1',
    filename: 'report.pdf',
    status: 'completed',
    created_at: '2026-11-28T12:00:00.123456Z',
    chunk_count: 34,
    is_demo: false,
    has_pdf: true,
    ...overrides,
  }
}

/** A sample (demo) document's credits, as GET /demo/samples returns them. */
export function makeSample(overrides: Partial<SampleDocument> = {}): SampleDocument {
  return {
    filename: 'the-gift-of-the-magi.pdf',
    title: 'The Gift of the Magi',
    author: 'O. Henry (William Sydney Porter)',
    genre: 'Short story (holiday story with a twist ending)',
    first_published: 'First collected in The Four Million (New York, 1906).',
    source_url: 'https://www.gutenberg.org/ebooks/2776',
    example_questions: ["What does Della sell to buy Jim's present?", 'Why do both gifts turn out to be useless?'],
    ...overrides,
  }
}
