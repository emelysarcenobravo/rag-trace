import { CircleAlert, CircleCheck, FileUp, MessageSquareText } from 'lucide-react'
import { useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { Link } from 'react-router'
import type { UploadState } from '../../hooks/useDocumentUpload'
import { cn } from '../../lib/cn'
import { formatCount } from '../../lib/format'
import { MULTIPLE_FILES_MESSAGE } from '../../api/upload'
import { ROUTES } from '../layout/navigation'
import { Button } from '../ui'

/** A short message per stage for screen readers (not every percent change). */
function announcement(state: UploadState): string {
  switch (state.status) {
    case 'uploading':
      return `Uploading ${state.filename}.`
    case 'processing':
      return `Processing ${state.filename}.`
    case 'success':
      return `${state.result.filename} is ready to search.`
    default:
      // Errors are announced by their role="alert".
      return ''
  }
}

export interface UploadPanelProps {
  state: UploadState
  isBusy: boolean
  /** Called with the chosen or dropped file. */
  onFile: (file: File) => void
  /** Called when a drop can't be uploaded at all (e.g. several files). */
  onReject: (filename: string, error: string) => void
  /** Called when "Ask about this document" is clicked, before going to Ask. */
  onAskAbout: (documentId: string) => void
}

/** The progress bar, the processing notice, or the result of the last upload. */
function UploadStatus({ state, onAskAbout }: Pick<UploadPanelProps, 'state' | 'onAskAbout'>) {
  switch (state.status) {
    case 'idle':
      return null

    case 'uploading':
      return (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-ink-muted">
            Uploading <span className="font-medium text-ink">{state.filename}</span>… {state.percent}%
          </p>
          <div
            role="progressbar"
            aria-label={`Uploading ${state.filename}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={state.percent}
            className="h-1.5 overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full rounded-full bg-brand-600 transition-[width]"
              style={{ width: `${state.percent}%` }}
            />
          </div>
        </div>
      )

    case 'processing':
      return (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-ink-muted">
            Processing <span className="font-medium text-ink">{state.filename}</span>… Extracting
            text and indexing passages. Large files can take a minute.
          </p>
          {/* No aria-valuenow: the server doesn't report processing progress. */}
          <div
            role="progressbar"
            aria-label={`Processing ${state.filename}`}
            className="h-1.5 overflow-hidden rounded-full bg-line"
          >
            <div className="h-full w-1/3 rounded-full bg-brand-600 motion-safe:animate-pulse" />
          </div>
        </div>
      )

    case 'success': {
      const { result } = state
      return (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-success-700/20 bg-success-50 p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-success-700">
            <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              <span className="font-medium">{result.filename}</span> is ready to search:{' '}
              {formatCount(result.page_count, 'page')}, {formatCount(result.chunk_count, 'passage')}.
            </span>
          </p>
          <Link
            to={ROUTES.ask}
            onClick={() => onAskAbout(result.document_id)}
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            <MessageSquareText aria-hidden="true" className="size-4" />
            Ask about this document
          </Link>
        </div>
      )
    }

    case 'error':
      return (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-danger-700/20 bg-danger-50 p-3 text-sm text-danger-700"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p>
            {state.filename && (
              <>
                Couldn't upload <span className="font-medium">{state.filename}</span>.{' '}
              </>
            )}
            {state.error}
          </p>
        </div>
      )
  }
}

/**
 * Choose a PDF with the button, or drag one onto the area. Dragging is a
 * mouse shortcut; the button works with a keyboard and screen readers.
 */
export function UploadPanel({ state, isBusy, onFile, onReject, onAskAbout }: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const [isDragging, setIsDragging] = useState(false)

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Clear the input so choosing the same file again still triggers a change.
    event.target.value = ''
    if (file) onFile(file)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    // Without preventDefault the browser would open the PDF instead of dropping it here.
    event.preventDefault()
    if (!isBusy) setIsDragging(true)
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    // Ignore moves between child elements of the drop area.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setIsDragging(false)
    if (isBusy) return

    const files = [...event.dataTransfer.files]
    if (files.length > 1) onReject('', MULTIPLE_FILES_MESSAGE)
    else if (files.length === 1) onFile(files[0])
  }

  return (
    <div className="flex flex-col gap-3 border-b border-line px-5 py-4">
      <div
        data-testid="upload-dropzone"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors',
          isDragging ? 'border-brand-500 bg-brand-50' : 'border-line-strong bg-canvas',
          isBusy && 'opacity-60',
        )}
      >
        <FileUp aria-hidden="true" className="size-6 text-brand-600" />
        <p className="text-sm text-ink">
          <span className="hidden sm:inline">Drag a PDF here, or </span>
          <span className="sm:hidden">Add a PDF to search it.</span>
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={isBusy}
          aria-describedby={hintId}
        >
          Choose a PDF
        </Button>
        <p id={hintId} className="text-xs text-ink-subtle">
          PDF files up to 10 MB, with selectable text.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleChange}
          disabled={isBusy}
          className="sr-only"
          tabIndex={-1}
          aria-label="PDF file"
        />
      </div>

      <UploadStatus state={state} onAskAbout={onAskAbout} />
      <p aria-live="polite" className="sr-only">
        {announcement(state)}
      </p>
    </div>
  )
}
