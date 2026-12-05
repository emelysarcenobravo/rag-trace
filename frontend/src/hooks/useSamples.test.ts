import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { makeSample } from '../components/documents/testData'
import { useSamples, type SamplesLoader } from './useSamples'

describe('useSamples', () => {
  it('returns the samples keyed by filename', async () => {
    const loader: SamplesLoader = () => Promise.resolve([makeSample()])
    const { result } = renderHook(() => useSamples(loader))

    await waitFor(() => expect(result.current.size).toBe(1))
    expect(result.current.get('the-gift-of-the-magi.pdf')?.title).toBe('The Gift of the Magi')
  })

  it('stays empty when loading fails, so pages keep working', async () => {
    let failed = false
    const loader: SamplesLoader = () => {
      failed = true
      return Promise.reject(new Error('Server down'))
    }
    const { result } = renderHook(() => useSamples(loader))

    await waitFor(() => expect(failed).toBe(true))
    expect(result.current.size).toBe(0)
  })
})
