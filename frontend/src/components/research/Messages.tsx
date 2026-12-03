import { Bot, CircleAlert, FileText, RotateCw, User } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ConversationTurn, DocumentScope } from '../../hooks/useConversation'
import { Button } from '../ui'
import { AnswerText } from './AnswerText'
import { CitationList } from './CitationList'
import { extractSearchTerms } from './highlightTerms'
import { RetrievedSources } from './RetrievedSources'
import { ThinkingIndicator } from './ThinkingIndicator'

/** The round icon shown next to each message. */
function Avatar({ children, tone }: { children: ReactNode; tone: 'user' | 'assistant' }) {
  return (
    <div
      aria-hidden="true"
      className={
        tone === 'user'
          ? 'flex size-8 shrink-0 items-center justify-center rounded-full bg-line text-ink-muted'
          : 'flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white'
      }
    >
      {children}
    </div>
  )
}

export interface UserMessageProps {
  question: string
  /** The document this question was limited to, if any. */
  scope?: DocumentScope
}

/** The user's question, aligned to the right like a chat message. */
export function UserMessage({ question, scope }: UserMessageProps) {
  return (
    <div className="flex justify-end gap-3">
      <div className="flex max-w-[85%] flex-col items-end gap-1 sm:max-w-[75%]">
        <div className="rounded-2xl rounded-tr-sm bg-brand-600 px-4 py-2.5 text-sm text-white">
          <span className="sr-only">You asked: </span>
          {/* pre-wrap keeps the user's line breaks; break-words wraps long URLs. */}
          <p className="break-words whitespace-pre-wrap">{question}</p>
        </div>
        {scope && (
          <p className="flex max-w-full items-center gap-1 text-xs text-ink-subtle">
            <FileText aria-hidden="true" className="size-3 shrink-0" />
            <span className="truncate" title={scope.filename}>
              Searched in: {scope.filename}
            </span>
          </p>
        )}
      </div>
      <Avatar tone="user">
        <User className="size-4" />
      </Avatar>
    </div>
  )
}

export interface AssistantMessageProps {
  turn: ConversationTurn
  onRetry: (turnId: string) => void
}

/** RagTrace's reply: a loading indicator, an error with retry, or the answer with sources. */
export function AssistantMessage({ turn, onRetry }: AssistantMessageProps) {
  const { id, response } = turn
  const terms = extractSearchTerms(turn.question)

  return (
    <div className="flex gap-3">
      <Avatar tone="assistant">
        <Bot className="size-4" />
      </Avatar>

      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-line bg-surface px-4 py-3 shadow-sm">
        <span className="sr-only">RagTrace answered: </span>

        {response.status === 'loading' && <ThinkingIndicator />}

        {response.status === 'error' && (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="flex items-start gap-2 text-sm text-danger-700">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {response.error}
            </p>
            <Button
              variant="secondary"
              size="sm"
              icon={<RotateCw className="size-3.5" />}
              onClick={() => onRetry(id)}
            >
              Try again
            </Button>
          </div>
        )}

        {response.status === 'success' && (
          <div className="flex flex-col gap-4">
            <AnswerText
              turnId={id}
              answer={response.data.answer}
              citedSources={new Set(response.data.citations.map((citation) => citation.source))}
            />
            <CitationList
              turnId={id}
              citations={response.data.citations}
              sources={response.data.sources}
              terms={terms}
            />
            <RetrievedSources
              sources={response.data.sources}
              citations={response.data.citations}
              terms={terms}
            />
          </div>
        )}
      </div>
    </div>
  )
}
