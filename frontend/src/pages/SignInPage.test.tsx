import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AuthProvider } from '../auth/AuthProvider'
import { INVALID_CREDENTIALS_MESSAGE } from '../auth/supabaseAuthService'
import { createFakeAuth, type FakeAuth } from '../test/fakeAuth'
import { SignInPage } from './SignInPage'

async function renderSignIn(auth: FakeAuth = createFakeAuth('signedOut')) {
  render(
    <AuthProvider service={auth}>
      <MemoryRouter initialEntries={['/sign-in']}>
        <Routes>
          <Route path="/sign-in" element={<SignInPage />} />
          <Route path="/ask" element={<p>Ask page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
  await screen.findByRole('heading', { level: 1 })
  return auth
}

async function fillIn(email: string, password: string) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Password'), password)
  return user
}

describe('SignInPage', () => {
  it('signs in with email and password and opens the app', async () => {
    const auth = await renderSignIn()

    const user = await fillIn('reader@example.com', 'correct horse')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(auth.signIn).toHaveBeenCalledWith('reader@example.com', 'correct horse', null)
    expect(await screen.findByText('Ask page')).toBeInTheDocument()
  })

  it('shows why signing in failed', async () => {
    const auth = createFakeAuth('signedOut')
    auth.signIn.mockRejectedValueOnce(new Error('The email or password is incorrect.'))
    await renderSignIn(auth)

    const user = await fillIn('reader@example.com', 'wrong password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The email or password is incorrect.')
  })

  it('creates an account after switching modes', async () => {
    const auth = await renderSignIn()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Create an account' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Create your account')
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('At least 8 characters.')

    await fillIn('new@example.com', 'long enough')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(auth.signUp).toHaveBeenCalledWith('new@example.com', 'long enough', null)
    expect(await screen.findByText('Ask page')).toBeInTheDocument()
  })

  it('explains a too-short password before contacting the server', async () => {
    const auth = await renderSignIn()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Create an account' }))

    await fillIn('new@example.com', 'short')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(
      expect.stringContaining('Use at least 8 characters.'),
    )
    expect(auth.signUp).not.toHaveBeenCalled()
  })

  it('asks the user to confirm their email when the server requires it', async () => {
    const auth = createFakeAuth('signedOut')
    auth.signUp.mockResolvedValueOnce({ needsEmailConfirmation: true })
    await renderSignIn(auth)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Create an account' }))

    await fillIn('new@example.com', 'long enough')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument()
    expect(screen.getByText('new@example.com')).toBeInTheDocument()
  })

  it('lets a guest sign in to an account', async () => {
    const auth = await renderSignIn(createFakeAuth('guest'))

    const user = await fillIn('reader@example.com', 'correct horse')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(auth.signIn).toHaveBeenCalled()
    expect(await screen.findByText('Ask page')).toBeInTheDocument()
  })

  it('after a failed sign-in, offers to create an account with the same email', async () => {
    const auth = createFakeAuth('signedOut')
    auth.signIn.mockRejectedValueOnce(new Error(INVALID_CREDENTIALS_MESSAGE))
    await renderSignIn(auth)

    const user = await fillIn('new@example.com', 'some password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await user.click(await screen.findByRole('button', { name: 'Create one with this email' }))

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Create your account')
    expect(screen.getByLabelText('Email')).toHaveValue('new@example.com')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not offer sign-up for other errors, such as a network failure', async () => {
    const auth = createFakeAuth('signedOut')
    auth.signIn.mockRejectedValueOnce(new Error("Couldn't reach the sign-in service."))
    await renderSignIn(auth)

    const user = await fillIn('reader@example.com', 'some password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create one with this email' })).not.toBeInTheDocument()
  })
})
