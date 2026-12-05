import { createContext, useContext } from 'react'
import { parseAskResponse } from '../api/questions'
import { ALL_DOCUMENTS } from '../components/research/DocumentScopeSelect'
import type { ConversationTurn, DocumentScope, useConversation } from '../hooks/useConversation'

/**
 * Everything on the Ask page that should survive switching pages: the
 * conversation, the unsent question, and the "Search in" choice.
 */
export interface AskSession {
  conversation: ReturnType<typeof useConversation>
  draft: string
  setDraft: (draft: string) => void
  selectedDocumentId: string
  setSelectedDocumentId: (documentId: string) => void
}

export const AskSessionContext = createContext<AskSession | null>(null)

/** Reads the Ask session. Must be used inside <AskSessionProvider>. */
export function useAskSession(): AskSession {
  const session = useContext(AskSessionContext)
  if (!session) throw new Error('useAskSession must be used inside <AskSessionProvider>.')
  return session
}

/** The part of the session saved to sessionStorage. */
export interface SavedAskSession {
  turns: ConversationTurn[]
  draft: string
  selectedDocumentId: string
}

/** Versioned, so a future format change can ignore old saved data. */
export const ASK_SESSION_STORAGE_KEY = 'ragtrace.askSession.v1'

/** Each signed-in user's conversation is saved under its own key. */
export function askSessionStorageKey(userId: string): string {
  return `${ASK_SESSION_STORAGE_KEY}:${userId}`
}

/**
 * Deletes every saved conversation in this browser. Called on sign-out so
 * the next person using the browser never sees the previous one's questions.
 */
export function clearSavedAskSessions(storage: Storage | undefined): void {
  try {
    if (!storage) return
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index))
    for (const key of keys) {
      if (key?.startsWith(ASK_SESSION_STORAGE_KEY)) storage.removeItem(key)
    }
  } catch {
    // Storage blocked: nothing was saved, so there's nothing to clear.
  }
}

export const INTERRUPTED_ANSWER_MESSAGE =
  'This answer was interrupted when the page reloaded. Try again to ask it again.'

const EMPTY_SESSION: SavedAskSession = {
  turns: [],
  draft: '',
  selectedDocumentId: ALL_DOCUMENTS,
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function parseScope(value: unknown): DocumentScope | undefined {
  if (value === undefined) return undefined
  if (isObject(value) && typeof value.documentId === 'string' && typeof value.filename === 'string') {
    return { documentId: value.documentId, filename: value.filename }
  }
  throw new Error('Invalid scope')
}

function parseResponse(value: unknown): ConversationTurn['response'] {
  if (!isObject(value)) throw new Error('Invalid response')

  switch (value.status) {
    case 'success':
      // The same check used for live API responses.
      return { status: 'success', data: parseAskResponse(value.data) }
    case 'error':
      if (typeof value.error !== 'string') throw new Error('Invalid error')
      return { status: 'error', error: value.error }
    case 'loading':
      // The request was lost when the page reloaded; offer "Try again" instead
      // of a loading indicator that would never finish.
      return { status: 'error', error: INTERRUPTED_ANSWER_MESSAGE }
    default:
      throw new Error('Invalid status')
  }
}

function parseTurn(value: unknown): ConversationTurn {
  if (!isObject(value) || typeof value.id !== 'string' || typeof value.question !== 'string') {
    throw new Error('Invalid turn')
  }
  return {
    id: value.id,
    question: value.question,
    scope: parseScope(value.scope),
    response: parseResponse(value.response),
  }
}

/**
 * Reads the saved session. Anything missing, unreadable, or in an unexpected
 * shape is discarded, and the page starts empty instead of showing bad data.
 */
export function loadAskSession(
  storage: Storage | undefined,
  key: string = ASK_SESSION_STORAGE_KEY,
): SavedAskSession {
  try {
    const raw = storage?.getItem(key)
    if (!raw) return EMPTY_SESSION

    const saved: unknown = JSON.parse(raw)
    if (
      !isObject(saved) ||
      !Array.isArray(saved.turns) ||
      typeof saved.draft !== 'string' ||
      typeof saved.selectedDocumentId !== 'string'
    ) {
      return EMPTY_SESSION
    }

    return {
      turns: saved.turns.map(parseTurn),
      draft: saved.draft,
      selectedDocumentId: saved.selectedDocumentId,
    }
  } catch {
    return EMPTY_SESSION
  }
}

/** Saves the session. Fails silently (e.g. storage full or blocked): saving is a convenience. */
export function saveAskSession(
  storage: Storage | undefined,
  session: SavedAskSession,
  key: string = ASK_SESSION_STORAGE_KEY,
): void {
  try {
    storage?.setItem(key, JSON.stringify(session))
  } catch {
    // Nothing to do: the conversation still works, it just won't survive a reload.
  }
}
