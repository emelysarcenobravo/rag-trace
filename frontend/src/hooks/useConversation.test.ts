import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeAnswer } from '../components/research/testData'
import type { AskQuestionResponse } from '../types/question'
import { useConversation, type ConversationTurn, type QuestionAsker } from './useConversation'

/** A promise the test can resolve or reject whenever it wants. */
function deferred() {
  let resolve!: (value: AskQuestionResponse) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<AskQuestionResponse>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useConversation', () => {
  it('starts with no turns', () => {
    const { result } = renderHook(() => useConversation(vi.fn()))

    expect(result.current.turns).toEqual([])
    expect(result.current.isAsking).toBe(false)
  })

  it('adds a loading turn, sends only the trimmed question, then shows the answer', async () => {
    const pending = deferred()
    const asker = vi.fn<QuestionAsker>(() => pending.promise)
    const { result } = renderHook(() => useConversation(asker))

    act(() => result.current.ask('  What is RAG?  '))

    expect(asker).toHaveBeenCalledWith({ question: 'What is RAG?' })
    expect(result.current.turns).toEqual([
      { id: 'turn-1', question: 'What is RAG?', response: { status: 'loading' } },
    ])
    expect(result.current.isAsking).toBe(true)

    const answer = makeAnswer()
    await act(async () => pending.resolve(answer))

    expect(result.current.turns[0].response).toEqual({ status: 'success', data: answer })
    expect(result.current.isAsking).toBe(false)
  })

  it('ignores blank questions', () => {
    const asker = vi.fn<QuestionAsker>()
    const { result } = renderHook(() => useConversation(asker))

    act(() => result.current.ask('   '))

    expect(asker).not.toHaveBeenCalled()
    expect(result.current.turns).toEqual([])
  })

  it('stores the error message when asking fails', async () => {
    const asker: QuestionAsker = () => Promise.reject(new Error('Unable to generate an answer.'))
    const { result } = renderHook(() => useConversation(asker))

    act(() => result.current.ask('Why?'))

    await waitFor(() =>
      expect(result.current.turns[0].response).toEqual({
        status: 'error',
        error: 'Unable to generate an answer.',
      }),
    )
  })

  it('uses a fallback message for errors that are not Error objects', async () => {
    const asker: QuestionAsker = () => Promise.reject('boom')
    const { result } = renderHook(() => useConversation(asker))

    act(() => result.current.ask('Why?'))

    await waitFor(() =>
      expect(result.current.turns[0].response).toEqual({
        status: 'error',
        error: 'Something went wrong while answering your question.',
      }),
    )
  })

  it('retry() asks the same question again for that turn', async () => {
    const answer = makeAnswer()
    const asker = vi
      .fn<QuestionAsker>()
      .mockRejectedValueOnce(new Error('Temporary failure.'))
      .mockResolvedValueOnce(answer)
    const { result } = renderHook(() => useConversation(asker))

    act(() => result.current.ask('Why?'))
    await waitFor(() => expect(result.current.turns[0].response.status).toBe('error'))

    act(() => result.current.retry('turn-1'))
    expect(result.current.turns[0].response).toEqual({ status: 'loading' })

    await waitFor(() =>
      expect(result.current.turns[0].response).toEqual({ status: 'success', data: answer }),
    )
    expect(asker).toHaveBeenNthCalledWith(2, { question: 'Why?' })
  })

  it('sends document_id and stores the scope when a document is chosen', async () => {
    const asker = vi.fn<QuestionAsker>(() => Promise.resolve(makeAnswer()))
    const { result } = renderHook(() => useConversation(asker))
    const scope = { documentId: 'doc-1', filename: 'report.pdf' }

    act(() => result.current.ask('Why?', scope))

    expect(asker).toHaveBeenCalledWith({ question: 'Why?', document_id: 'doc-1' })
    expect(result.current.turns[0].scope).toEqual(scope)
    await waitFor(() => expect(result.current.isAsking).toBe(false))
  })

  it('retry() keeps the original document scope', async () => {
    const asker = vi
      .fn<QuestionAsker>()
      .mockRejectedValueOnce(new Error('Temporary failure.'))
      .mockResolvedValueOnce(makeAnswer())
    const { result } = renderHook(() => useConversation(asker))

    act(() => result.current.ask('Why?', { documentId: 'doc-1', filename: 'report.pdf' }))
    await waitFor(() => expect(result.current.turns[0].response.status).toBe('error'))
    act(() => result.current.retry('turn-1'))

    expect(asker).toHaveBeenNthCalledWith(2, { question: 'Why?', document_id: 'doc-1' })
    await waitFor(() => expect(result.current.isAsking).toBe(false))
  })

  it('keeps each turn separate when there are several questions', async () => {
    const asker = vi.fn<QuestionAsker>(({ question }) =>
      Promise.resolve(makeAnswer({ answer: `Answer to ${question}` })),
    )
    const { result } = renderHook(() => useConversation(asker))

    act(() => result.current.ask('first'))
    act(() => result.current.ask('second'))

    await waitFor(() => expect(result.current.isAsking).toBe(false))
    expect(result.current.turns.map((turn) => turn.id)).toEqual(['turn-1', 'turn-2'])
    expect(
      result.current.turns.map((turn) =>
        turn.response.status === 'success' ? turn.response.data.answer : null,
      ),
    ).toEqual(['Answer to first', 'Answer to second'])
  })

  it('clear() removes all turns, and late answers for cleared turns are ignored', async () => {
    const pending = deferred()
    const { result } = renderHook(() => useConversation(() => pending.promise))

    act(() => result.current.ask('Why?'))
    act(() => result.current.clear())
    await act(async () => pending.resolve(makeAnswer()))

    expect(result.current.turns).toEqual([])
  })

  it('starts from restored turns and gives new questions ids after them', async () => {
    const restored = [
      { id: 'turn-4', question: 'Earlier?', response: { status: 'success', data: makeAnswer() } },
    ] satisfies ConversationTurn[]
    const asker = vi.fn<QuestionAsker>(() => Promise.resolve(makeAnswer()))
    const { result } = renderHook(() => useConversation(asker, restored))

    expect(result.current.turns).toEqual(restored)

    act(() => result.current.ask('Later?'))

    expect(result.current.turns.map((turn) => turn.id)).toEqual(['turn-4', 'turn-5'])
    await waitFor(() => expect(result.current.isAsking).toBe(false))
  })
})
