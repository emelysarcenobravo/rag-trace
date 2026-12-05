import type { AsyncState } from '../../types/async'
import type { DocumentSummary, SampleDocument } from '../../types/document'
import { Select } from '../ui'

/** The value of the "All documents" option. */
export const ALL_DOCUMENTS = ''

export interface DocumentScopeSelectProps {
  /** All documents from GET /documents; only "completed" ones are offered. */
  documents: AsyncState<DocumentSummary[]>
  /** The selected document id, or ALL_DOCUMENTS. */
  value: string
  onChange: (documentId: string) => void
  disabled?: boolean
  /** Sample credits by filename, so samples are listed by title. */
  samples?: ReadonlyMap<string, SampleDocument>
}

/**
 * Lets the user search all documents or just one. Only documents the backend
 * reports as "completed" are offered, since only those are fully processed.
 */
export function DocumentScopeSelect({
  documents,
  value,
  onChange,
  disabled,
  samples,
}: DocumentScopeSelectProps) {
  const readyDocuments =
    documents.status === 'success'
      ? documents.data.filter((document) => document.status === 'completed')
      : []

  let hint: string | undefined
  if (documents.status === 'loading') hint = 'Loading your documents…'
  if (documents.status === 'error') hint = "Couldn't load your documents, so all of them will be searched."

  return (
    <Select
      label="Search in"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled || documents.status === 'loading'}
      hint={hint}
    >
      <option value={ALL_DOCUMENTS}>All documents</option>
      {readyDocuments.map((document) => (
        <option key={document.id} value={document.id}>
          {document.is_demo && samples?.get(document.filename)
            ? `${samples.get(document.filename)?.title} (sample)`
            : document.filename}
        </option>
      ))}
    </Select>
  )
}
