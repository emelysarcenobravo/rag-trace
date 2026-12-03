/**
 * Types for POST /questions/ask.
 * Mirrors QuestionRequest in backend/app/api/routes/questions.py and the dict
 * returned by answer_question() in backend/app/services/rag_service.py.
 */

/** Matches the backend's limits: question 1–4000 characters. */
export const MAX_QUESTION_LENGTH = 4000

export interface AskQuestionRequest {
  question: string
  /** How many passages to retrieve (backend: 1–10, default 5). */
  top_k?: number
  /** Limit the search to one document (UUID). */
  document_id?: string
}

/** A retrieved passage the answer actually cites. */
export interface Citation {
  /** The number used in the answer text, e.g. 1 for "[1]". */
  source: number
  chunk_id: string
  document_id: string
  filename: string
  /** Null if the page number wasn't recorded for this chunk. */
  page_number: number | null
  /** Up to 300 characters of the passage ("..." added if shortened). */
  quote: string
}

/** Every passage retrieved for the question, cited or not, in ranked order. */
export interface Source {
  chunk_id: string
  document_id: string
  filename: string
  page_number: number | null
  /** Up to 300 characters of the passage. */
  excerpt: string
  /** Cosine similarity between the question and the passage (higher = closer). */
  similarity: number
  /** The whole passage. Optional so an older backend without it still works. */
  content?: string
}

export interface AskQuestionResponse {
  /** Answer text containing markers such as "[1]" that refer to Citation.source. */
  answer: string
  citations: Citation[]
  sources: Source[]
}
