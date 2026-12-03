import { FileText, MessageCircleQuestion } from 'lucide-react'
import { Link } from 'react-router'
import { ROUTES } from '../layout/navigation'
import { Card, EmptyState } from '../ui'

const EXAMPLE_QUESTIONS = [
  'Summarize the main points of my documents.',
  'What are the key findings?',
  'What dates or deadlines are mentioned?',
] as const

export interface ConversationEmptyStateProps {
  /** Called with an example question so the page can put it in the question box. */
  onPickExample: (question: string) => void
  /**
   * False when the backend confirmed there are no processed documents. Then
   * there's nothing to search, so we point to the Documents page instead.
   */
  hasReadyDocuments: boolean
}

/** Shown before the first question: what to do, plus clickable example questions. */
export function ConversationEmptyState({ onPickExample, hasReadyDocuments }: ConversationEmptyStateProps) {
  if (!hasReadyDocuments) {
    return (
      <Card>
        <EmptyState
          icon={<FileText className="size-6" />}
          title="No documents to search yet"
          description="Answers come from your uploaded PDFs. Add a document and wait for it to show as Ready, then ask your question here."
          action={
            <Link
              to={ROUTES.documents}
              className="text-sm font-medium text-brand-600 hover:text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
            >
              Go to Documents
            </Link>
          }
        />
      </Card>
    )
  }

  return (
    <Card>
      <EmptyState
        icon={<MessageCircleQuestion className="size-6" />}
        title="Ask anything about your documents"
        description="Answers cite the document and page they came from, so you can check every claim."
        action={
          <ul aria-label="Example questions" className="flex flex-wrap justify-center gap-2">
            {EXAMPLE_QUESTIONS.map((question) => (
              <li key={question}>
                <button
                  type="button"
                  onClick={() => onPickExample(question)}
                  className="rounded-full border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-brand-500 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                >
                  {question}
                </button>
              </li>
            ))}
          </ul>
        }
      />
    </Card>
  )
}
