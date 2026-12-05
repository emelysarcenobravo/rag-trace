import { useCallback, useRef, useState } from 'react'
import type { AsyncState } from '../types/async'
import type { AskQuestionRequest, AskQuestionResponse } from '../types/question'

/** Any function that answers a question (askQuestion in the app; fakes in tests). */
export type QuestionAsker = (request: AskQuestionRequest) => Promise<AskQuestionResponse>

/** Limits a question to one document. */
export interface DocumentScope {
  documentId: string
  /** Shown next to the question, e.g. "Searched in: report.pdf". */
  filename: string
}

/** One question and the state of its answer. */
export interface ConversationTurn {
  id: string
  question: string
  /** The document searched, or undefined for all documents. */
  scope?: DocumentScope
  response: AsyncState<AskQuestionResponse>
}

const FALLBACK_ERROR_MESSAGE = 'Something went wrong while answering your question.'

/** The number after the highest "turn-N" id, so new ids never repeat old ones. */
function nextTurnNumber(turns: readonly ConversationTurn[]): number {
  const numbers = turns.map((turn) => Number(turn.id.replace('turn-', ''))).filter(Number.isInteger)
  return numbers.length > 0 ? Math.max(...numbers) + 1 : 1
}

/**
 * Keeps the list of questions and answers shown on the Ask page.
 *
 * Each question is sent on its own: the backend doesn't receive earlier turns,
 * so this is a list of independent questions displayed as a conversation.
 *
 * Pass a stable `asker` (defined outside the component, or memoized).
 * `initialTurns` restores a saved conversation (see AskSessionProvider).
 */
export function useConversation(asker: QuestionAsker, initialTurns: ConversationTurn[] = []) {
  const [turns, setTurns] = useState<ConversationTurn[]>(initialTurns)
  // New ids continue after the restored ones, so they never collide.
  const nextId = useRef(nextTurnNumber(initialTurns))

  /** Replaces the response of one turn. Does nothing if the turn was cleared. */
  const setResponse = useCallback(
    (id: string, response: ConversationTurn['response']) => {
      setTurns((current) =>
        current.map((turn) => (turn.id === id ? { ...turn, response } : turn)),
      )
    },
    [],
  )

  const sendQuestion = useCallback(
    (id: string, question: string, scope?: DocumentScope) => {
      const request: AskQuestionRequest = scope
        ? { question, document_id: scope.documentId }
        : { question }

      asker(request).then(
        (data) => setResponse(id, { status: 'success', data }),
        (error: unknown) =>
          setResponse(id, {
            status: 'error',
            error: error instanceof Error ? error.message : FALLBACK_ERROR_MESSAGE,
          }),
      )
    },
    [asker, setResponse],
  )

  const ask = useCallback(
    (question: string, scope?: DocumentScope) => {
      const trimmed = question.trim()
      if (!trimmed) return

      const id = `turn-${nextId.current++}`
      setTurns((current) => [
        ...current,
        { id, question: trimmed, scope, response: { status: 'loading' } },
      ])
      sendQuestion(id, trimmed, scope)
    },
    [sendQuestion],
  )

  const retry = useCallback(
    (id: string) => {
      const turn = turns.find((candidate) => candidate.id === id)
      if (!turn) return

      setResponse(id, { status: 'loading' })
      // Retry with the same document scope as the original question.
      sendQuestion(id, turn.question, turn.scope)
    },
    [turns, setResponse, sendQuestion],
  )

  const clear = useCallback(() => setTurns([]), [])

  const isAsking = turns.some((turn) => turn.response.status === 'loading')

  return { turns, ask, retry, clear, isAsking }
}
