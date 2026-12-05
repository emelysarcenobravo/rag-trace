import type { UploadResult } from '../../types/document'

export function makeUploadResult(overrides: Partial<UploadResult> = {}): UploadResult {
  return {
    message: 'Document uploaded and processed successfully.',
    document_id: 'doc-new',
    filename: 'report.pdf',
    page_count: 12,
    extracted_characters: 34567,
    chunk_count: 30,
    status: 'completed',
    ...overrides,
  }
}
