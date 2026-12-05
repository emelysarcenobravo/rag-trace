import { RotateCw } from 'lucide-react'
import { listDocuments } from '../api/documents'
import { uploadDocument, validatePdfFile } from '../api/upload'
import { DocumentLibrary } from '../components/documents/DocumentLibrary'
import { UploadPanel } from '../components/documents/UploadPanel'
import { PageHeader } from '../components/layout/PageHeader'
import { Button, Card, CardHeader } from '../components/ui'
import { useDocumentUpload } from '../hooks/useDocumentUpload'
import { useDocuments } from '../hooks/useDocuments'
import { formatCount } from '../lib/format'
import { useAskSession } from '../state/askSession'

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
        <UploadPanel
          state={upload.state}
          isBusy={upload.isBusy}
          onFile={upload.upload}
          onReject={upload.reject}
          // "Ask about this document" pre-selects it in "Search in" on the Ask page.
          onAskAbout={setSelectedDocumentId}
        />
        <DocumentLibrary state={state} onRetry={reload} />
      </Card>
    </>
  )
}
