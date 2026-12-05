import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { requestJson } from '../api/client'
import { createFakeAuth, TEST_ACCESS_TOKEN } from '../test/fakeAuth'
import { jsonResponse, mockedFetch } from '../test/http'
import { useAuth } from './authContext'
import { AuthProvider } from './AuthProvider'

function Status() {
  const { state } = useAuth()
  return <p>{state.status === 'signedIn' ? `signed in as ${state.mode}` : state.status}</p>
}

describe('AuthProvider', () => {
  it('starts loading, then reports the saved session and its mode', async () => {
    render(
      <AuthProvider service={createFakeAuth('demo')}>
        <Status />
      </AuthProvider>,
    )

    expect(screen.getByText('loading')).toBeInTheDocument()
    expect(await screen.findByText('signed in as demo')).toBeInTheDocument()
  })

  it('follows session changes, such as signing out', async () => {
    const auth = createFakeAuth('account')
    render(
      <AuthProvider service={auth}>
        <Status />
      </AuthProvider>,
    )
    await screen.findByText('signed in as account')

    await auth.signOut()

    expect(await screen.findByText('signedOut')).toBeInTheDocument()
  })

  it('treats an unreadable saved session as signed out', async () => {
    const auth = createFakeAuth('guest')
    auth.getSession.mockRejectedValueOnce(new Error('Corrupt storage'))
    render(
      <AuthProvider service={auth}>
        <Status />
      </AuthProvider>,
    )

    expect(await screen.findByText('signedOut')).toBeInTheDocument()
  })

  it('sends the access token with API requests, and none after signing out', async () => {
    const auth = createFakeAuth('guest')
    render(
      <AuthProvider service={auth}>
        <Status />
      </AuthProvider>,
    )
    await screen.findByText('signed in as guest')
    mockedFetch().mockImplementation(() => Promise.resolve(jsonResponse([])))

    await requestJson('/documents')
    expect(mockedFetch().mock.calls[0][1]?.headers).toMatchObject({
      Authorization: `Bearer ${TEST_ACCESS_TOKEN}`,
    })

    await auth.signOut()
    await waitFor(() => expect(screen.getByText('signedOut')).toBeInTheDocument())
    await requestJson('/documents')
    expect(mockedFetch().mock.calls[1][1]?.headers).not.toHaveProperty('Authorization')
  })
})
