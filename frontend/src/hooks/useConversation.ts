import { useCallback, useRef, useState } from 'react'
import type { AsyncState } from '../types/async'
import type { AskQuestionRequest, AskQuestionResponse } from '../types/question'

/** Any function that answers a question: mock responses today, the backend later. */
export type QuestionAsker = (request: AskQuestionRequest) => Promise<AskQuestionResponse>

/** One question and the state of its answer. */
export interface ConversationTurn {
  id: string
  question: string
  response: AsyncState<AskQuestionResponse>
}

const FALLBACK_ERROR_MESSAGE = 'Something went wrong while answering your question.'

/**
 * Keeps the list of questions and answers shown on the Ask page.
 *
 * Each question is sent on its own: the backend doesn't receive earlier turns,
 * so this is a list of independent questions displayed as a conversation.
 *
 * Pass a stable `asker` (defined outside the component, or memoized).
 */
export function useConversation(asker: QuestionAsker) {
  const [turns, setTurns] = useState<ConversationTurn[]>([])
  const nextId = useRef(1)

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
    (id: string, question: string) => {
      asker({ question }).then(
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
    (question: string) => {
      const trimmed = question.trim()
      if (!trimmed) return

      const id = `turn-${nextId.current++}`
      setTurns((current) => [...current, { id, question: trimmed, response: { status: 'loading' } }])
      sendQuestion(id, trimmed)
    },
    [sendQuestion],
  )

  const retry = useCallback(
    (id: string) => {
      const turn = turns.find((candidate) => candidate.id === id)
      if (!turn) return

      setResponse(id, { status: 'loading' })
      sendQuestion(id, turn.question)
    },
    [turns, setResponse, sendQuestion],
  )

  const clear = useCallback(() => setTurns([]), [])

  const isAsking = turns.some((turn) => turn.response.status === 'loading')

  return { turns, ask, retry, clear, isAsking }
}
