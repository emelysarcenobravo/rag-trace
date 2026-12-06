import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignInPage } from '../pages/SignInPage'
import { WelcomePage } from '../pages/WelcomePage'
import { createFakeAuth } from '../test/fakeAuth'
import { AuthProvider } from './AuthProvider'
import type { TurnstileOptions } from './captcha'
import { CAPTCHA_LOAD_ERROR_MESSAGE } from './useCaptcha'

/** Stands in for Cloudflare's window.turnstile, so tests can "pass" the check. */
function installFakeTurnstile() {
  let options: TurnstileOptions | null = null
  const api = {
    render: vi.fn((_container: HTMLElement, renderOptions: TurnstileOptions) => {
      options = renderOptions
      return 'widget-1'
    }),
    reset: vi.fn(),
    remove: vi.fn(),
  }
  window.turnstile = api
  return {
    api,
    pass: (token: string) => act(() => options?.callback(token)),
  }
}

function renderPage(page: 'welcome' | 'signIn') {
  const auth = createFakeAuth('signedOut')
  render(
    <AuthProvider service={auth}>
      <MemoryRouter initialEntries={[page === 'welcome' ? '/welcome' : '/sign-in']}>
        <Routes>
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/sign-in" element={<SignInPage />} />
          <Route path="/ask" element={<p>Ask page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
  return auth
}

describe('bot protection (Cloudflare Turnstile)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    delete window.turnstile
  })

  it('is off without a site key: no check, buttons work as before', async () => {
    renderPage('welcome')

    expect(await screen.findByRole('button', { name: 'Try the demo' })).toBeEnabled()
    expect(screen.queryByTestId('captcha')).not.toBeInTheDocument()
  })

  describe('with a site key', () => {
    beforeEach(() => {
      vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'test-site-key')
    })

    it('starts the demo only after the check passes, sending its one-time token', async () => {
      const user = userEvent.setup()
      const turnstile = installFakeTurnstile()
      const auth = renderPage('welcome')

      const demoButton = await screen.findByRole('button', { name: 'Try the demo' })
      expect(demoButton).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Continue as guest' })).toBeDisabled()
      await waitFor(() => expect(turnstile.api.render).toHaveBeenCalledOnce())
      expect(turnstile.api.render.mock.calls[0][1].sitekey).toBe('test-site-key')

      turnstile.pass('token-1')
      await user.click(demoButton)

      expect(auth.startAnonymous).toHaveBeenCalledWith('demo', 'token-1')
      // The app opens, and the widget is cleaned up with the welcome page.
      expect(await screen.findByText('Ask page')).toBeInTheDocument()
      expect(turnstile.api.remove).toHaveBeenCalledWith('widget-1')
    })

    it('sends the token when signing in, and asks for a new check after a failed attempt', async () => {
      const user = userEvent.setup()
      const turnstile = installFakeTurnstile()
      const auth = renderPage('signIn')
      auth.signIn.mockRejectedValueOnce(new Error('The email or password is incorrect.'))

      await user.type(await screen.findByLabelText('Email'), 'reader@example.com')
      await user.type(screen.getByLabelText('Password'), 'wrong password')
      const submit = screen.getByRole('button', { name: 'Sign in' })
      expect(submit).toBeDisabled()

      await waitFor(() => expect(turnstile.api.render).toHaveBeenCalledOnce())
      turnstile.pass('token-1')
      await user.click(submit)

      expect(auth.signIn).toHaveBeenCalledWith('reader@example.com', 'wrong password', 'token-1')
      expect(await screen.findByRole('alert')).toHaveTextContent('The email or password is incorrect.')
      expect(turnstile.api.reset).toHaveBeenCalledWith('widget-1')
      // The used token is gone, so the button waits for the new check.
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled()
    })

    it("explains when Cloudflare's script can't load (e.g. blocked)", async () => {
      renderPage('welcome')

      const script = await waitFor(() => {
        const element = document.head.querySelector<HTMLScriptElement>(
          'script[src^="https://challenges.cloudflare.com/turnstile/"]',
        )
        expect(element).not.toBeNull()
        return element!
      })
      act(() => script.dispatchEvent(new Event('error')))

      expect(await screen.findByRole('alert')).toHaveTextContent(CAPTCHA_LOAD_ERROR_MESSAGE)
      script.remove()
    })
  })
})
