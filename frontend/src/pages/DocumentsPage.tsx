import { FlaskConical, RotateCw } from 'lucide-react'
import { useState } from 'react'
import { listDocuments } from '../api/documents'
import { uploadDocument, validatePdfFile } from '../api/upload'
import { DocumentLibrary } from '../components/documents/DocumentLibrary'
import { UploadPanel } from '../components/documents/UploadPanel'
import { PageHeader } from '../components/layout/PageHeader'
import { Button, Card, CardHeader } from '../components/ui'
import { useDocumentUpload } from '../hooks/useDocumentUpload'
import { useDocuments } from '../hooks/useDocuments'
import { useSamples } from '../hooks/useSamples'
import { formatCount } from '../lib/format'
import { useAuth } from '../auth/authContext'
import { useAskSession } from '../state/askSession'

/**
 * Shown instead of the upload area in the demo, which is read-only. Switching
 * to a guest workspace keeps the same session and conversation.
 */
function DemoUploadNotice() {
  const { setWorkspace } = useAuth()
  const [isSwitching, setIsSwitching] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function switchToGuest() {
    setIsSwitching(true)
    setError(null)
    try {
      await setWorkspace('guest')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.')
    } finally {
      setIsSwitching(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 border-b border-line px-5 py-4">
      <div className="flex flex-col items-start gap-3 rounded-lg border border-brand-200 bg-brand-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-sm text-ink">
          <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-600" />
          The demo is read-only. Switch to a guest workspace to upload your own PDFs.
        </p>
        <Button size="sm" onClick={switchToGuest} disabled={isSwitching}>
          {isSwitching ? 'Switching…' : 'Upload your own PDFs'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      )}
    </div>
  )
}

export function DocumentsPage() {
  // listDocuments is defined at module level, so it's the same function on every
  // render and useDocuments loads once (plus whenever reload() is called).
  const { state, reload } = useDocuments(listDocuments)
  // After a successful upload, reload the list so the new document appears
  // with the status the backend reports.
  const upload = useDocumentUpload({
    uploader: uploadDocument,
    validator: validatePdfFile,
    onUploaded: reload,
  })
  const { setSelectedDocumentId } = useAskSession()
  const { state: auth } = useAuth()
  const samples = useSamples()
  const isDemo = auth.status === 'signedIn' && auth.mode === 'demo'

  const description =
    state.status === 'success' && state.data.length > 0
      ? formatCount(state.data.length, 'document')
      : undefined

  return (
    <>
      {/* React moves <title> into the page's <head>: the browser tab's name. */}
      <title>Documents · RagTrace</title>
      <PageHeader
        title="Documents"
        description="Upload PDFs to build the knowledge base your questions are answered from."
      />

      <Card>
        <CardHeader
          title="Your documents"
          description={description}
          action={
            // Statuses only change on the server; Refresh fetches the latest ones.
            <Button
              variant="secondary"
              icon={<RotateCw className="size-4" />}
              onClick={reload}
              disabled={state.status === 'loading'}
            >
              Refresh
            </Button>
          }
        />
        {isDemo ? (
          <DemoUploadNotice />
        ) : (
          <UploadPanel
            state={upload.state}
            isBusy={upload.isBusy}
            onFile={upload.upload}
            onReject={upload.reject}
            // "Ask about this document" pre-selects it in "Search in" on the Ask page.
            onAskAbout={setSelectedDocumentId}
          />
        )}
        <DocumentLibrary state={state} onRetry={reload} samples={samples} />
      </Card>
    </>
  )
}
