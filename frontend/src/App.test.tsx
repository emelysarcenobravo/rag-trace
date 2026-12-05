import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from './App'
import { makeDocument } from './components/documents/testData'
import { makeAnswer } from './components/research/testData'
import { INTERRUPTED_ANSWER_MESSAGE } from './state/askSession'
import { makeUploadResult } from './components/documents/uploadTestData'
import { jsonResponse, mockApi } from './test/http'
import { installFakeXhr, makePdfFile } from './test/xhr'

/** Renders the whole app as if the browser had opened `path`. */
function renderAppAt(path: string) {
  return render(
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

describe('Browser tab titles', () => {
  it.each([
    ['/ask', 'Ask · RagTrace'],
    ['/documents', 'Documents · RagTrace'],
    ['/does-not-exist', 'Page not found · RagTrace'],
  ])('names the tab for %s', (path, title) => {
    renderAppAt(path)

    expect(document.title).toBe(title)
  })
})

const READY = makeDocument({ id: 'doc-ready', filename: 'report.pdf', status: 'completed' })

describe('Ask conversation across pages', () => {
  it('keeps the answers, the unsent question, and "Search in" after visiting Documents', async () => {
    mockApi({
      'GET /documents': () => jsonResponse([READY]),
      'POST /questions/ask': () => jsonResponse(makeAnswer()),
    })
    const user = userEvent.setup()
    renderAppAt('/ask')

    const select = screen.getByRole('combobox', { name: 'Search in' })
    await within(select).findByRole('option', { name: 'report.pdf' })
    await user.selectOptions(select, 'report.pdf')
    await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Why?{Enter}')
    await screen.findByRole('region', { name: 'Sources' })
    await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Next question')

    await user.click(screen.getByRole('link', { name: 'Documents' }))
    expectDocumentsPage()
    await user.click(screen.getByRole('link', { name: 'Ask' }))

    expect(screen.getByRole('region', { name: 'Sources' })).toBeInTheDocument()
    expect(screen.getByText('Searched in: report.pdf')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveValue('Next question')
    // The page was rebuilt, so look up the new "Search in" box.
    const selectAfterReturn = screen.getByRole('combobox', { name: 'Search in' })
    await within(selectAfterReturn).findByRole('option', { name: 'report.pdf' })
    expect(selectAfterReturn).toHaveValue('doc-ready')
  })

  it('shows an answer that arrived while you were on another page', async () => {
    let finishRequest!: () => void
    mockApi({
      'GET /documents': () => jsonResponse([READY]),
      'POST /questions/ask': () =>
        new Promise((resolve) => {
          finishRequest = () => resolve(jsonResponse(makeAnswer()))
        }),
    })
    const user = userEvent.setup()
    renderAppAt('/ask')

    await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Why?{Enter}')
    await user.click(screen.getByRole('link', { name: 'Documents' }))
    finishRequest()
    await user.click(screen.getByRole('link', { name: 'Ask' }))

    expect(await screen.findByRole('region', { name: 'Sources' })).toBeInTheDocument()
  })

  it('restores the conversation after a page refresh, and offers Try again for interrupted answers', async () => {
    let finishRequest!: () => void
    mockApi({
      'GET /documents': () => jsonResponse([READY]),
      'POST /questions/ask': () =>
        new Promise((resolve) => {
          finishRequest = () => resolve(jsonResponse(makeAnswer()))
        }),
    })
    const user = userEvent.setup()
    const firstVisit = renderAppAt('/ask')
    await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Why?{Enter}')

    // Refresh while the answer is still loading.
    firstVisit.unmount()
    renderAppAt('/ask')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(INTERRUPTED_ANSWER_MESSAGE)
    expect(screen.getByText('Why?')).toBeInTheDocument()

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    finishRequest()

    expect(await screen.findByRole('region', { name: 'Sources' })).toBeInTheDocument()
  })
})

describe('Upload then ask', () => {
  it('"Ask about this document" opens Ask with the new document selected', async () => {
    const xhr = installFakeXhr()
    const uploaded = makeDocument({ id: 'doc-new', filename: 'lease.pdf', status: 'completed' })
    let listCalls = 0
    mockApi({ 'GET /documents': () => jsonResponse(++listCalls === 1 ? [] : [uploaded]) })
    const user = userEvent.setup()
    renderAppAt('/documents')

    await user.upload(screen.getByLabelText('PDF file'), makePdfFile('lease.pdf'))
    await waitFor(() => expect(xhr.count()).toBe(1))
    act(() =>
      xhr.last().respond(201, makeUploadResult({ document_id: 'doc-new', filename: 'lease.pdf' })),
    )
    await user.click(await screen.findByRole('link', { name: 'Ask about this document' }))

    expectAskPage()
    const select = screen.getByRole('combobox', { name: 'Search in' })
    await within(select).findByRole('option', { name: 'lease.pdf' })
    expect(select).toHaveValue('doc-new')
  })
})
