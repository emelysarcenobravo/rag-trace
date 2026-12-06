import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AuthProvider } from '../auth/AuthProvider'
import { createFakeAuth, type FakeAuth } from '../test/fakeAuth'
import { WelcomePage } from './WelcomePage'

async function renderWelcome(auth: FakeAuth = createFakeAuth('signedOut')) {
  render(
    <AuthProvider service={auth}>
      <MemoryRouter initialEntries={['/welcome']}>
        <Routes>
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/ask" element={<p>Ask page</p>} />
          <Route path="/sign-in" element={<p>Sign-in page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
  return auth
}

describe('WelcomePage', () => {
  it('offers the demo, a guest workspace, and signing in', async () => {
    await renderWelcome()

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'Ask your documents, check every answer',
    )
    expect(screen.getByRole('button', { name: 'Try the demo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continue as guest' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in')
  })

  it.each([
    ['Try the demo', 'demo'],
    ['Continue as guest', 'guest'],
  ] as const)('"%s" starts a %s session and opens the app', async (button, workspace) => {
    const user = userEvent.setup()
    const auth = await renderWelcome()

    await user.click(await screen.findByRole('button', { name: button }))

    expect(auth.startAnonymous).toHaveBeenCalledWith(workspace, null)
    expect(await screen.findByText('Ask page')).toBeInTheDocument()
  })

  it('shows why a session could not start, and stays on the page', async () => {
    const user = userEvent.setup()
    const auth = createFakeAuth('signedOut')
    auth.startAnonymous.mockRejectedValueOnce(
      new Error('Guest and demo access are turned off on the server.'),
    )
    await renderWelcome(auth)

    await user.click(await screen.findByRole('button', { name: 'Continue as guest' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Guest and demo access are turned off on the server.',
    )
    expect(screen.getByRole('button', { name: 'Continue as guest' })).toBeEnabled()
  })

  it('sends visitors who are already signed in to the app', async () => {
    await renderWelcome(createFakeAuth('guest'))

    expect(await screen.findByText('Ask page')).toBeInTheDocument()
  })
})
