/**
 * Processing status of a document. Matches the CHECK constraint on
 * documents.status in backend/app/db/schema.sql.
 */
export type DocumentStatus = 'uploaded' | 'processing' | 'completed' | 'failed'

/**
 * One document from GET /documents.
 * Mirrors DocumentSummary in backend/app/api/routes/documents.py.
 *
 * (Named DocumentSummary rather than Document because TypeScript already has a
 * built-in Document type for the browser's DOM.)
 */
export interface DocumentSummary {
  /** UUID */
  id: string
  filename: string
  status: DocumentStatus
  /** ISO 8601 timestamp, e.g. "2026-12-02T18:22:42.497320Z". Null if not recorded. */
  created_at: string | null
  /** Number of stored text chunks (0 if processing hasn't stored any). */
  chunk_count: number
  /** True for the shared, public-domain sample documents (read-only). */
  is_demo: boolean
  /**
   * True when the PDF itself was kept and can be downloaded: accounts' uploads
   * and the samples. Guests' PDFs aren't kept.
   */
  has_pdf: boolean
}

/**
 * The 201 response from POST /documents/upload.
 * Mirrors the dict returned by upload_document() in
 * backend/app/api/routes/documents.py. The backend processes the PDF during
 * the request, so a successful upload is already "completed".
 */
export interface UploadResult {
  message: string
  /** UUID */
  document_id: string
  filename: string
  page_count: number
  extracted_characters: number
  chunk_count: number
  status: 'completed'
}

/**
 * A sample document's credits and suggested questions, from GET /demo/samples
 * (backend/demo_documents/manifest.json). Matched to documents by filename.
 */
export interface SampleDocument {
  filename: string
  title: string
  author: string
  genre: string
  first_published: string
  source_url: string
  example_questions: string[]
}
