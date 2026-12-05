import { useEffect, useState, type ReactNode } from 'react'
import { askQuestion } from '../api/questions'
import { useConversation, type QuestionAsker } from '../hooks/useConversation'
import {
  ASK_SESSION_STORAGE_KEY,
  AskSessionContext,
  loadAskSession,
  saveAskSession,
  type AskSession,
} from './askSession'

/** sessionStorage, or undefined where the browser blocks it. */
function defaultStorage(): Storage | undefined {
  try {
    return window.sessionStorage
  } catch {
    return undefined
  }
}

export interface AskSessionProviderProps {
  children: ReactNode
  /** Answers questions; tests can pass a fake. Must be stable. */
  asker?: QuestionAsker
  /** Where the session is saved. Defaults to sessionStorage. */
  storage?: Storage
  /** The storage key; one per signed-in user (see askSessionStorageKey). */
  storageKey?: string
}

/**
 * Holds the Ask page's conversation above the pages, so it survives switching
 * to Documents and back, including answers that arrive while you're away.
 *
 * It's also saved to sessionStorage, which survives a page refresh but is
 * cleared when the tab closes, and is never sent to the server.
 */
export function AskSessionProvider({
  children,
  asker = askQuestion,
  storage = defaultStorage(),
  storageKey = ASK_SESSION_STORAGE_KEY,
}: AskSessionProviderProps) {
  // Read the saved session once, on first render.
  const [saved] = useState(() => loadAskSession(storage, storageKey))
  const conversation = useConversation(asker, saved.turns)
  const [draft, setDraft] = useState(saved.draft)
  const [selectedDocumentId, setSelectedDocumentId] = useState(saved.selectedDocumentId)

  const { turns } = conversation
  useEffect(() => {
    saveAskSession(storage, { turns, draft, selectedDocumentId }, storageKey)
  }, [storage, storageKey, turns, draft, selectedDocumentId])

  const session: AskSession = {
    conversation,
    draft,
    setDraft,
    selectedDocumentId,
    setSelectedDocumentId,
  }

  return <AskSessionContext.Provider value={session}>{children}</AskSessionContext.Provider>
}
