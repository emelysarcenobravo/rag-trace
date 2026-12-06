import type { DocumentStatus, DocumentSummary } from '../types/document'
import {
  ApiError,
  NETWORK_ERROR_MESSAGE,
  UNEXPECTED_RESPONSE_MESSAGE,
  apiUrl,
  authHeaders,
  getErrorDetail,
  requestJson,
} from './client'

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
    typeof item.is_demo === 'boolean' &&
    typeof item.has_pdf === 'boolean'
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

/**
 * GET /documents/{id}/file: the document's PDF (the user's own uploads and
 * the samples). The request carries the user's sign-in, so it can't be a
 * plain link; the caller saves the returned file with saveFile().
 */
export async function downloadDocumentPdf(documentId: string): Promise<Blob> {
  let response: Response
  try {
    response = await fetch(apiUrl(`/documents/${encodeURIComponent(documentId)}/file`), {
      headers: { Accept: 'application/pdf', ...(await authHeaders()) },
    })
  } catch {
    throw new ApiError(NETWORK_ERROR_MESSAGE, 0)
  }

  if (!response.ok) {
    let body: unknown
    try {
      body = await response.json()
    } catch {
      body = undefined
    }
    throw new ApiError(
      getErrorDetail(body) ?? `Download failed with status ${response.status}.`,
      response.status,
    )
  }

  const blob = await response.blob()
  if (!response.headers.get('Content-Type')?.startsWith('application/pdf')) {
    throw new ApiError(UNEXPECTED_RESPONSE_MESSAGE, response.status)
  }
  return blob
}
