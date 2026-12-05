import type { DocumentStatus, DocumentSummary } from '../types/document'
import { ApiError, UNEXPECTED_RESPONSE_MESSAGE, requestJson } from './client'

const DOCUMENT_STATUSES: readonly DocumentStatus[] = ['uploaded', 'processing', 'completed', 'failed']

function isDocumentStatus(value: unknown): value is DocumentStatus {
  return DOCUMENT_STATUSES.some((status) => status === value)
}

/** Checks that one item from GET /documents has the fields and types we rely on. */
function isDocumentSummary(value: unknown): value is DocumentSummary {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>

  return (
    typeof item.id === 'string' &&
    typeof item.filename === 'string' &&
    isDocumentStatus(item.status) &&
    (item.created_at === null || typeof item.created_at === 'string') &&
    typeof item.chunk_count === 'number' &&
    typeof item.is_demo === 'boolean'
  )
}

/**
 * Validates the GET /documents response. Throws instead of guessing if the
 * backend sends something unexpected (e.g. an unknown status), so the UI never
 * shows a status the backend didn't actually report.
 */
export function parseDocumentList(body: unknown): DocumentSummary[] {
  if (!Array.isArray(body) || !body.every(isDocumentSummary)) {
    throw new ApiError(UNEXPECTED_RESPONSE_MESSAGE, 200)
  }
  return body
}

/** GET /documents: all documents, newest first, with their processing status. */
export async function listDocuments(): Promise<DocumentSummary[]> {
  return parseDocumentList(await requestJson('/documents'))
}
