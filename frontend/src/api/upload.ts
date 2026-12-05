import type { UploadResult } from '../types/document'
import {
  ApiError,
  NETWORK_ERROR_MESSAGE,
  UNEXPECTED_RESPONSE_MESSAGE,
  apiUrl,
  authHeaders,
  getErrorDetail,
} from './client'

/**
 * Upload rules, matching backend/app/api/routes/documents.py. Checking them in
 * the browser first gives instant feedback without sending a doomed file; the
 * backend still checks everything again.
 */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 // MAX_FILE_SIZE: 10 MB

export const NOT_PDF_MESSAGE = 'Only PDF files are supported. Choose a file ending in .pdf.'
export const EMPTY_FILE_MESSAGE = 'This file is empty. Choose a PDF with content.'
export const TOO_LARGE_MESSAGE = 'This PDF is larger than the 10 MB limit.'
export const INVALID_PDF_MESSAGE = "This file isn't a valid PDF, even though its name ends in .pdf."
export const NO_TEXT_MESSAGE =
  "This PDF has no selectable text (it may be a scanned image), so it can't be searched."
export const UPLOAD_FAILED_MESSAGE =
  'The upload failed on the server. Please try again in a moment.'
export const MULTIPLE_FILES_MESSAGE = 'Upload one PDF at a time.'
const RESEND_MESSAGE = "The file couldn't be sent. Please choose the PDF again."

/** The first bytes of every PDF file; the backend checks for the same thing. */
const PDF_SIGNATURE = '%PDF-'

/**
 * Checks a file against the backend's rules. Returns a message to show, or
 * null if the file looks fine.
 */
export async function validatePdfFile(file: File): Promise<string | null> {
  if (!file.name.toLowerCase().endsWith('.pdf')) return NOT_PDF_MESSAGE
  if (file.size === 0) return EMPTY_FILE_MESSAGE
  if (file.size > MAX_UPLOAD_BYTES) return TOO_LARGE_MESSAGE

  const firstBytes = new Uint8Array(await file.slice(0, PDF_SIGNATURE.length).arrayBuffer())
  const signature = String.fromCharCode(...firstBytes)
  return signature === PDF_SIGNATURE ? null : INVALID_PDF_MESSAGE
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Validates the 201 response so the UI never shows malformed data. */
export function parseUploadResponse(body: unknown): UploadResult {
  if (
    !isObject(body) ||
    typeof body.message !== 'string' ||
    typeof body.document_id !== 'string' ||
    typeof body.filename !== 'string' ||
    typeof body.page_count !== 'number' ||
    typeof body.extracted_characters !== 'number' ||
    typeof body.chunk_count !== 'number' ||
    body.status !== 'completed'
  ) {
    throw new ApiError(UNEXPECTED_RESPONSE_MESSAGE, 200)
  }
  return {
    message: body.message,
    document_id: body.document_id,
    filename: body.filename,
    page_count: body.page_count,
    extracted_characters: body.extracted_characters,
    chunk_count: body.chunk_count,
    status: body.status,
  }
}

/**
 * Turns an upload error response into a message for users.
 *
 * The backend's 400 and 413 messages ("Only PDF files are supported.",
 * "Password-protected PDFs are not supported.", ...) are already clear, so
 * they're shown as they are, except "no extractable text", which gets a hint.
 */
function uploadErrorMessage(status: number, body: unknown): string {
  const detail = getErrorDetail(body)

  if (status === 422) return RESEND_MESSAGE
  if (status === 413) return detail ?? TOO_LARGE_MESSAGE
  if (status === 400 && detail === 'No extractable text found in the PDF.') return NO_TEXT_MESSAGE
  if (status >= 500) return detail ?? UPLOAD_FAILED_MESSAGE
  return detail ?? `Upload failed with status ${status}.`
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export interface UploadCallbacks {
  /** Called as the file is sent, with the percentage sent so far (0–100). */
  onProgress?: (percent: number) => void
  /** Called once the whole file has been sent and the server starts processing it. */
  onSent?: () => void
}

/**
 * POST /documents/upload with the PDF as multipart form data (field "file").
 *
 * Uses XMLHttpRequest instead of fetch because only XMLHttpRequest reports
 * how much of the file has been sent, which the progress bar needs.
 * Resolves once the backend has finished processing the PDF.
 */
export async function uploadDocument(
  file: File,
  callbacks: UploadCallbacks = {},
): Promise<UploadResult> {
  const headers = await authHeaders()

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', apiUrl('/documents/upload'))
    request.setRequestHeader('Accept', 'application/json')
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value)

    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        callbacks.onProgress?.(Math.round((event.loaded / event.total) * 100))
      }
    }
    request.upload.onload = () => callbacks.onSent?.()

    request.onload = () => {
      const body = parseJson(request.responseText)

      if (request.status < 200 || request.status >= 300) {
        reject(new ApiError(uploadErrorMessage(request.status, body), request.status))
        return
      }
      try {
        resolve(parseUploadResponse(body))
      } catch (error) {
        reject(error)
      }
    }
    // Fired when no response arrived (server down, CORS, offline).
    request.onerror = () => reject(new ApiError(NETWORK_ERROR_MESSAGE, 0))

    const form = new FormData()
    form.append('file', file, file.name)
    request.send(form)
  })
}
