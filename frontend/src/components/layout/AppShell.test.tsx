import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import { createFakeAuth } from '../../test/fakeAuth'
import { AppShell } from './AppShell'

/** Renders AppShell as a layout route with two simple test pages. */
function renderShell() {
  render(
    <AuthProvider service={createFakeAuth('guest')}>
      <MemoryRouter initialEntries={['/ask']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/ask" element={<p>Ask content</p>} />
            <Route path="/documents" element={<p>Documents content</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
}

describe('AppShell', () => {
  it('renders the brand, the current page in main, and a skip link', () => {
    renderShell()

    expect(screen.getByText('RagTrace')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveTextContent('Ask content')
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveAttribute(
      'href',
      '#main-content',
    )
  })

  it('keeps the mobile navigation closed initially', () => {
    renderShell()

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open navigation' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('opens the mobile navigation from the menu button', async () => {
    const user = userEvent.setup()
    renderShell()

    await user.click(screen.getByRole('button', { name: 'Open navigation' }))

    const dialog = screen.getByRole('dialog', { name: 'Navigation' })
    expect(within(dialog).getByRole('link', { name: 'Documents' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open navigation' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('closes on Escape and returns focus to the menu button', async () => {
    const user = userEvent.setup()
    renderShell()
    const menuButton = screen.getByRole('button', { name: 'Open navigation' })

    await user.click(menuButton)
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(menuButton).toHaveFocus()
  })

  it('closes with the close button', async () => {
    const user = userEvent.setup()
    renderShell()

    await user.click(screen.getByRole('button', { name: 'Open navigation' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Close navigation' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('navigates and closes when a page is chosen in the mobile menu', async () => {
    const user = userEvent.setup()
    renderShell()

    await user.click(screen.getByRole('button', { name: 'Open navigation' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'Documents' }))

    expect(screen.getByRole('main')).toHaveTextContent('Documents content')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('makes the page behind the open menu inert, so Tab stays inside the menu', async () => {
    const user = userEvent.setup()
    renderShell()
    const main = screen.getByRole('main')

    expect(main.closest('[inert]')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Open navigation' }))
    expect(main.closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('dialog').closest('[inert]')).toBeNull()

    await user.keyboard('{Escape}')
    expect(main.closest('[inert]')).toBeNull()
  })

  it('returns focus to the menu button after closing with the close button', async () => {
    const user = userEvent.setup()
    renderShell()
    const menuButton = screen.getByRole('button', { name: 'Open navigation' })

    await user.click(menuButton)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close navigation' }))

    expect(menuButton).toHaveFocus()
  })

  it('closes the menu when the screen becomes wide enough to show the sidebar', async () => {
    const listeners = new Set<() => void>()
    const wideScreen = {
      matches: false,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }
    vi.stubGlobal('matchMedia', vi.fn(() => wideScreen))
    const user = userEvent.setup()
    renderShell()

    await user.click(screen.getByRole('button', { name: 'Open navigation' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    // Simulate rotating a phone or widening the window past the md breakpoint.
    wideScreen.matches = true
    act(() => listeners.forEach((listener) => listener()))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('main').closest('[inert]')).toBeNull()
  })
})
