import { Download } from 'lucide-react'
import { useState } from 'react'
import { downloadDocumentPdf } from '../../api/documents'
import { ApiError } from '../../api/client'
import { saveFile } from '../../lib/saveFile'
import { Button } from '../ui'

export interface DownloadPdfButtonProps {
  documentId: string
  filename: string
}

const FALLBACK_MESSAGE = "Couldn't download the PDF. Please try again."

/** Downloads a document's PDF and saves it under its original filename. */
export function DownloadPdfButton({ documentId, filename }: DownloadPdfButtonProps) {
  const [isDownloading, setIsDownloading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleClick() {
    setIsDownloading(true)
    setError(null)
    try {
      saveFile(await downloadDocumentPdf(documentId), filename)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : FALLBACK_MESSAGE)
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <div className="mt-2">
      <Button
        variant="secondary"
        size="sm"
        icon={<Download className="size-4" />}
        onClick={handleClick}
        disabled={isDownloading}
        // Every row has this button, so screen readers also hear which file.
        // The name starts with the visible text, so voice control ("click
        // Download PDF") still works.
        aria-label={`${isDownloading ? 'Downloading' : 'Download PDF of'} ${filename}`}
      >
        {isDownloading ? 'Downloading…' : 'Download PDF'}
      </Button>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-danger-700">
          {error}
        </p>
      )}
    </div>
  )
}
