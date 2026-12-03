import { SquarePen } from 'lucide-react'
import { useRef, useState } from 'react'
import { listDocuments } from '../api/documents'
import { askQuestion } from '../api/questions'
import { PageHeader } from '../components/layout/PageHeader'
import { Conversation } from '../components/research/Conversation'
import { ConversationEmptyState } from '../components/research/ConversationEmptyState'
import { ALL_DOCUMENTS, DocumentScopeSelect } from '../components/research/DocumentScopeSelect'
import { QuestionForm } from '../components/research/QuestionForm'
import { Button } from '../components/ui'
import { useConversation, type DocumentScope } from '../hooks/useConversation'
import { useDocuments } from '../hooks/useDocuments'

export function AskPage() {
  // Both functions are defined at module level, so the hooks get stable references.
  const { turns, ask, retry, clear, isAsking } = useConversation(askQuestion)
  const { state: documents } = useDocuments(listDocuments)

  const [draft, setDraft] = useState('')
  const [selectedDocumentId, setSelectedDocumentId] = useState(ALL_DOCUMENTS)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const readyDocuments =
    documents.status === 'success'
      ? documents.data.filter((document) => document.status === 'completed')
      : []

  // Only claim "no documents" when the backend has actually confirmed it.
  const hasReadyDocuments = documents.status !== 'success' || readyDocuments.length > 0

  function handleSubmit(question: string) {
    const selected = readyDocuments.find((document) => document.id === selectedDocumentId)
    const scope: DocumentScope | undefined = selected
      ? { documentId: selected.id, filename: selected.filename }
      : undefined

    ask(question, scope)
    setDraft('')
  }

  function handlePickExample(question: string) {
    setDraft(question)
    textareaRef.current?.focus()
  }

  function handleNewConversation() {
    clear()
    textareaRef.current?.focus()
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader
          title="Ask your documents"
          description="Get answers grounded in your uploaded PDFs, with the source of every claim."
        />
        {turns.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            icon={<SquarePen className="size-4" />}
            onClick={handleNewConversation}
            className="mb-4 self-start sm:mb-0"
          >
            New conversation
          </Button>
        )}
      </div>

      {turns.length === 0 ? (
        <ConversationEmptyState
          onPickExample={handlePickExample}
          hasReadyDocuments={hasReadyDocuments}
        />
      ) : (
        <Conversation turns={turns} onRetry={retry} />
      )}

      {/* Sticks to the bottom of the screen so the question box is always in reach. */}
      <div className="sticky bottom-0 -mx-4 mt-6 flex flex-col gap-3 border-t border-line bg-canvas/95 px-4 pt-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="sm:max-w-xs">
          <DocumentScopeSelect
            documents={documents}
            value={selectedDocumentId}
            onChange={setSelectedDocumentId}
            disabled={isAsking}
          />
        </div>
        <QuestionForm
          value={draft}
          onChange={setDraft}
          onSubmit={handleSubmit}
          isAsking={isAsking}
          textareaRef={textareaRef}
        />
      </div>
    </div>
  )
}
