import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { Sidebar } from './Sidebar'

function renderSidebar(initialPath: string, onNavigate?: () => void) {
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Sidebar onNavigate={onNavigate} />
    </MemoryRouter>,
  )
}

describe('Sidebar', () => {
  it('renders a labelled navigation with a link to every page', () => {
    renderSidebar('/ask')

    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ask' })).toHaveAttribute('href', '/ask')
    expect(screen.getByRole('link', { name: 'Documents' })).toHaveAttribute('href', '/documents')
  })

  it('marks only the link for the current URL with aria-current="page"', () => {
    renderSidebar('/documents')

    expect(screen.getByRole('link', { name: 'Documents' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Ask' })).not.toHaveAttribute('aria-current')
  })

  it('calls onNavigate when a link is clicked', async () => {
    const user = userEvent.setup()
    const handleNavigate = vi.fn()
    renderSidebar('/ask', handleNavigate)

    await user.click(screen.getByRole('link', { name: 'Documents' }))

    expect(handleNavigate).toHaveBeenCalledTimes(1)
  })
})
