import { SquarePen } from 'lucide-react'
import { useRef } from 'react'
import { listDocuments } from '../api/documents'
import { PageHeader } from '../components/layout/PageHeader'
import { Conversation } from '../components/research/Conversation'
import {
  ConversationEmptyState,
  type SampleQuestion,
} from '../components/research/ConversationEmptyState'
import { DocumentScopeSelect } from '../components/research/DocumentScopeSelect'
import { QuestionForm } from '../components/research/QuestionForm'
import { Button } from '../components/ui'
import type { DocumentScope } from '../hooks/useConversation'
import { useDocuments } from '../hooks/useDocuments'
import { useSamples } from '../hooks/useSamples'
import { useAskSession } from '../state/askSession'

export function AskPage() {
  // The conversation, draft, and "Search in" choice live above the pages
  // (AskSessionProvider), so they're still here after visiting another page.
  const { conversation, draft, setDraft, selectedDocumentId, setSelectedDocumentId } =
    useAskSession()
  const { turns, ask, retry, clear, isAsking } = conversation
  // Reloaded on every visit, so newly processed documents appear.
  // listDocuments is defined at module level, so it's a stable reference.
  const { state: documents } = useDocuments(listDocuments)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const readyDocuments =
    documents.status === 'success'
      ? documents.data.filter((document) => document.status === 'completed')
      : []

  const samples = useSamples()
  // Example questions about the sample documents the user can search.
  const sampleQuestions: SampleQuestion[] = readyDocuments.flatMap((document) => {
    const sample = document.is_demo ? samples.get(document.filename) : undefined
    return sample
      ? sample.example_questions.map((question) => ({
          question,
          documentId: document.id,
          title: sample.title,
        }))
      : []
  })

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

  function handlePickExample(question: string, documentId?: string) {
    setDraft(question)
    // A sample question searches the sample it's about.
    if (documentId) setSelectedDocumentId(documentId)
    textareaRef.current?.focus()
  }

  function handleNewConversation() {
    clear()
    textareaRef.current?.focus()
  }

  return (
    <div className="flex flex-col">
      {/* React moves <title> into the page's <head>: the browser tab's name. */}
      <title>Ask · RagTrace</title>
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
          sampleQuestions={sampleQuestions}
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
            samples={samples}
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
