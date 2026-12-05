import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { NETWORK_ERROR_MESSAGE } from '../api/client'
import { UNRELIABLE_ANSWER_MESSAGE } from '../api/questions'
import { makeDocument, makeSample } from '../components/documents/testData'
import { makeAnswer } from '../components/research/testData'
import { jsonResponse, mockApi, mockedFetch, sentBodies, type RouteHandler } from '../test/http'
import { AskSessionProvider } from '../state/AskSessionProvider'
import { AskPage } from './AskPage'

const READY = makeDocument({ id: 'doc-ready', filename: 'report.pdf', status: 'completed' })
const NOT_READY = makeDocument({ id: 'doc-blank', filename: 'blank.pdf', status: 'uploaded' })

function renderAskPage(routes: Record<string, RouteHandler>) {
  mockApi({ 'GET /documents': () => jsonResponse([READY, NOT_READY]), ...routes })
  render(
    <MemoryRouter initialEntries={['/ask']}>
      <AskSessionProvider>
        <AskPage />
      </AskSessionProvider>
    </MemoryRouter>,
  )
}

async function askViaKeyboard(question: string) {
  const user = userEvent.setup()
  await user.type(screen.getByRole('textbox', { name: 'Your question' }), `${question}{Enter}`)
  return user
}

describe('AskPage with the backend API (mocked)', () => {
  it('sends the question to POST /questions/ask and shows the answer with sources', async () => {
    let finishRequest!: () => void
    renderAskPage({
      'POST /questions/ask': () =>
        new Promise((resolve) => {
          finishRequest = () => resolve(jsonResponse(makeAnswer()))
        }),
    })

    await askViaKeyboard('How did revenue change?')

    const conversation = screen.getByRole('log', { name: 'Conversation' })
    expect(within(conversation).getByRole('status')).toHaveTextContent('Searching your documents…')
    expect(screen.getByRole('button', { name: 'Answering…' })).toBeDisabled()

    finishRequest()

    expect(await within(conversation).findByRole('region', { name: 'Sources' })).toBeInTheDocument()
    expect(within(conversation).getByRole('link', { name: 'Source 1' })).toBeInTheDocument()
    expect(sentBodies('POST', '/questions/ask')).toEqual([{ question: 'How did revenue change?' }])
  })

  it('offers only Ready documents in "Search in"', async () => {
    renderAskPage({})

    const select = screen.getByRole('combobox', { name: 'Search in' })
    expect(await within(select).findByRole('option', { name: 'report.pdf' })).toBeInTheDocument()
    expect(within(select).queryByRole('option', { name: 'blank.pdf' })).not.toBeInTheDocument()
    expect(select).toHaveValue('')
  })

  it('limits the question to the selected document and labels the question', async () => {
    const user = userEvent.setup()
    renderAskPage({ 'POST /questions/ask': () => jsonResponse(makeAnswer()) })

    const select = screen.getByRole('combobox', { name: 'Search in' })
    await within(select).findByRole('option', { name: 'report.pdf' })
    await user.selectOptions(select, 'report.pdf')
    await askViaKeyboard('Why?')

    expect(await screen.findByText('Searched in: report.pdf')).toBeInTheDocument()
    expect(sentBodies('POST', '/questions/ask')).toEqual([
      { question: 'Why?', document_id: 'doc-ready' },
    ])
  })

  it('shows a friendly error for a 400 and retries with the same document', async () => {
    let attempt = 0
    renderAskPage({
      'POST /questions/ask': () =>
        ++attempt === 1
          ? jsonResponse({ detail: 'Claude did not return valid JSON.' }, 400)
          : jsonResponse(makeAnswer()),
    })

    const user = userEvent.setup()
    const select = screen.getByRole('combobox', { name: 'Search in' })
    await within(select).findByRole('option', { name: 'report.pdf' })
    await user.selectOptions(select, 'report.pdf')
    await askViaKeyboard('Why?')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(UNRELIABLE_ANSWER_MESSAGE)
    expect(alert).not.toHaveTextContent('Claude')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('region', { name: 'Sources' })).toBeInTheDocument()
    expect(sentBodies('POST', '/questions/ask')).toEqual([
      { question: 'Why?', document_id: 'doc-ready' },
      { question: 'Why?', document_id: 'doc-ready' },
    ])
  })

  it("shows the backend's message when answering isn't configured (503)", async () => {
    renderAskPage({
      'POST /questions/ask': () =>
        jsonResponse({ detail: 'Question answering service is not configured.' }, 503),
    })

    await askViaKeyboard('Why?')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Question answering service is not configured.',
    )
  })

  it('explains a network failure', async () => {
    renderAskPage({
      'POST /questions/ask': () => Promise.reject(new TypeError('Failed to fetch')),
    })

    await askViaKeyboard('Why?')

    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE)
  })

  it('points to the Documents page when the backend has no Ready documents', async () => {
    renderAskPage({ 'GET /documents': () => jsonResponse([NOT_READY]) })

    expect(await screen.findByRole('heading', { name: 'No documents to search yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to Documents' })).toHaveAttribute('href', '/documents')
  })

  it('still lets you ask (all documents) if the document list fails to load', async () => {
    renderAskPage({
      'GET /documents': () => jsonResponse({ detail: 'Unable to retrieve documents.' }, 503),
      'POST /questions/ask': () => jsonResponse(makeAnswer()),
    })

    const select = screen.getByRole('combobox', { name: 'Search in' })
    expect(await screen.findByText(/Couldn't load your documents/)).toBeInTheDocument()
    expect(select).toBeEnabled()
    // Not knowing about documents isn't the same as having none.
    expect(screen.getByRole('heading', { name: 'Ask anything about your documents' })).toBeInTheDocument()

    await askViaKeyboard('Why?')
    expect(await screen.findByRole('region', { name: 'Sources' })).toBeInTheDocument()
  })

  it('"New conversation" clears the conversation', async () => {
    renderAskPage({ 'POST /questions/ask': () => jsonResponse(makeAnswer()) })

    const user = await askViaKeyboard('Why?')
    await screen.findByRole('region', { name: 'Sources' })
    await user.click(screen.getByRole('button', { name: 'New conversation' }))

    expect(screen.queryByRole('log')).not.toBeInTheDocument()
  })

  it('puts an example question in the text box without sending it', async () => {
    const user = userEvent.setup()
    renderAskPage({})

    await user.click(await screen.findByRole('button', { name: 'What are the key findings?' }))

    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveValue(
      'What are the key findings?',
    )
    expect(sentBodies('POST', '/questions/ask')).toEqual([])
    // Only GET requests (documents, sample credits) were made; nothing was asked.
    expect(mockedFetch().mock.calls.every(([, init]) => (init?.method ?? 'GET') === 'GET')).toBe(true)
  })

  it('suggests questions about the sample documents and selects the sample when one is picked', async () => {
    const user = userEvent.setup()
    const sampleDocument = makeDocument({
      id: 'doc-magi',
      filename: 'the-gift-of-the-magi.pdf',
      status: 'completed',
      is_demo: true,
    })
    renderAskPage({
      'GET /documents': () => jsonResponse([sampleDocument]),
      'GET /demo/samples': () => jsonResponse([makeSample()]),
    })

    const question = await screen.findByRole('button', {
      name: "What does Della sell to buy Jim's present? · The Gift of the Magi",
    })
    // "Search in" lists the sample by its title.
    const select = screen.getByRole('combobox', { name: 'Search in' })
    expect(within(select).getByRole('option', { name: 'The Gift of the Magi (sample)' })).toBeInTheDocument()

    await user.click(question)

    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveValue(
      "What does Della sell to buy Jim's present?",
    )
    expect(select).toHaveValue('doc-magi')
  })
})
