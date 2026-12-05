import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeUploadResult } from '../components/documents/uploadTestData'
import { makePdfFile } from '../test/xhr'
import type { UploadResult } from '../types/document'
import { useDocumentUpload, type DocumentUploader, type FileValidator } from './useDocumentUpload'

const valid: FileValidator = () => Promise.resolve(null)

/** An uploader the test controls: progress, sent, then finish or fail. */
function controlledUploader() {
  let callbacks!: Parameters<DocumentUploader>[1]
  let finish!: (result: UploadResult) => void
  let fail!: (error: unknown) => void
  const uploader = vi.fn<DocumentUploader>((_file, received) => {
    callbacks = received
    return new Promise<UploadResult>((resolve, reject) => {
      finish = resolve
      fail = reject
    })
  })
  return {
    uploader,
    progress: (percent: number) => callbacks.onProgress?.(percent),
    sent: () => callbacks.onSent?.(),
    finish: (result: UploadResult) => finish(result),
    fail: (error: unknown) => fail(error),
  }
}

describe('useDocumentUpload', () => {
  it('goes from uploading (with progress) to processing to success', async () => {
    const control = controlledUploader()
    const onUploaded = vi.fn()
    const { result } = renderHook(() =>
      useDocumentUpload({ uploader: control.uploader, validator: valid, onUploaded }),
    )

    act(() => void result.current.upload(makePdfFile()))
    await waitFor(() => expect(control.uploader).toHaveBeenCalled())
    expect(result.current.isBusy).toBe(true)

    act(() => control.progress(40))
    expect(result.current.state).toEqual({ status: 'uploading', filename: 'report.pdf', percent: 40 })

    act(() => control.sent())
    expect(result.current.state).toEqual({ status: 'processing', filename: 'report.pdf' })

    const uploaded = makeUploadResult()
    await act(async () => control.finish(uploaded))
    expect(result.current.state).toEqual({ status: 'success', result: uploaded })
    expect(result.current.isBusy).toBe(false)
    expect(onUploaded).toHaveBeenCalledWith(uploaded)
  })

  it('stops with the validation message and never uploads an invalid file', async () => {
    const uploader = vi.fn<DocumentUploader>()
    const { result } = renderHook(() =>
      useDocumentUpload({ uploader, validator: () => Promise.resolve('Not a PDF.') }),
    )

    await act(() => result.current.upload(makePdfFile('notes.txt')))

    expect(result.current.state).toEqual({ status: 'error', filename: 'notes.txt', error: 'Not a PDF.' })
    expect(uploader).not.toHaveBeenCalled()
  })

  it('shows the upload error message', async () => {
    const control = controlledUploader()
    const onUploaded = vi.fn()
    const { result } = renderHook(() =>
      useDocumentUpload({ uploader: control.uploader, validator: valid, onUploaded }),
    )

    act(() => void result.current.upload(makePdfFile()))
    await waitFor(() => expect(control.uploader).toHaveBeenCalled())
    await act(async () => control.fail(new Error('Invalid PDF file.')))

    expect(result.current.state).toEqual({
      status: 'error',
      filename: 'report.pdf',
      error: 'Invalid PDF file.',
    })
    expect(onUploaded).not.toHaveBeenCalled()
  })

  it('ignores a second file while one is uploading', async () => {
    const control = controlledUploader()
    const { result } = renderHook(() =>
      useDocumentUpload({ uploader: control.uploader, validator: valid }),
    )

    act(() => void result.current.upload(makePdfFile('first.pdf')))
    act(() => void result.current.upload(makePdfFile('second.pdf')))
    await waitFor(() => expect(control.uploader).toHaveBeenCalledOnce())
    expect(control.uploader.mock.calls[0][0].name).toBe('first.pdf')

    await act(async () => control.finish(makeUploadResult()))
  })

  it('reject() shows an error without uploading', () => {
    const uploader = vi.fn<DocumentUploader>()
    const { result } = renderHook(() => useDocumentUpload({ uploader, validator: valid }))

    act(() => result.current.reject('', 'Upload one PDF at a time.'))
    expect(result.current.state).toEqual({
      status: 'error',
      filename: '',
      error: 'Upload one PDF at a time.',
    })
    expect(uploader).not.toHaveBeenCalled()
  })
})
