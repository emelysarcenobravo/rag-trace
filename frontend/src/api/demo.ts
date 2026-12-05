import type { SampleDocument } from '../types/document'
import { ApiError, UNEXPECTED_RESPONSE_MESSAGE, requestJson } from './client'

function isSampleDocument(value: unknown): value is SampleDocument {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    ['filename', 'title', 'author', 'genre', 'first_published', 'source_url'].every(
      (field) => typeof item[field] === 'string',
    ) &&
    Array.isArray(item.example_questions) &&
    item.example_questions.every((question) => typeof question === 'string')
  )
}

/** Validates the GET /demo/samples response. */
export function parseSamples(body: unknown): SampleDocument[] {
  if (!Array.isArray(body) || !body.every(isSampleDocument)) {
    throw new ApiError(UNEXPECTED_RESPONSE_MESSAGE, 200)
  }
  return body
}

/** GET /demo/samples: credits and example questions for the public-domain sample documents. */
export async function listSamples(): Promise<SampleDocument[]> {
  return parseSamples(await requestJson('/demo/samples'))
}
