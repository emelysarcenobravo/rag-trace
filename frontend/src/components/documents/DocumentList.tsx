import type { DocumentSummary, SampleDocument } from '../../types/document'
import { DocumentListItem } from './DocumentListItem'

export interface DocumentListProps {
  documents: readonly DocumentSummary[]
  /** Sample credits by filename, shown for demo documents. */
  samples?: ReadonlyMap<string, SampleDocument>
}

export function DocumentList({ documents, samples }: DocumentListProps) {
  return (
    <ul aria-label="Documents" className="divide-y divide-line">
      {documents.map((document) => (
        <li key={document.id}>
          <DocumentListItem
            document={document}
            sample={document.is_demo ? samples?.get(document.filename) : undefined}
          />
        </li>
      ))}
    </ul>
  )
}
