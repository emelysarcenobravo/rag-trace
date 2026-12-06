import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { BackendGate } from './BackendGate'

// The check that runs at app start can finish after the gate first draws but
// before its effect runs (a real browser can do other work in between). Here,
// the first "is it awake?" answer is no and every later one is yes.
vi.mock('../../api/backendStatus', () => {
  let calls = 0
  return {
    backendIsAwake: () => ++calls > 1,
    waitForBackend: () => Promise.resolve(),
  }
})

describe('BackendGate timing', () => {
  it('shows the app when the backend woke up just before the gate was ready', async () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route element={<BackendGate />}>
            <Route index element={<p>The app</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText('The app')).toBeInTheDocument()
  })
})
