import type { AskQuestionResponse, Citation, Source } from '../../types/question'

export function makeCitation(overrides: Partial<Citation> = {}): Citation {
  return {
    source: 1,
    chunk_id: 'chunk-1',
    document_id: 'doc-1',
    filename: 'report.pdf',
    page_number: 4,
    quote: 'Revenue increased 12% year over year.',
    ...overrides,
  }
}

export function makeSource(overrides: Partial<Source> = {}): Source {
  return {
    chunk_id: 'chunk-1',
    document_id: 'doc-1',
    filename: 'report.pdf',
    page_number: 4,
    excerpt: 'Revenue increased 12% year over year.',
    similarity: 0.82,
    ...overrides,
  }
}

/** An answer citing source 1, with two retrieved passages. */
export function makeAnswer(overrides: Partial<AskQuestionResponse> = {}): AskQuestionResponse {
  return {
    answer: 'Revenue grew 12% [1].',
    citations: [makeCitation()],
    sources: [
      makeSource(),
      makeSource({ chunk_id: 'chunk-2', filename: 'notes.pdf', page_number: null, similarity: 0.41 }),
    ],
    ...overrides,
  }
}
