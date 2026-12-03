import { Info, SquarePen } from 'lucide-react'
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '../components/layout/PageHeader'
import { Conversation } from '../components/research/Conversation'
import { ConversationEmptyState } from '../components/research/ConversationEmptyState'
import { QuestionForm } from '../components/research/QuestionForm'
import { Button } from '../components/ui'
import { useConversation, type QuestionAsker } from '../hooks/useConversation'
import { getMockAsker, parseMockAskScenario } from '../mocks/questions'

export interface AskPageProps {
  /** Lets tests supply their own asker. Defaults to the mock asker for now. */
  asker?: QuestionAsker
}

export function AskPage({ asker }: AskPageProps) {
  // TEMPORARY: mock answers. ?mock=error or ?mock=no-results previews those states.
  // Replaced by a real POST /questions/ask call in the integration milestone.
  const [searchParams] = useSearchParams()
  const mockAsker = getMockAsker(parseMockAskScenario(searchParams.get('mock')))

  const { turns, ask, retry, clear, isAsking } = useConversation(asker ?? mockAsker)
  const [draft, setDraft] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  function handleSubmit(question: string) {
    ask(question)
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

      <p
        role="note"
        className="mb-6 flex items-start gap-2 rounded-lg border border-warning-700/20 bg-warning-50 px-3 py-2 text-xs text-warning-700"
      >
        <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        Preview: answers are sample responses. Asking real questions about your documents is
        coming in a later update.
      </p>

      {turns.length === 0 ? (
        <ConversationEmptyState onPickExample={handlePickExample} />
      ) : (
        <Conversation turns={turns} onRetry={retry} />
      )}

      {/* Sticks to the bottom of the screen so the question box is always in reach. */}
      <div className="sticky bottom-0 -mx-4 mt-6 border-t border-line bg-canvas/95 px-4 pt-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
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
