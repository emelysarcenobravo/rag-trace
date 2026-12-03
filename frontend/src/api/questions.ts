import {
  MAX_QUESTION_LENGTH,
  type AskQuestionRequest,
  type AskQuestionResponse,
  type Citation,
  type Source,
} from '../types/question'
import { ApiError, UNEXPECTED_RESPONSE_MESSAGE, jsonPost, requestJson } from './client'

/*
 * Talks to POST /questions/ask (backend/app/api/routes/questions.py).
 * The backend calls Claude; the browser only ever talks to our backend.
 */

export const QUESTION_LENGTH_MESSAGE = `Questions must be between 1 and ${MAX_QUESTION_LENGTH.toLocaleString('en-US')} characters.`

// Messages shown for each kind of failure. See toFriendlyError below.
export const INVALID_QUESTION_MESSAGE = `Your question couldn't be sent. ${QUESTION_LENGTH_MESSAGE}`
export const UNRELIABLE_ANSWER_MESSAGE =
  "RagTrace couldn't produce a reliable answer to this question. Please try again or rephrase it."
export const SERVER_ERROR_MESSAGE =
  'The server ran into a problem answering this question. Please try again.'

type JsonObject = Record<string, unknown>

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null
}

function isPageNumber(value: unknown): value is number | null {
  return value === null || typeof value === 'number'
}

function isCitation(value: unknown): value is Citation {
  return (
    isObject(value) &&
    typeof value.source === 'number' &&
    typeof value.chunk_id === 'string' &&
    typeof value.document_id === 'string' &&
    typeof value.filename === 'string' &&
    isPageNumber(value.page_number) &&
    typeof value.quote === 'string'
  )
}

function isSource(value: unknown): value is Source {
  return (
    isObject(value) &&
    typeof value.chunk_id === 'string' &&
    typeof value.document_id === 'string' &&
    typeof value.filename === 'string' &&
    isPageNumber(value.page_number) &&
    typeof value.excerpt === 'string' &&
    typeof value.similarity === 'number' &&
    (value.content === undefined || typeof value.content === 'string')
  )
}

/** Validates the response shape so the UI never displays malformed data. */
export function parseAskResponse(body: unknown): AskQuestionResponse {
  if (
    !isObject(body) ||
    typeof body.answer !== 'string' ||
    !Array.isArray(body.citations) ||
    !body.citations.every(isCitation) ||
    !Array.isArray(body.sources) ||
    !body.sources.every(isSource)
  ) {
    throw new ApiError(UNEXPECTED_RESPONSE_MESSAGE, 200)
  }
  return { answer: body.answer, citations: body.citations, sources: body.sources }
}

/**
 * Replaces raw backend errors with messages that make sense to users.
 *
 * - 422: FastAPI request validation; its messages are technical.
 * - 400: the backend rejected Claude's output (e.g. "Claude did not return
 *   valid JSON."). Empty questions are stopped before sending, so a 400 here
 *   means the answer couldn't be trusted, not that the user did something wrong.
 * - 502 / 503: the backend's own messages are already user-friendly.
 * - Other 5xx: unexpected server failure.
 * - Network (0) and unexpected-format errors keep their messages.
 */
function toFriendlyError(error: unknown): unknown {
  if (!(error instanceof ApiError)) return error

  if (error.status === 422) return new ApiError(INVALID_QUESTION_MESSAGE, 422)
  if (error.status === 400) return new ApiError(UNRELIABLE_ANSWER_MESSAGE, 400)
  if (error.status === 502 || error.status === 503) return error
  if (error.status >= 500) return new ApiError(SERVER_ERROR_MESSAGE, error.status)
  return error
}

/** POST /questions/ask: answers a question from the uploaded documents. */
export async function askQuestion(request: AskQuestionRequest): Promise<AskQuestionResponse> {
  const question = request.question.trim()

  // Check before sending, using the same limits as the backend's QuestionRequest.
  if (question.length === 0 || question.length > MAX_QUESTION_LENGTH) {
    throw new ApiError(QUESTION_LENGTH_MESSAGE, 400)
  }

  // Only send optional fields that were actually chosen; the backend applies
  // its own defaults (e.g. top_k = 5) for anything left out.
  const body: AskQuestionRequest = { question }
  if (request.document_id) body.document_id = request.document_id
  if (request.top_k !== undefined) body.top_k = request.top_k

  try {
    return parseAskResponse(await requestJson('/questions/ask', jsonPost(body)))
  } catch (error) {
    throw toFriendlyError(error)
  }
}
