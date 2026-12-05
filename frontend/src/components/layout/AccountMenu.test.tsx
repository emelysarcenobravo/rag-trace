import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import { askSessionStorageKey } from '../../state/askSession'
import { createFakeAuth, type FakeAuth } from '../../test/fakeAuth'
import { AccountMenu } from './AccountMenu'

async function renderMenu(auth: FakeAuth) {
  render(
    <AuthProvider service={auth}>
      <AccountMenu />
    </AuthProvider>,
  )
  await screen.findByRole('button')
}

describe('AccountMenu', () => {
  it.each([
    ['demo', 'Demo', 'Exit demo'],
    ['guest', 'Guest', 'End guest session'],
    ['account', 'Account', 'Sign out'],
  ] as const)('shows the %s mode and how to leave it', async (mode, badge, leave) => {
    await renderMenu(createFakeAuth(mode))

    expect(screen.getByText(badge)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: leave })).toBeInTheDocument()
  })

  it("shows an account's email", async () => {
    await renderMenu(createFakeAuth('account'))

    expect(screen.getByText('reader@example.com')).toBeInTheDocument()
  })

  it('clears saved conversations even if signing out fails on the server', async () => {
    const user = userEvent.setup()
    const auth = createFakeAuth('guest')
    auth.signOut.mockRejectedValueOnce(new Error('Network down'))
    window.sessionStorage.setItem(askSessionStorageKey('user-guest'), '{}')
    await renderMenu(auth)

    await user.click(screen.getByRole('button', { name: 'End guest session' }))

    expect(window.sessionStorage.length).toBe(0)
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't sign out.")
  })

  it('renders nothing when signed out', () => {
    const { container } = render(
      <AuthProvider service={createFakeAuth('signedOut')}>
        <AccountMenu />
      </AuthProvider>,
    )

    expect(container).toBeEmptyDOMElement()
  })
})
