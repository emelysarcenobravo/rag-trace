import { useEffect, useRef } from 'react'
import type { ConversationTurn } from '../../hooks/useConversation'
import { AssistantMessage, UserMessage } from './Messages'

export interface ConversationProps {
  turns: readonly ConversationTurn[]
  onRetry: (turnId: string) => void
}

/**
 * The list of questions and answers.
 * role="log" tells screen readers that new messages are added at the end,
 * and they're announced as they arrive.
 */
export function Conversation({ turns, onRetry }: ConversationProps) {
  const lastTurnRef = useRef<HTMLLIElement>(null)

  // Scroll the newest question into view when one is added (and when coming
  // back to the page). Jump instead of gliding for people who ask their
  // system to reduce motion.
  useEffect(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    // scrollIntoView doesn't exist in the test environment (jsdom), hence "?.".
    lastTurnRef.current?.scrollIntoView?.({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }, [turns.length])

  return (
    <div role="log" aria-label="Conversation">
      <ol className="flex flex-col gap-8">
        {turns.map((turn, index) => (
          <li
            key={turn.id}
            ref={index === turns.length - 1 ? lastTurnRef : undefined}
            className="flex scroll-mt-20 flex-col gap-4"
          >
            <UserMessage question={turn.question} scope={turn.scope} />
            <AssistantMessage turn={turn} onRetry={onRetry} />
          </li>
        ))}
      </ol>
    </div>
  )
}
