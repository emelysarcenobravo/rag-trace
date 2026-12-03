import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DocumentLibrary } from './DocumentLibrary'
import { makeDocument } from './testData'

describe('DocumentLibrary', () => {
  it('shows a loading status while loading', () => {
    render(<DocumentLibrary state={{ status: 'loading' }} onRetry={() => {}} />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading documents…')
    expect(screen.queryByRole('list', { name: 'Documents' })).not.toBeInTheDocument()
  })

  it('shows the error message and retries on request', async () => {
    const user = userEvent.setup()
    const handleRetry = vi.fn()
    render(
      <DocumentLibrary state={{ status: 'error', error: 'Server unavailable.' }} onRetry={handleRetry} />,
    )

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load documents")
    expect(alert).toHaveTextContent('Server unavailable.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(handleRetry).toHaveBeenCalledTimes(1)
  })

  it('shows an empty state when there are no documents', () => {
    render(<DocumentLibrary state={{ status: 'success', data: [] }} onRetry={() => {}} />)

    expect(screen.getByRole('heading', { name: 'No documents yet' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Documents' })).not.toBeInTheDocument()
  })

  it('lists every document', () => {
    const documents = [
      makeDocument({ id: '1', filename: 'first.pdf' }),
      makeDocument({ id: '2', filename: 'second.pdf' }),
    ]
    render(<DocumentLibrary state={{ status: 'success', data: documents }} onRetry={() => {}} />)

    const list = screen.getByRole('list', { name: 'Documents' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getByRole('heading', { name: 'first.pdf' })).toBeInTheDocument()
    expect(within(list).getByRole('heading', { name: 'second.pdf' })).toBeInTheDocument()
  })
})
