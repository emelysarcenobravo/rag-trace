import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useAskSession } from './askSession'

function Consumer() {
  useAskSession()
  return null
}

describe('useAskSession', () => {
  it('explains the mistake when used outside AskSessionProvider', () => {
    // React logs the thrown error; keep the test output clean.
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(() => render(<Consumer />)).toThrow('useAskSession must be used inside <AskSessionProvider>.')
  })
})
