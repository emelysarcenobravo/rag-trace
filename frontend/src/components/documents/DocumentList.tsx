import type { DocumentSummary } from '../../types/document'
import { DocumentListItem } from './DocumentListItem'

export interface DocumentListProps {
  documents: readonly DocumentSummary[]
}

export function DocumentList({ documents }: DocumentListProps) {
  return (
    <ul aria-label="Documents" className="divide-y divide-line">
      {documents.map((document) => (
        <li key={document.id}>
          <DocumentListItem document={document} />
        </li>
      ))}
    </ul>
  )
}
