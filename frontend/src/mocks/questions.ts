/**
 * TEMPORARY mock answers for building the research interface.
 * Remove this file when the Ask page is connected to POST /questions/ask.
 *
 * The shapes and messages copy the real backend (rag_service.py and
 * routes/questions.py) so the UI is built against realistic data.
 */
import type { QuestionAsker } from '../hooks/useConversation'
import type { AskQuestionResponse } from '../types/question'

export const MOCK_ANSWER: AskQuestionResponse = {
  answer:
    'Revenue grew 12% year over year, driven mainly by subscription sales [1]. ' +
    'Operating costs stayed roughly flat over the same period, which improved margins [2].\n\n' +
    'The report expects growth to continue next year, but notes that this depends on ' +
    'renewal rates [1].',
  citations: [
    {
      source: 1,
      chunk_id: 'a1b2c3d4-0000-4000-8000-000000000001',
      document_id: '6f1c2a9e-3b4d-4e8f-9a1b-2c3d4e5f6a7b',
      filename: 'annual-report-2025.pdf',
      page_number: 4,
      quote:
        'Total revenue increased 12% compared with the prior year. Subscription sales ' +
        'accounted for most of this growth, and renewal rates remained above 90%...',
    },
    {
      source: 2,
      chunk_id: 'a1b2c3d4-0000-4000-8000-000000000002',
      document_id: '6f1c2a9e-3b4d-4e8f-9a1b-2c3d4e5f6a7b',
      filename: 'annual-report-2025.pdf',
      page_number: 7,
      quote: 'Operating expenses were broadly unchanged year over year.',
    },
  ],
  sources: [
    {
      chunk_id: 'a1b2c3d4-0000-4000-8000-000000000001',
      document_id: '6f1c2a9e-3b4d-4e8f-9a1b-2c3d4e5f6a7b',
      filename: 'annual-report-2025.pdf',
      page_number: 4,
      excerpt:
        'Total revenue increased 12% compared with the prior year. Subscription sales ' +
        'accounted for most of this growth, and renewal rates remained above 90%...',
      similarity: 0.82,
    },
    {
      chunk_id: 'a1b2c3d4-0000-4000-8000-000000000002',
      document_id: '6f1c2a9e-3b4d-4e8f-9a1b-2c3d4e5f6a7b',
      filename: 'annual-report-2025.pdf',
      page_number: 7,
      excerpt: 'Operating expenses were broadly unchanged year over year.',
      similarity: 0.74,
    },
    {
      chunk_id: 'a1b2c3d4-0000-4000-8000-000000000003',
      document_id: '9e8d7c6b-5a4f-4e3d-2c1b-0a9f8e7d6c5b',
      filename: 'q3-financial-summary.pdf',
      page_number: null,
      excerpt: 'Quarterly results were in line with guidance.',
      similarity: 0.51,
    },
  ],
}

/** What the backend returns when no passages match (rag_service.py). */
export const MOCK_NO_RESULTS: AskQuestionResponse = {
  answer: "I couldn't find relevant information in the available documents.",
  citations: [],
  sources: [],
}

/** The backend's 502 message when answer generation fails (routes/questions.py). */
export const MOCK_ERROR_MESSAGE = 'Unable to generate an answer. Please try again.'

/** Preview a scenario with /ask?mock=error or /ask?mock=no-results. */
export type MockAskScenario = 'success' | 'no-results' | 'error'

export function parseMockAskScenario(value: string | null): MockAskScenario {
  return value === 'error' || value === 'no-results' ? value : 'success'
}

/** Long enough to see the loading indicator, like a real retrieval + Claude call. */
const MOCK_DELAY_MS = 1200

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const askers: Record<MockAskScenario, QuestionAsker> = {
  success: async () => {
    await wait(MOCK_DELAY_MS)
    return MOCK_ANSWER
  },
  'no-results': async () => {
    await wait(MOCK_DELAY_MS)
    return MOCK_NO_RESULTS
  },
  error: async () => {
    await wait(MOCK_DELAY_MS)
    throw new Error(MOCK_ERROR_MESSAGE)
  },
}

/** Returns the same function each time for a scenario, so the hook stays stable. */
export function getMockAsker(scenario: MockAskScenario): QuestionAsker {
  return askers[scenario]
}
