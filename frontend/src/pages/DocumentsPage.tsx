import { FileText, Upload } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { Button, Card, CardHeader, EmptyState } from '../components/ui'

/**
 * Layout placeholder for the document library.
 * Not connected to the backend yet; uploading comes in a later milestone.
 */
export function DocumentsPage() {
  return (
    <>
      <PageHeader
        title="Documents"
        description="Upload PDFs to build the knowledge base your questions are answered from."
      />

      <Card>
        <CardHeader
          title="Your documents"
          description="PDF files up to 10 MB."
          action={
            <Button icon={<Upload className="size-4" />} disabled>
              Upload PDF
            </Button>
          }
        />
        <EmptyState
          icon={<FileText className="size-6" />}
          title="No documents yet"
          description="Uploaded documents will appear here once uploading is available."
        />
      </Card>
    </>
  )
}
