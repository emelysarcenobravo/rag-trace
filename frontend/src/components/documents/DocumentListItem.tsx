import { ExternalLink, FileText } from 'lucide-react'
import { cn } from '../../lib/cn'
import { formatCount, formatDate } from '../../lib/format'
import type { DocumentStatus, DocumentSummary, SampleDocument } from '../../types/document'
import { Badge } from '../ui'
import { DocumentStatusBadge } from './DocumentStatusBadge'
import { DownloadPdfButton } from './DownloadPdfButton'

export interface DocumentListItemProps {
  document: DocumentSummary
  /** Credits for a sample (demo) document, when known. */
  sample?: SampleDocument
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
export function DocumentListItem({ document, sample }: DocumentListItemProps) {
  const { id, filename, status, created_at, chunk_count, is_demo, has_pdf } = document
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
          <div className="flex shrink-0 items-center gap-1.5">
            {is_demo && <Badge tone="brand">Sample</Badge>}
            <DocumentStatusBadge status={status} />
          </div>
        </div>

        {sample && (
          <p className="mt-1 text-xs text-ink-muted">
            <span className="font-medium text-ink">{sample.title}</span> by {sample.author} ·{' '}
            {sample.genre} · Public domain ·{' '}
            <a
              href={sample.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 font-medium text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-brand-500"
            >
              Source
              <ExternalLink aria-hidden="true" className="size-3" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        )}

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

        {/* Guests' PDFs aren't kept, so only accounts' uploads and samples can be downloaded. */}
        {has_pdf && <DownloadPdfButton documentId={id} filename={filename} />}
      </div>
    </article>
  )
}
