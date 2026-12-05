import { describe, expect, it, vi } from 'vitest'
import { makeAnswer } from '../components/research/testData'
import type { ConversationTurn } from '../hooks/useConversation'
import {
  ASK_SESSION_STORAGE_KEY,
  askSessionStorageKey,
  clearSavedAskSessions,
  INTERRUPTED_ANSWER_MESSAGE,
  loadAskSession,
  saveAskSession,
  type SavedAskSession,
} from './askSession'

const ANSWERED: ConversationTurn = {
  id: 'turn-1',
  question: 'How did revenue change?',
  scope: { documentId: 'doc-1', filename: 'report.pdf' },
  response: { status: 'success', data: makeAnswer() },
}

function sessionWith(turns: ConversationTurn[]): SavedAskSession {
  return { turns, draft: 'Unsent question', selectedDocumentId: 'doc-1' }
}

function storageWith(value: unknown): Storage {
  window.sessionStorage.setItem(ASK_SESSION_STORAGE_KEY, JSON.stringify(value))
  return window.sessionStorage
}

describe('saveAskSession and loadAskSession', () => {
  it('restores exactly what was saved', () => {
    const session = sessionWith([
      ANSWERED,
      { id: 'turn-2', question: 'Why?', response: { status: 'error', error: 'Server down.' } },
    ])

    saveAskSession(window.sessionStorage, session)

    expect(loadAskSession(window.sessionStorage)).toEqual(session)
  })

  it('starts empty when nothing was saved or storage is unavailable', () => {
    const empty = { turns: [], draft: '', selectedDocumentId: '' }

    expect(loadAskSession(window.sessionStorage)).toEqual(empty)
    expect(loadAskSession(undefined)).toEqual(empty)
  })

  it('turns an answer that was still loading into an error with Try again', () => {
    const storage = storageWith(
      sessionWith([{ id: 'turn-1', question: 'Why?', response: { status: 'loading' } }]),
    )

    expect(loadAskSession(storage).turns[0].response).toEqual({
      status: 'error',
      error: INTERRUPTED_ANSWER_MESSAGE,
    })
  })
})

describe('loadAskSession with bad saved data', () => {
  it.each([
    ['text that is not JSON', '{not json'],
    ['a missing turns list', JSON.stringify({ draft: '', selectedDocumentId: '' })],
    [
      'an answer in the wrong format',
      JSON.stringify(
        sessionWith([{ ...ANSWERED, response: { status: 'success', data: { answer: 'Hi' } } } as never]),
      ),
    ],
    [
      'an unknown response status',
      JSON.stringify(sessionWith([{ ...ANSWERED, response: { status: 'done' } } as never])),
    ],
    [
      'a scope without a filename',
      JSON.stringify(sessionWith([{ ...ANSWERED, scope: { documentId: 'doc-1' } } as never])),
    ],
  ])('discards %s and starts empty', (_label, raw) => {
    window.sessionStorage.setItem(ASK_SESSION_STORAGE_KEY, raw)

    expect(loadAskSession(window.sessionStorage).turns).toEqual([])
  })
})

describe('saveAskSession when storage fails', () => {
  it('does not throw (e.g. storage is full)', () => {
    const fullStorage = {
      setItem: vi.fn(() => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      }),
    } as unknown as Storage

    expect(() => saveAskSession(fullStorage, sessionWith([ANSWERED]))).not.toThrow()
  })
})

describe('per-user saved conversations', () => {
  it('keeps each user\'s conversation under its own key', () => {
    saveAskSession(window.sessionStorage, sessionWith([ANSWERED]), askSessionStorageKey('user-a'))

    expect(loadAskSession(window.sessionStorage, askSessionStorageKey('user-a')).turns).toHaveLength(1)
    expect(loadAskSession(window.sessionStorage, askSessionStorageKey('user-b')).turns).toEqual([])
  })

  it('clearSavedAskSessions removes every saved conversation and nothing else', () => {
    saveAskSession(window.sessionStorage, sessionWith([ANSWERED]), askSessionStorageKey('user-a'))
    saveAskSession(window.sessionStorage, sessionWith([ANSWERED]), askSessionStorageKey('user-b'))
    window.sessionStorage.setItem('unrelated', 'keep me')

    clearSavedAskSessions(window.sessionStorage)

    expect(window.sessionStorage.length).toBe(1)
    expect(window.sessionStorage.getItem('unrelated')).toBe('keep me')
  })
})
