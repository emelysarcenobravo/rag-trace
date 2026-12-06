import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RETRY_DELAY_MS, WAKE_UP_TIMEOUT_MS, setBackendAwakeForTests } from '../../api/backendStatus'
import { jsonResponse, mockedFetch } from '../../test/http'
import { BackendGate, WAKING_MESSAGE_DELAY_MS } from './BackendGate'

function renderGate() {
  return render(
    <MemoryRouter>
      <Routes>
        <Route element={<BackendGate />}>
          <Route index element={<p>The app</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('BackendGate', () => {
  it('shows the app right away when the backend is already awake', () => {
    renderGate()

    expect(screen.getByText('The app')).toBeInTheDocument()
    expect(mockedFetch()).not.toHaveBeenCalled()
  })

  describe('while the backend is asleep', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      setBackendAwakeForTests(false)
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('shows nothing alarming when the backend answers quickly', async () => {
      mockedFetch().mockResolvedValueOnce(jsonResponse({ status: 'healthy' }))
      renderGate()

      expect(await screen.findByText('The app')).toBeInTheDocument()
      expect(screen.queryByText(/Waking up/)).not.toBeInTheDocument()
    })

    it('explains the wait, then shows the app once the backend wakes up', async () => {
      mockedFetch()
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce(jsonResponse({ status: 'healthy' }))
      renderGate()

      await act(() => vi.advanceTimersByTimeAsync(WAKING_MESSAGE_DELAY_MS))
      expect(screen.getByRole('status')).toHaveTextContent('Waking up the RagTrace server…')
      expect(screen.queryByText('The app')).not.toBeInTheDocument()

      await act(() => vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2))
      expect(screen.getByText('The app')).toBeInTheDocument()
    })

    it('offers to try again when the backend never answers', async () => {
      mockedFetch().mockRejectedValue(new TypeError('Failed to fetch'))
      renderGate()

      await act(() => vi.advanceTimersByTimeAsync(WAKE_UP_TIMEOUT_MS + RETRY_DELAY_MS))
      expect(screen.getByRole('alert')).toHaveTextContent("The RagTrace server isn't responding.")

      mockedFetch().mockReset().mockResolvedValueOnce(jsonResponse({ status: 'healthy' }))
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      await user.click(screen.getByRole('button', { name: 'Try again' }))

      expect(await screen.findByText('The app')).toBeInTheDocument()
    })
  })
})
