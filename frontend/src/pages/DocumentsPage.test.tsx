import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { NETWORK_ERROR_MESSAGE } from '../api/client'
import { makeDocument } from '../components/documents/testData'
import { jsonResponse, mockedFetch } from '../test/http'
import { DocumentsPage } from './DocumentsPage'

const DOCUMENTS = [
  makeDocument({ id: '1', filename: 'report.pdf', status: 'completed', chunk_count: 4 }),
  makeDocument({ id: '2', filename: 'blank.pdf', status: 'uploaded', chunk_count: 0 }),
]

describe('DocumentsPage', () => {
  it('loads documents from GET /documents and shows their real statuses', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse(DOCUMENTS))
    render(<DocumentsPage />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading documents…')

    const list = await screen.findByRole('list', { name: 'Documents' })
    const [completed, uploaded] = within(list).getAllByRole('listitem')

    expect(within(completed).getByText('Ready')).toBeInTheDocument()
    expect(within(completed).getByText('4 chunks')).toBeInTheDocument()
    expect(within(uploaded).getByText('Uploaded', { selector: 'span' })).toBeInTheDocument()
    expect(within(uploaded).queryByText('Ready')).not.toBeInTheDocument()
    expect(screen.getByText('2 documents · Uploading from the browser is coming soon.')).toBeInTheDocument()
    expect(mockedFetch().mock.calls[0][0]).toBe('http://localhost:8000/documents')
  })

  it('shows the empty state when the backend returns no documents', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse([]))
    render(<DocumentsPage />)

    expect(await screen.findByRole('heading', { name: 'No documents yet' })).toBeInTheDocument()
  })

  it('shows the backend error message and recovers with "Try again"', async () => {
    const user = userEvent.setup()
    mockedFetch()
      .mockResolvedValueOnce(jsonResponse({ detail: 'Unable to retrieve documents.' }, 503))
      .mockResolvedValueOnce(jsonResponse(DOCUMENTS))
    render(<DocumentsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to retrieve documents.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('list', { name: 'Documents' })).toBeInTheDocument()
    expect(mockedFetch()).toHaveBeenCalledTimes(2)
  })

  it('explains a connection failure when the backend is not running', async () => {
    mockedFetch().mockRejectedValueOnce(new TypeError('Failed to fetch'))
    render(<DocumentsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE)
  })

  it('shows an error instead of guessing when the response format is unexpected', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse([{ ...DOCUMENTS[0], status: 'done' }]))
    render(<DocumentsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Received an unexpected response from the server.',
    )
    expect(screen.queryByText('Ready')).not.toBeInTheDocument()
  })

  it('Refresh fetches the latest statuses from the backend', async () => {
    const user = userEvent.setup()
    mockedFetch()
      .mockResolvedValueOnce(jsonResponse([makeDocument({ status: 'processing' })]))
      .mockResolvedValueOnce(jsonResponse([makeDocument({ status: 'completed' })]))
    render(<DocumentsPage />)

    expect(await screen.findByText('Processing', { selector: 'span' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Refresh' }))

    expect(await screen.findByText('Ready')).toBeInTheDocument()
    expect(mockedFetch()).toHaveBeenCalledTimes(2)
  })

  it('disables Refresh while loading', () => {
    mockedFetch().mockReturnValueOnce(new Promise(() => {}))
    render(<DocumentsPage />)

    expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled()
  })
})
