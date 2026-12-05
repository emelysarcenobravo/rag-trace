import { describe, expect, it } from 'vitest'
import { makeSample } from '../components/documents/testData'
import { jsonResponse, mockedFetch } from '../test/http'
import { UNEXPECTED_RESPONSE_MESSAGE } from './client'
import { listSamples, parseSamples } from './demo'

describe('parseSamples', () => {
  it('accepts the backend format', () => {
    expect(parseSamples([makeSample()])).toEqual([makeSample()])
  })

  it.each([
    ['a non-list body', { samples: [] }],
    ['a missing title', [{ ...makeSample(), title: undefined }]],
    ['questions that are not strings', [{ ...makeSample(), example_questions: [1] }]],
  ])('rejects %s', (_label, body) => {
    expect(() => parseSamples(body)).toThrow(UNEXPECTED_RESPONSE_MESSAGE)
  })
})

describe('listSamples', () => {
  it('calls GET /demo/samples', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse([makeSample()]))

    await expect(listSamples()).resolves.toEqual([makeSample()])
    expect(mockedFetch().mock.calls[0][0]).toBe('http://localhost:8000/demo/samples')
  })
})
