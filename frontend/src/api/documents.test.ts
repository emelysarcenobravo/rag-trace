import { describe, expect, it } from 'vitest'
import { jsonResponse, mockedFetch } from '../test/http'
import { NETWORK_ERROR_MESSAGE, UNEXPECTED_RESPONSE_MESSAGE, setAccessTokenGetter } from './client'
import { downloadDocumentPdf, listDocuments, parseDocumentList } from './documents'

/** A real response item captured from the local backend's GET /documents. */
const BACKEND_ITEM = {
  id: 'bdbc674d-a6e2-4d96-ba48-69f2f6232dba',
  filename: 'report.pdf',
  status: 'completed',
  created_at: '2026-12-02T18:22:42.497320Z',
  chunk_count: 4,
  is_demo: false,
  has_pdf: true,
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
    ['a missing has_pdf flag', [{ ...BACKEND_ITEM, has_pdf: undefined }]],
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

function pdfResponse(): Response {
  return new Response('%PDF-1.7 test', { status: 200, headers: { 'Content-Type': 'application/pdf' } })
}

describe('downloadDocumentPdf', () => {
  it("requests the document's file with the user's access token", async () => {
    setAccessTokenGetter(() => Promise.resolve('user-token'))
    try {
      mockedFetch().mockResolvedValueOnce(pdfResponse())

      const file = await downloadDocumentPdf('doc-1')

      expect(await file.text()).toBe('%PDF-1.7 test')
      const [url, init] = mockedFetch().mock.calls[0]
      expect(url).toBe('http://localhost:8000/documents/doc-1/file')
      expect(init?.headers).toEqual({ Accept: 'application/pdf', Authorization: 'Bearer user-token' })
    } finally {
      setAccessTokenGetter(() => Promise.resolve(null))
    }
  })

  it("shows the backend's reason when there is no PDF", async () => {
    mockedFetch().mockResolvedValueOnce(
      jsonResponse({ detail: "The PDF for this document isn't available." }, 404),
    )

    await expect(downloadDocumentPdf('doc-1')).rejects.toMatchObject({
      message: "The PDF for this document isn't available.",
      status: 404,
    })
  })

  it('reports when the server cannot be reached', async () => {
    mockedFetch().mockRejectedValueOnce(new TypeError('Failed to fetch'))

    await expect(downloadDocumentPdf('doc-1')).rejects.toThrow(NETWORK_ERROR_MESSAGE)
  })

  it('refuses a response that is not a PDF', async () => {
    mockedFetch().mockResolvedValueOnce(new Response('<html>', { headers: { 'Content-Type': 'text/html' } }))

    await expect(downloadDocumentPdf('doc-1')).rejects.toThrow(UNEXPECTED_RESPONSE_MESSAGE)
  })
})
