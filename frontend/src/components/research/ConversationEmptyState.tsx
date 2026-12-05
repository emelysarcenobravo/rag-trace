import { FileText, MessageCircleQuestion } from 'lucide-react'
import { Link } from 'react-router'
import { ROUTES } from '../layout/navigation'
import { Card, EmptyState } from '../ui'

const EXAMPLE_QUESTIONS = [
  'Summarize the main points of my documents.',
  'What are the key findings?',
  'What dates or deadlines are mentioned?',
] as const

/** An example question about one sample document. */
export interface SampleQuestion {
  question: string
  documentId: string
  /** The sample's title, shown next to the question. */
  title: string
}

export interface ConversationEmptyStateProps {
  /**
   * Called with an example question so the page can put it in the question
   * box; sample questions also pass their document so it can be selected.
   */
  onPickExample: (question: string, documentId?: string) => void
  /** Questions about the sample documents; replaces the generic examples when present. */
  sampleQuestions?: readonly SampleQuestion[]
  /**
   * False when the backend confirmed there are no processed documents. Then
   * there's nothing to search, so we point to the Documents page instead.
   */
  hasReadyDocuments: boolean
}

/** Shown before the first question: what to do, plus clickable example questions. */
export function ConversationEmptyState({
  onPickExample,
  hasReadyDocuments,
  sampleQuestions = [],
}: ConversationEmptyStateProps) {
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
          sampleQuestions.length > 0 ? (
            <div className="flex flex-col items-center gap-2">
              <p className="text-xs font-medium text-ink-subtle">Try a question about a sample document:</p>
              <ul aria-label="Example questions" className="flex flex-col items-stretch gap-2 sm:items-center">
                {sampleQuestions.map(({ question, documentId, title }) => (
                  <li key={`${documentId}-${question}`}>
                    <button
                      type="button"
                      onClick={() => onPickExample(question, documentId)}
                      className="w-full rounded-full border border-line-strong bg-surface px-3 py-1.5 text-left text-xs font-medium text-ink-muted transition-colors hover:border-brand-500 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:w-auto sm:text-center"
                    >
                      {question} <span className="font-normal text-ink-subtle">· {title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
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
          )
        }
      />
    </Card>
  )
}
