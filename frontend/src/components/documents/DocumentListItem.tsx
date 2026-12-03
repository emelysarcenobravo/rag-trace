import { FileText } from 'lucide-react'
import { formatCount, formatDate } from '../../lib/format'
import type { DocumentSummary } from '../../types/document'
import { DocumentStatusBadge } from './DocumentStatusBadge'

export interface DocumentListItemProps {
  document: DocumentSummary
}

/** One document row: icon, filename, status, and metadata. */
export function DocumentListItem({ document }: DocumentListItemProps) {
  const { filename, status, created_at, page_count, chunk_count } = document

  return (
    <article className="flex items-start gap-3 px-5 py-4">
      <div
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600"
      >
        <FileText className="size-5" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          {/* min-w-0 + truncate shortens long names with "…"; title shows the full name on hover. */}
          <h3 className="w-full min-w-0 truncate text-sm font-medium text-ink" title={filename}>
            {filename}
          </h3>
          <DocumentStatusBadge status={status} />
        </div>

        {/* A description list (<dl>) pairs each label with its value for screen readers. */}
        <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-subtle">
          <div className="flex gap-1">
            <dt>Uploaded</dt>
            <dd>
              <time dateTime={created_at}>{formatDate(created_at)}</time>
            </dd>
          </div>
          {page_count !== null && (
            <div>
              <dt className="sr-only">Pages</dt>
              <dd>{formatCount(page_count, 'page')}</dd>
            </div>
          )}
          {chunk_count !== null && (
            <div>
              <dt className="sr-only">Chunks</dt>
              <dd>{formatCount(chunk_count, 'chunk')}</dd>
            </div>
          )}
        </dl>

        {status === 'failed' && (
          <p className="mt-1.5 text-xs text-danger-700">
            Processing failed. Try uploading this file again.
          </p>
        )}
      </div>
    </article>
  )
}
