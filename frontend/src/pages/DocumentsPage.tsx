import { RotateCw, Upload } from 'lucide-react'
import { listDocuments } from '../api/documents'
import { DocumentLibrary } from '../components/documents/DocumentLibrary'
import { PageHeader } from '../components/layout/PageHeader'
import { Button, Card, CardHeader } from '../components/ui'
import { useDocuments } from '../hooks/useDocuments'
import { formatCount } from '../lib/format'

// The Upload button is disabled until browser uploads are built; say why.
const UPLOAD_HINT = 'Uploading from the browser is coming soon.'

export function DocumentsPage() {
  // listDocuments is defined at module level, so it's the same function on every
  // render and useDocuments loads once (plus whenever reload() is called).
  const { state, reload } = useDocuments(listDocuments)

  const description =
    state.status === 'success' && state.data.length > 0
      ? `${formatCount(state.data.length, 'document')} · ${UPLOAD_HINT}`
      : UPLOAD_HINT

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
            <div className="flex gap-2">
              {/* Statuses only change on the server; Refresh fetches the latest ones. */}
              <Button
                variant="secondary"
                icon={<RotateCw className="size-4" />}
                onClick={reload}
                disabled={state.status === 'loading'}
              >
                Refresh
              </Button>
              <Button icon={<Upload className="size-4" />} disabled>
                Upload PDF
              </Button>
            </div>
          }
        />
        <DocumentLibrary state={state} onRetry={reload} />
      </Card>
    </>
  )
}
