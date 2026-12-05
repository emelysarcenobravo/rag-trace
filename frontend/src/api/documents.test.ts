import { describe, expect, it } from 'vitest'
import { jsonResponse, mockedFetch } from '../test/http'
import { UNEXPECTED_RESPONSE_MESSAGE } from './client'
import { listDocuments, parseDocumentList } from './documents'

/** A real response item captured from the local backend's GET /documents. */
const BACKEND_ITEM = {
  id: 'bdbc674d-a6e2-4d96-ba48-69f2f6232dba',
  filename: 'report.pdf',
  status: 'completed',
  created_at: '2026-12-02T18:22:42.497320Z',
  chunk_count: 4,
  is_demo: false,
}

describe('parseDocumentList', () => {
  it('accepts the backend response format', () => {
    expect(parseDocumentList([BACKEND_ITEM])).toEqual([BACKEND_ITEM])
  })

  it('accepts an empty list', () => {
    expect(parseDocumentList([])).toEqual([])
  })

  it('accepts a null created_at', () => {
    expect(parseDocumentList([{ ...BACKEND_ITEM, created_at: null }])).toHaveLength(1)
  })

  it.each([
    ['a non-array body', { documents: [] }],
    ['an unknown status', [{ ...BACKEND_ITEM, status: 'done' }]],
    ['a missing filename', [{ ...BACKEND_ITEM, filename: undefined }]],
    ['a string chunk_count', [{ ...BACKEND_ITEM, chunk_count: '4' }]],
    ['a missing is_demo flag', [{ ...BACKEND_ITEM, is_demo: undefined }]],
    ['a null item', [null]],
  ])('rejects %s instead of guessing', (_label, body) => {
    expect(() => parseDocumentList(body)).toThrow(UNEXPECTED_RESPONSE_MESSAGE)
  })
})

describe('listDocuments', () => {
  it('calls GET /documents and returns the validated list', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse([BACKEND_ITEM]))

    await expect(listDocuments()).resolves.toEqual([BACKEND_ITEM])
    expect(mockedFetch().mock.calls[0][0]).toBe('http://localhost:8000/documents')
  })
})
