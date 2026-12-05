import { describe, expect, it } from 'vitest'
import { makeAnswer } from '../components/research/testData'
import { jsonResponse, mockedFetch } from '../test/http'
import { MAX_QUESTION_LENGTH } from '../types/question'
import { ApiError, NETWORK_ERROR_MESSAGE, UNEXPECTED_RESPONSE_MESSAGE } from './client'
import {
  INVALID_QUESTION_MESSAGE,
  QUESTION_LENGTH_MESSAGE,
  SERVER_ERROR_MESSAGE,
  UNRELIABLE_ANSWER_MESSAGE,
  askQuestion,
  parseAskResponse,
} from './questions'

/** A response captured in the same shape rag_service.answer_question returns. */
const BACKEND_RESPONSE = {
  answer: 'Revenue grew 12% [1].',
  citations: [
    {
      source: 1,
      chunk_id: '0b7c1e8a-0000-4000-8000-000000000001',
      document_id: 'bdbc674d-a6e2-4d96-ba48-69f2f6232dba',
      filename: 'report.pdf',
      page_number: 4,
      quote: 'Revenue increased 12%...',
    },
  ],
  sources: [
    {
      chunk_id: '0b7c1e8a-0000-4000-8000-000000000001',
      document_id: 'bdbc674d-a6e2-4d96-ba48-69f2f6232dba',
      filename: 'report.pdf',
      page_number: null,
      excerpt: 'Revenue increased 12%...',
      similarity: 0.8123,
    },
  ],
}

function lastRequest() {
  const [url, init] = mockedFetch().mock.calls.at(-1)!
  return { url, method: init?.method, headers: init?.headers, body: JSON.parse(String(init?.body)) }
}

describe('askQuestion request', () => {
  it('POSTs JSON to /questions/ask with only the trimmed question', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse(BACKEND_RESPONSE))

    await askQuestion({ question: '  How did revenue change?  ' })

    const request = lastRequest()
    expect(request.url).toBe('http://localhost:8000/questions/ask')
    expect(request.method).toBe('POST')
    expect(request.headers).toMatchObject({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    })
    // No document_id or top_k: the backend uses its own defaults.
    expect(request.body).toEqual({ question: 'How did revenue change?' })
  })

  it('includes document_id when a document is selected', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse(BACKEND_RESPONSE))

    await askQuestion({ question: 'Why?', document_id: 'doc-123' })

    expect(lastRequest().body).toEqual({ question: 'Why?', document_id: 'doc-123' })
  })

  it.each([
    ['empty', '   '],
    ['too long', 'a'.repeat(MAX_QUESTION_LENGTH + 1)],
  ])('rejects a %s question without calling the backend', async (_label, question) => {
    await expect(askQuestion({ question })).rejects.toThrow(QUESTION_LENGTH_MESSAGE)
    expect(mockedFetch()).not.toHaveBeenCalled()
  })

  it('accepts a question of exactly the maximum length', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse(BACKEND_RESPONSE))

    await expect(askQuestion({ question: 'a'.repeat(MAX_QUESTION_LENGTH) })).resolves.toBeDefined()
  })
})

describe('askQuestion response', () => {
  it('returns the validated answer, citations, and sources', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse(BACKEND_RESPONSE))

    await expect(askQuestion({ question: 'Why?' })).resolves.toEqual(BACKEND_RESPONSE)
  })

  it("accepts the backend's no-results response", async () => {
    const noResults = {
      answer: "I couldn't find relevant information in the available documents.",
      citations: [],
      sources: [],
    }
    mockedFetch().mockResolvedValueOnce(jsonResponse(noResults))

    await expect(askQuestion({ question: 'Why?' })).resolves.toEqual(noResults)
  })
})

describe('full passages', () => {
  it('keeps the full passage text when the backend sends it', async () => {
    const withContent = {
      ...BACKEND_RESPONSE,
      sources: [{ ...BACKEND_RESPONSE.sources[0], content: 'Revenue increased 12% in Q3.' }],
    }
    mockedFetch().mockResolvedValueOnce(jsonResponse(withContent))

    const result = await askQuestion({ question: 'Why?' })

    expect(result.sources[0].content).toBe('Revenue increased 12% in Q3.')
  })
})

describe('askQuestion errors', () => {
  it.each([
    [
      '422 validation errors',
      jsonResponse({ detail: [{ msg: 'String should have at least 1 character' }] }, 422),
      INVALID_QUESTION_MESSAGE,
      422,
    ],
    [
      '400 rejected Claude output',
      jsonResponse({ detail: 'Claude did not return valid JSON.' }, 400),
      UNRELIABLE_ANSWER_MESSAGE,
      400,
    ],
    [
      '502 Claude API errors (backend message kept)',
      jsonResponse({ detail: 'Unable to generate an answer. Please try again.' }, 502),
      'Unable to generate an answer. Please try again.',
      502,
    ],
    [
      '503 not configured (backend message kept)',
      jsonResponse({ detail: 'Question answering service is not configured.' }, 503),
      'Question answering service is not configured.',
      503,
    ],
    [
      '503 database errors (backend message kept)',
      jsonResponse({ detail: 'Unable to retrieve document information.' }, 503),
      'Unable to retrieve document information.',
      503,
    ],
    [
      '429 usage limits (backend message kept)',
      jsonResponse({ detail: "You've reached the limit of 20 questions per hour. Please try again later." }, 429),
      "You've reached the limit of 20 questions per hour. Please try again later.",
      429,
    ],
    [
      'unexpected 500 errors',
      new Response('Internal Server Error', { status: 500 }),
      SERVER_ERROR_MESSAGE,
      500,
    ],
  ])('maps %s to a friendly message', async (_label, response, message, status) => {
    mockedFetch().mockResolvedValueOnce(response)

    const error = await askQuestion({ question: 'Why?' }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ message, status })
  })

  it('reports network failures', async () => {
    mockedFetch().mockRejectedValueOnce(new TypeError('Failed to fetch'))

    await expect(askQuestion({ question: 'Why?' })).rejects.toMatchObject({
      message: NETWORK_ERROR_MESSAGE,
      status: 0,
    })
  })

  it('rejects a response in an unexpected format', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse({ answer: 'Hi' }))

    await expect(askQuestion({ question: 'Why?' })).rejects.toThrow(UNEXPECTED_RESPONSE_MESSAGE)
  })
})

describe('parseAskResponse', () => {
  it('accepts the shared test answer', () => {
    expect(() => parseAskResponse(makeAnswer())).not.toThrow()
  })

  it.each([
    ['a missing answer', { ...BACKEND_RESPONSE, answer: undefined }],
    ['citations that are not a list', { ...BACKEND_RESPONSE, citations: {} }],
    [
      'a citation with a string source number',
      { ...BACKEND_RESPONSE, citations: [{ ...BACKEND_RESPONSE.citations[0], source: '1' }] },
    ],
    [
      'a source without a similarity score',
      { ...BACKEND_RESPONSE, sources: [{ ...BACKEND_RESPONSE.sources[0], similarity: undefined }] },
    ],
    [
      'a source whose full passage is not text',
      { ...BACKEND_RESPONSE, sources: [{ ...BACKEND_RESPONSE.sources[0], content: 42 }] },
    ],
    ['a null body', null],
  ])('rejects %s', (_label, body) => {
    expect(() => parseAskResponse(body)).toThrow(UNEXPECTED_RESPONSE_MESSAGE)
  })
})
