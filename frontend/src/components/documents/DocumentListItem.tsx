import { FileText } from 'lucide-react'
import { cn } from '../../lib/cn'
import { formatCount, formatDate } from '../../lib/format'
import type { DocumentStatus, DocumentSummary } from '../../types/document'
import { DocumentStatusBadge } from './DocumentStatusBadge'

export interface DocumentListItemProps {
  document: DocumentSummary
}

/**
 * Extra explanation for statuses other than "completed". Each message only
 * restates what the backend's status means; it doesn't predict what happens next.
 */
const STATUS_NOTES: Partial<Record<DocumentStatus, { text: string; isError: boolean }>> = {
  uploaded: { text: "This file hasn't been processed.", isError: false },
  processing: { text: "Processing hasn't finished.", isError: false },
  failed: { text: 'Processing failed. Try uploading this file again.', isError: true },
}

/** One document row: icon, filename, status, and metadata. */
export function DocumentListItem({ document }: DocumentListItemProps) {
  const { filename, status, created_at, chunk_count } = document
  const note = STATUS_NOTES[status]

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
          {created_at !== null && (
            <div className="flex gap-1">
              <dt>Uploaded</dt>
              <dd>
                <time dateTime={created_at}>{formatDate(created_at)}</time>
              </dd>
            </div>
          )}
          {/* Chunk counts are only meaningful once the backend reports processing complete. */}
          {status === 'completed' && (
            <div>
              <dt className="sr-only">Chunks</dt>
              <dd>{formatCount(chunk_count, 'chunk')}</dd>
            </div>
          )}
        </dl>

        {note && (
          <p className={cn('mt-1.5 text-xs', note.isError ? 'text-danger-700' : 'text-ink-muted')}>
            {note.text}
          </p>
        )}
      </div>
    </article>
  )
}
