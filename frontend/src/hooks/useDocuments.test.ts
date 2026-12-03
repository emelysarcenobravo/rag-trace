import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeDocument } from '../components/documents/testData'
import { useDocuments, type DocumentsLoader } from './useDocuments'

describe('useDocuments', () => {
  it('starts in the loading state', () => {
    const loader: DocumentsLoader = () => new Promise(() => {})
    const { result } = renderHook(() => useDocuments(loader))

    expect(result.current.state).toEqual({ status: 'loading' })
  })

  it('switches to success with the loaded documents', async () => {
    const documents = [makeDocument()]
    const loader: DocumentsLoader = () => Promise.resolve(documents)
    const { result } = renderHook(() => useDocuments(loader))

    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'success', data: documents })
    })
  })

  it('switches to error with the error message', async () => {
    const loader: DocumentsLoader = () => Promise.reject(new Error('Server unavailable.'))
    const { result } = renderHook(() => useDocuments(loader))

    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'error', error: 'Server unavailable.' })
    })
  })

  it('uses a fallback message when the error is not an Error object', async () => {
    const loader: DocumentsLoader = () => Promise.reject('boom')
    const { result } = renderHook(() => useDocuments(loader))

    await waitFor(() => {
      expect(result.current.state).toEqual({
        status: 'error',
        error: 'Something went wrong while loading documents.',
      })
    })
  })

  it('reload() shows loading again and calls the loader again', async () => {
    const documents = [makeDocument()]
    const loader = vi
      .fn<DocumentsLoader>()
      .mockRejectedValueOnce(new Error('Temporary failure.'))
      .mockResolvedValueOnce(documents)
    const { result } = renderHook(() => useDocuments(loader))

    await waitFor(() => expect(result.current.state.status).toBe('error'))

    act(() => result.current.reload())
    expect(result.current.state).toEqual({ status: 'loading' })

    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'success', data: documents })
    })
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('resets to loading when given a different loader', async () => {
    const first: DocumentsLoader = () => Promise.resolve([makeDocument({ filename: 'old.pdf' })])
    const second: DocumentsLoader = () => new Promise(() => {})
    const { result, rerender } = renderHook(({ loader }) => useDocuments(loader), {
      initialProps: { loader: first },
    })

    await waitFor(() => expect(result.current.state.status).toBe('success'))

    rerender({ loader: second })

    expect(result.current.state).toEqual({ status: 'loading' })
  })
})
