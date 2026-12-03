import type { DocumentStatus } from '../../types/document'
import { Badge, type BadgeTone } from '../ui'

/** User-facing label and color for each backend status. */
const STATUS_DISPLAY: Record<DocumentStatus, { label: string; tone: BadgeTone }> = {
  uploaded: { label: 'Uploaded', tone: 'neutral' },
  processing: { label: 'Processing', tone: 'warning' },
  completed: { label: 'Ready', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
}

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const { label, tone } = STATUS_DISPLAY[status]
  return <Badge tone={tone}>{label}</Badge>
}
