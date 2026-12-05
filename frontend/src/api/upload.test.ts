import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeUploadResult } from '../components/documents/uploadTestData'
import { installFakeXhr, makePdfFile } from '../test/xhr'
import {
  ApiError,
  NETWORK_ERROR_MESSAGE,
  UNEXPECTED_RESPONSE_MESSAGE,
  setAccessTokenGetter,
} from './client'
import {
  EMPTY_FILE_MESSAGE,
  INVALID_PDF_MESSAGE,
  MAX_UPLOAD_BYTES,
  NOT_PDF_MESSAGE,
  NO_TEXT_MESSAGE,
  TOO_LARGE_MESSAGE,
  UPLOAD_FAILED_MESSAGE,
  uploadDocument,
  validatePdfFile,
} from './upload'

/** A PDF whose reported size is `size`, without allocating that much memory. */
function pdfWithSize(size: number): File {
  const file = makePdfFile()
  Object.defineProperty(file, 'size', { value: size })
  return file
}

describe('validatePdfFile (matches the backend rules)', () => {
  it('accepts a PDF, whatever the letter case of ".pdf"', async () => {
    await expect(validatePdfFile(makePdfFile('report.pdf'))).resolves.toBeNull()
    await expect(validatePdfFile(makePdfFile('REPORT.PDF'))).resolves.toBeNull()
  })

  it('accepts a PDF of exactly 10 MB', async () => {
    await expect(validatePdfFile(pdfWithSize(MAX_UPLOAD_BYTES))).resolves.toBeNull()
  })

  it.each([
    ['a file not ending in .pdf', makePdfFile('notes.docx'), NOT_PDF_MESSAGE],
    ['an empty file', new File([], 'empty.pdf'), EMPTY_FILE_MESSAGE],
    ['a file over 10 MB', pdfWithSize(MAX_UPLOAD_BYTES + 1), TOO_LARGE_MESSAGE],
    ['a ".pdf" that is not really a PDF', new File(['hello'], 'fake.pdf'), INVALID_PDF_MESSAGE],
  ])('rejects %s', async (_label, file, message) => {
    await expect(validatePdfFile(file)).resolves.toBe(message)
  })
})

describe('uploadDocument request', () => {
  let xhr: ReturnType<typeof installFakeXhr>
  beforeEach(() => {
    xhr = installFakeXhr()
  })

  it('POSTs the file as multipart form data in the "file" field', async () => {
    const file = makePdfFile()
    const pending = uploadDocument(file)
    await xhr.started()

    const request = xhr.last()
    expect(request.method).toBe('POST')
    expect(request.url).toBe('http://localhost:8000/documents/upload')
    expect(request.headers).toEqual({ Accept: 'application/json' })
    expect(request.body).toBeInstanceOf(FormData)
    expect(request.sentFile.name).toBe('report.pdf')

    request.respond(201, makeUploadResult())
    await expect(pending).resolves.toEqual(makeUploadResult())
  })

  it('sends the signed-in user\'s access token', async () => {
    setAccessTokenGetter(() => Promise.resolve('user-token'))
    try {
      const pending = uploadDocument(makePdfFile())
      await xhr.started()

      expect(xhr.last().headers).toEqual({
        Accept: 'application/json',
        Authorization: 'Bearer user-token',
      })
      xhr.last().respond(201, makeUploadResult())
      await pending
    } finally {
      setAccessTokenGetter(() => Promise.resolve(null))
    }
  })

  it('reports the percentage sent, then that processing started', async () => {
    const onProgress = vi.fn()
    const onSent = vi.fn()
    const pending = uploadDocument(makePdfFile(), { onProgress, onSent })
    await xhr.started()

    xhr.last().progress(25, 100)
    expect(onProgress).toHaveBeenLastCalledWith(25)
    expect(onSent).not.toHaveBeenCalled()

    xhr.last().progress(100, 100)
    expect(onProgress).toHaveBeenLastCalledWith(100)
    expect(onSent).toHaveBeenCalledOnce()

    xhr.last().respond(201, makeUploadResult())
    await pending
  })
})

describe('uploadDocument errors', () => {
  let xhr: ReturnType<typeof installFakeXhr>
  beforeEach(() => {
    xhr = installFakeXhr()
  })

  it.each([
    ['a 400 with the backend reason', 400, { detail: 'Password-protected PDFs are not supported.' }, 'Password-protected PDFs are not supported.'],
    ['a 400 for a PDF without text', 400, { detail: 'No extractable text found in the PDF.' }, NO_TEXT_MESSAGE],
    ['a 413', 413, { detail: 'PDF exceeds the 10 MB file size limit.' }, 'PDF exceeds the 10 MB file size limit.'],
    ['a 413 without a body', 413, '', TOO_LARGE_MESSAGE],
    ['a 422', 422, { detail: [{ msg: 'Field required' }] }, "The file couldn't be sent. Please choose the PDF again."],
    ['a 500 ingestion failure', 500, { detail: 'Document ingestion failed. Please try again.' }, 'Document ingestion failed. Please try again.'],
    ['a 500 without a body', 500, 'Internal Server Error', UPLOAD_FAILED_MESSAGE],
    ['a 429 upload limit', 429, { detail: "You've reached the limit of 5 uploads per day. Please try again tomorrow." }, "You've reached the limit of 5 uploads per day. Please try again tomorrow."],
    ['a 503 database error', 503, { detail: 'Unable to save document metadata.' }, 'Unable to save document metadata.'],
  ])('shows a clear message for %s', async (_label, status, body, message) => {
    const pending = uploadDocument(makePdfFile())
    await xhr.started()
    xhr.last().respond(status, body)

    const error = await pending.catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ message, status })
  })

  it('explains a network failure', async () => {
    const pending = uploadDocument(makePdfFile())
    await xhr.started()
    xhr.last().failNetwork()

    await expect(pending).rejects.toMatchObject({ message: NETWORK_ERROR_MESSAGE, status: 0 })
  })

  it.each([
    ['a body that is not JSON', 'OK'],
    ['a body missing fields', { message: 'Uploaded' }],
    ['a status other than completed', { ...makeUploadResult(), status: 'processing' }],
  ])('rejects a success response with %s', async (_label, body) => {
    const pending = uploadDocument(makePdfFile())
    await xhr.started()
    xhr.last().respond(201, body)

    await expect(pending).rejects.toThrow(UNEXPECTED_RESPONSE_MESSAGE)
  })
})
