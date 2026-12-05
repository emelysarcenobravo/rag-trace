import { FileText } from 'lucide-react'
import type { AsyncState } from '../../types/async'
import type { DocumentSummary, SampleDocument } from '../../types/document'
import { EmptyState, ErrorState } from '../ui'
import { DocumentList } from './DocumentList'
import { DocumentListSkeleton } from './DocumentListSkeleton'

export interface DocumentLibraryProps {
  state: AsyncState<DocumentSummary[]>
  onRetry: () => void
  /** Sample credits by filename, shown for demo documents. */
  samples?: ReadonlyMap<string, SampleDocument>
}

/**
 * Chooses what to show for each state: loading skeleton, error, empty, or list.
 * It only receives data through props and never fetches anything itself, so it
 * works the same with mock data now and real API data later.
 */
export function DocumentLibrary({ state, onRetry, samples }: DocumentLibraryProps) {
  switch (state.status) {
    case 'loading':
      return <DocumentListSkeleton />

    case 'error':
      return (
        <ErrorState title="Couldn't load documents" message={state.error} onRetry={onRetry} />
      )

    case 'success':
      if (state.data.length === 0) {
        return (
          <EmptyState
            icon={<FileText className="size-6" />}
            title="No documents yet"
            description="Upload a PDF to start asking questions about it."
          />
        )
      }
      return <DocumentList documents={state.data} samples={samples} />
  }
}
