import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from './App'

/** Renders the whole app as if the browser had opened `path`. */
function renderAppAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

function expectAskPage() {
  expect(screen.getByRole('heading', { level: 1, name: 'Ask your documents' })).toBeInTheDocument()
}

function expectDocumentsPage() {
  expect(screen.getByRole('heading', { level: 1, name: 'Documents' })).toBeInTheDocument()
}

describe('App routing', () => {
  it('redirects / to the Ask page', () => {
    renderAppAt('/')

    expectAskPage()
    expect(screen.getByRole('link', { name: 'Ask' })).toHaveAttribute('aria-current', 'page')
  })

  it('shows the Ask page at /ask', () => {
    renderAppAt('/ask')

    expectAskPage()
    expect(screen.getByRole('textbox', { name: 'Your question' })).toBeInTheDocument()
  })

  it('shows the Documents page at /documents', () => {
    renderAppAt('/documents')

    expectDocumentsPage()
    expect(screen.getByRole('heading', { level: 2, name: 'Your documents' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Documents' })).toHaveAttribute('aria-current', 'page')
  })

  it('shows a not found page for unknown URLs, inside the app layout', async () => {
    const user = userEvent.setup()
    renderAppAt('/does-not-exist')

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Go to Ask' }))

    expectAskPage()
  })

  it('switches pages using the sidebar links', async () => {
    const user = userEvent.setup()
    renderAppAt('/ask')

    await user.click(screen.getByRole('link', { name: 'Documents' }))
    expectDocumentsPage()

    await user.click(screen.getByRole('link', { name: 'Ask' }))
    expectAskPage()
  })
})
