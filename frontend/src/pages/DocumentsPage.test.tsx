import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { MOCK_DOCUMENTS } from '../mocks/documents'
import { DocumentsPage } from './DocumentsPage'

function renderPageAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <DocumentsPage />
    </MemoryRouter>,
  )
}

describe('DocumentsPage (mock data)', () => {
  it('shows loading, then the mock documents with a count', async () => {
    renderPageAt('/documents')

    expect(screen.getByRole('status')).toHaveTextContent('Loading documents…')

    const list = await screen.findByRole('list', { name: 'Documents' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(MOCK_DOCUMENTS.length)
    expect(screen.getByText(`${MOCK_DOCUMENTS.length} documents · PDF files up to 10 MB.`)).toBeInTheDocument()
  })

  it('shows the empty state with ?mock=empty', async () => {
    renderPageAt('/documents?mock=empty')

    expect(await screen.findByRole('heading', { name: 'No documents yet' })).toBeInTheDocument()
    expect(screen.getByText('PDF files up to 10 MB.')).toBeInTheDocument()
  })

  it('shows the error state with ?mock=error', async () => {
    renderPageAt('/documents?mock=error')

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load documents.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('stays loading with ?mock=loading', () => {
    renderPageAt('/documents?mock=loading')

    expect(screen.getByRole('status')).toHaveTextContent('Loading documents…')
  })

  it('falls back to mock documents for an unknown ?mock value', async () => {
    renderPageAt('/documents?mock=banana')

    expect(await screen.findByRole('list', { name: 'Documents' })).toBeInTheDocument()
  })
})
