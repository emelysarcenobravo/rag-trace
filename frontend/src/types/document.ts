/**
 * Processing status of a document. Matches the CHECK constraint on
 * documents.status in backend/app/db/schema.sql.
 */
export type DocumentStatus = 'uploaded' | 'processing' | 'completed' | 'failed'

/**
 * One document as shown in the library.
 *
 * Field names use snake_case to match the backend's JSON. The backend does not
 * yet have an endpoint that lists documents; this is the shape the UI expects
 * and will be confirmed when that endpoint is built.
 *
 * (Named DocumentSummary rather than Document because TypeScript already has a
 * built-in Document type for the browser's DOM.)
 */
export interface DocumentSummary {
  id: string
  filename: string
  status: DocumentStatus
  /** ISO 8601 timestamp, e.g. "2026-11-28T14:30:00Z". */
  created_at: string
  /** Null until processing finishes (or if it failed). */
  page_count: number | null
  /** Null until processing finishes (or if it failed). */
  chunk_count: number | null
}
