import { Upload } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { DocumentLibrary } from '../components/documents/DocumentLibrary'
import { PageHeader } from '../components/layout/PageHeader'
import { Button, Card, CardHeader } from '../components/ui'
import { useDocuments } from '../hooks/useDocuments'
import { formatCount } from '../lib/format'
import { getMockDocumentsLoader, parseMockScenario } from '../mocks/documents'

const UPLOAD_HINT = 'PDF files up to 10 MB.'

export function DocumentsPage() {
  // TEMPORARY: ?mock=empty|loading|error previews each state with mock data.
  // Replaced by a real API loader in the integration milestone.
  const [searchParams] = useSearchParams()
  const loader = getMockDocumentsLoader(parseMockScenario(searchParams.get('mock')))

  const { state, reload } = useDocuments(loader)

  const description =
    state.status === 'success' && state.data.length > 0
      ? `${formatCount(state.data.length, 'document')} · ${UPLOAD_HINT}`
      : UPLOAD_HINT

  return (
    <>
      <PageHeader
        title="Documents"
        description="Upload PDFs to build the knowledge base your questions are answered from."
      />

      <Card>
        <CardHeader
          title="Your documents"
          description={description}
          action={
            <Button icon={<Upload className="size-4" />} disabled>
              Upload PDF
            </Button>
          }
        />
        <DocumentLibrary state={state} onRetry={reload} />
      </Card>
    </>
  )
}
