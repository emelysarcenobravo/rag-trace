import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { NETWORK_ERROR_MESSAGE } from '../api/client'
import { NOT_PDF_MESSAGE } from '../api/upload'
import { makeDocument } from '../components/documents/testData'
import { makeUploadResult } from '../components/documents/uploadTestData'
import { AuthProvider } from '../auth/AuthProvider'
import { AskSessionProvider } from '../state/AskSessionProvider'
import { createFakeAuth, type FakeAuth } from '../test/fakeAuth'
import { jsonResponse, mockApi, mockedFetch } from '../test/http'
import { installFakeXhr, makePdfFile } from '../test/xhr'
import { DocumentsPage } from './DocumentsPage'

/** The page needs sign-in (demo hides uploads), a router (links), and the Ask session. */
function renderPage(auth: FakeAuth = createFakeAuth('guest')) {
  return render(
    <AuthProvider service={auth}>
      <MemoryRouter>
        <AskSessionProvider>
          <DocumentsPage />
        </AskSessionProvider>
      </MemoryRouter>
    </AuthProvider>,
  )
}

const DOCUMENTS = [
  makeDocument({ id: '1', filename: 'report.pdf', status: 'completed', chunk_count: 4 }),
  makeDocument({ id: '2', filename: 'blank.pdf', status: 'uploaded', chunk_count: 0 }),
]

describe('DocumentsPage', () => {
  it('loads documents from GET /documents and shows their real statuses', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse(DOCUMENTS))
    renderPage()

    expect(screen.getByRole('status')).toHaveTextContent('Loading documents…')

    const list = await screen.findByRole('list', { name: 'Documents' })
    const [completed, uploaded] = within(list).getAllByRole('listitem')

    expect(within(completed).getByText('Ready')).toBeInTheDocument()
    expect(within(completed).getByText('4 chunks')).toBeInTheDocument()
    expect(within(uploaded).getByText('Uploaded', { selector: 'span' })).toBeInTheDocument()
    expect(within(uploaded).queryByText('Ready')).not.toBeInTheDocument()
    expect(screen.getByText('2 documents')).toBeInTheDocument()
    expect(mockedFetch().mock.calls[0][0]).toBe('http://localhost:8000/documents')
  })

  it('shows the empty state when the backend returns no documents', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse([]))
    renderPage()

    expect(await screen.findByRole('heading', { name: 'No documents yet' })).toBeInTheDocument()
  })

  it('shows the backend error message and recovers with "Try again"', async () => {
    const user = userEvent.setup()
    mockedFetch()
      .mockResolvedValueOnce(jsonResponse({ detail: 'Unable to retrieve documents.' }, 503))
      .mockResolvedValueOnce(jsonResponse(DOCUMENTS))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to retrieve documents.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('list', { name: 'Documents' })).toBeInTheDocument()
    expect(mockedFetch()).toHaveBeenCalledTimes(2)
  })

  it('explains a connection failure when the backend is not running', async () => {
    mockedFetch().mockRejectedValueOnce(new TypeError('Failed to fetch'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE)
  })

  it('shows an error instead of guessing when the response format is unexpected', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse([{ ...DOCUMENTS[0], status: 'done' }]))
    renderPage()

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
    renderPage()

    expect(await screen.findByText('Processing', { selector: 'span' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Refresh' }))

    expect(await screen.findByText('Ready')).toBeInTheDocument()
    expect(mockedFetch()).toHaveBeenCalledTimes(2)
  })

  it('disables Refresh while loading', () => {
    mockedFetch().mockReturnValueOnce(new Promise(() => {}))
    renderPage()

    expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled()
  })
})

describe('DocumentsPage uploads', () => {
  it('uploads a PDF, shows progress, then shows it in the list as Ready', async () => {
    const xhr = installFakeXhr()
    const uploaded = makeDocument({ id: 'doc-new', filename: 'report.pdf', status: 'completed' })
    let listCalls = 0
    mockApi({ 'GET /documents': () => jsonResponse(++listCalls === 1 ? [] : [uploaded]) })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('No documents yet')

    await user.upload(screen.getByLabelText('PDF file'), makePdfFile('report.pdf'))
    expect(await screen.findByRole('progressbar', { name: 'Uploading report.pdf' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choose a PDF' })).toBeDisabled()

    act(() => xhr.last().progress(100, 100))
    expect(screen.getByRole('progressbar', { name: 'Processing report.pdf' })).toBeInTheDocument()

    act(() => xhr.last().respond(201, makeUploadResult({ filename: 'report.pdf' })))

    expect(await screen.findByText(/is ready to search: 12 pages, 30 passages/)).toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'Documents' })
    expect(within(list).getByText('report.pdf')).toBeInTheDocument()
    expect(within(list).getByText('Ready')).toBeInTheDocument()
    expect(listCalls).toBe(2) // the list was refreshed after the upload
    expect(screen.getByRole('button', { name: 'Choose a PDF' })).toBeEnabled()
  })

  it('rejects a non-PDF in the browser without contacting the backend', async () => {
    const xhr = installFakeXhr()
    mockApi({ 'GET /documents': () => jsonResponse([]) })
    const user = userEvent.setup({ applyAccept: false })
    renderPage()

    await user.upload(screen.getByLabelText('PDF file'), new File(['hi'], 'notes.txt'))

    expect(await screen.findByRole('alert')).toHaveTextContent(NOT_PDF_MESSAGE)
    expect(xhr.count()).toBe(0)
  })

  it("shows the backend's reason when it rejects the file", async () => {
    const xhr = installFakeXhr()
    mockApi({ 'GET /documents': () => jsonResponse([]) })
    const user = userEvent.setup()
    renderPage()

    await user.upload(screen.getByLabelText('PDF file'), makePdfFile('locked.pdf'))
    await waitFor(() => expect(xhr.count()).toBe(1))
    act(() => xhr.last().respond(400, { detail: 'Password-protected PDFs are not supported.' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't upload locked.pdf. Password-protected PDFs are not supported.",
    )
  })
})

describe('DocumentsPage in the demo', () => {
  it('is read-only and offers switching to a guest workspace', async () => {
    mockApi({ 'GET /documents': () => jsonResponse([]) })
    const user = userEvent.setup()
    const auth = createFakeAuth('demo')
    renderPage(auth)

    expect(await screen.findByText(/The demo is read-only/)).toBeInTheDocument()
    expect(screen.queryByLabelText('PDF file')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Upload your own PDFs' }))

    expect(auth.setWorkspace).toHaveBeenCalledWith('guest')
    expect(await screen.findByRole('button', { name: 'Choose a PDF' })).toBeInTheDocument()
  })
})
