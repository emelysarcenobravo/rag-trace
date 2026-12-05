import { useCallback, useRef, useState } from 'react'
import type { UploadCallbacks } from '../api/upload'
import type { UploadResult } from '../types/document'

/** Any function that uploads a PDF (uploadDocument in the app; fakes in tests). */
export type DocumentUploader = (file: File, callbacks: UploadCallbacks) => Promise<UploadResult>

/** Checks a file before uploading; returns a message, or null if it's fine. */
export type FileValidator = (file: File) => Promise<string | null>

/**
 * Where one upload is. Processing happens on the server during the upload
 * request, so "processing" means the file is sent and we're waiting for the
 * backend to extract and index it.
 */
export type UploadState =
  | { status: 'idle' }
  | { status: 'uploading'; filename: string; percent: number }
  | { status: 'processing'; filename: string }
  | { status: 'success'; result: UploadResult }
  | { status: 'error'; filename: string; error: string }

const FALLBACK_ERROR_MESSAGE = 'Something went wrong while uploading.'

export interface UseDocumentUploadOptions {
  uploader: DocumentUploader
  validator: FileValidator
  /** Called after a successful upload, e.g. to refresh the document list. */
  onUploaded?: (result: UploadResult) => void
}

/** Validates and uploads one PDF at a time, tracking progress and the outcome. */
export function useDocumentUpload({ uploader, validator, onUploaded }: UseDocumentUploadOptions) {
  const [state, setState] = useState<UploadState>({ status: 'idle' })
  // A ref, not state, so two quick drops can't both start an upload.
  const busyRef = useRef(false)

  const upload = useCallback(
    async (file: File) => {
      if (busyRef.current) return
      busyRef.current = true
      const filename = file.name

      try {
        setState({ status: 'uploading', filename, percent: 0 })

        const problem = await validator(file)
        if (problem) {
          setState({ status: 'error', filename, error: problem })
          return
        }

        const result = await uploader(file, {
          onProgress: (percent) => setState({ status: 'uploading', filename, percent }),
          onSent: () => setState({ status: 'processing', filename }),
        })
        setState({ status: 'success', result })
        onUploaded?.(result)
      } catch (error) {
        setState({
          status: 'error',
          filename,
          error: error instanceof Error ? error.message : FALLBACK_ERROR_MESSAGE,
        })
      } finally {
        busyRef.current = false
      }
    },
    [uploader, validator, onUploaded],
  )

  /** Shows an error that happened before uploading, e.g. several files dropped at once. */
  const reject = useCallback((filename: string, error: string) => {
    if (!busyRef.current) setState({ status: 'error', filename, error })
  }, [])

  const isBusy = state.status === 'uploading' || state.status === 'processing'

  return { state, upload, reject, isBusy }
}
