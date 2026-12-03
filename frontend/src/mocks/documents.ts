/**
 * TEMPORARY mock data for building the document library UI.
 * Remove this file when the frontend is connected to a real documents endpoint.
 */
import type { DocumentsLoader } from '../hooks/useDocuments'
import type { DocumentSummary } from '../types/document'

export const MOCK_DOCUMENTS: readonly DocumentSummary[] = [
  {
    id: '6f1c2a9e-3b4d-4e8f-9a1b-2c3d4e5f6a7b',
    filename: 'annual-report-2025.pdf',
    status: 'completed',
    created_at: '2026-11-28T15:30:00Z',
    page_count: 42,
    chunk_count: 118,
  },
  {
    id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
    filename: 'q3-financial-summary.pdf',
    status: 'processing',
    created_at: '2026-12-02T12:05:00Z',
    page_count: null,
    chunk_count: null,
  },
  {
    id: '9e8d7c6b-5a4f-4e3d-2c1b-0a9f8e7d6c5b',
    filename:
      'attention-is-all-you-need-transformer-architecture-research-paper-with-appendix-final-v3.pdf',
    status: 'completed',
    created_at: '2026-11-20T09:15:00Z',
    page_count: 1,
    chunk_count: 1,
  },
  {
    id: '3c4d5e6f-7a8b-4c9d-0e1f-2a3b4c5d6e7f',
    filename: 'scanned-contract.pdf',
    status: 'failed',
    created_at: '2026-11-18T16:45:00Z',
    page_count: null,
    chunk_count: null,
  },
  {
    id: '7b6a5f4e-3d2c-4b1a-0f9e-8d7c6b5a4f3e',
    filename: 'employee-handbook.pdf',
    status: 'uploaded',
    created_at: '2026-12-03T10:00:00Z',
    page_count: null,
    chunk_count: null,
  },
]

/**
 * Which state the mock should produce. Pick one in the browser with
 * /documents?mock=empty (or loading, error). The default is "success".
 */
export type MockScenario = 'success' | 'empty' | 'loading' | 'error'

const SCENARIOS: readonly MockScenario[] = ['success', 'empty', 'loading', 'error']

export function parseMockScenario(value: string | null): MockScenario {
  return SCENARIOS.find((scenario) => scenario === value) ?? 'success'
}

/** Short pause so the loading state is visible, like a real network request. */
const MOCK_DELAY_MS = 400

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const loaders: Record<MockScenario, DocumentsLoader> = {
  success: async () => {
    await wait(MOCK_DELAY_MS)
    return [...MOCK_DOCUMENTS]
  },
  empty: async () => {
    await wait(MOCK_DELAY_MS)
    return []
  },
  // Never settles, so the loading state stays on screen.
  loading: () => new Promise<DocumentSummary[]>(() => {}),
  error: async () => {
    await wait(MOCK_DELAY_MS)
    throw new Error('Unable to load documents. Please try again.')
  },
}

/** Returns the same function each time for a scenario, so useDocuments doesn't reload forever. */
export function getMockDocumentsLoader(scenario: MockScenario): DocumentsLoader {
  return loaders[scenario]
}
