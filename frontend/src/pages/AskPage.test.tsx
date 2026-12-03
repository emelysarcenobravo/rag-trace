import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { makeAnswer } from '../components/research/testData'
import type { QuestionAsker } from '../hooks/useConversation'
import { MOCK_ERROR_MESSAGE } from '../mocks/questions'
import { AskPage } from './AskPage'

function renderAskPage({ asker, path = '/ask' }: { asker?: QuestionAsker; path?: string } = {}) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AskPage asker={asker} />
    </MemoryRouter>,
  )
}

describe('AskPage', () => {
  it('starts with an empty state, example questions, and a preview notice', () => {
    renderAskPage()

    expect(
      screen.getByRole('heading', { name: 'Ask anything about your documents' }),
    ).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Example questions' })).getAllByRole('button')).toHaveLength(3)
    expect(screen.getByRole('note')).toHaveTextContent('answers are sample responses')
    expect(screen.queryByRole('button', { name: 'New conversation' })).not.toBeInTheDocument()
  })

  it('puts an example question in the text box without sending it', async () => {
    const user = userEvent.setup()
    const asker = vi.fn<QuestionAsker>()
    renderAskPage({ asker })

    await user.click(screen.getByRole('button', { name: 'What are the key findings?' }))

    const textbox = screen.getByRole('textbox', { name: 'Your question' })
    expect(textbox).toHaveValue('What are the key findings?')
    expect(textbox).toHaveFocus()
    expect(asker).not.toHaveBeenCalled()
  })

  it('asks a question, shows loading, then the answer, and clears the text box', async () => {
    const user = userEvent.setup()
    let resolveAnswer!: (answer: ReturnType<typeof makeAnswer>) => void
    const asker = vi.fn<QuestionAsker>(
      () => new Promise((resolve) => (resolveAnswer = resolve)),
    )
    renderAskPage({ asker })

    await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'How did revenue change?{Enter}')

    const conversation = screen.getByRole('log', { name: 'Conversation' })
    expect(conversation).toHaveTextContent('You asked: How did revenue change?')
    expect(within(conversation).getByRole('status')).toHaveTextContent('Searching your documents…')
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Answering…' })).toBeDisabled()

    resolveAnswer(makeAnswer())

    expect(await within(conversation).findByRole('region', { name: 'Sources' })).toBeInTheDocument()
    expect(within(conversation).queryByRole('status')).not.toBeInTheDocument()
    expect(asker).toHaveBeenCalledWith({ question: 'How did revenue change?' })
  })

  it('shows an error with Try again, which re-asks the same question', async () => {
    const user = userEvent.setup()
    const asker = vi
      .fn<QuestionAsker>()
      .mockRejectedValueOnce(new Error(MOCK_ERROR_MESSAGE))
      .mockResolvedValueOnce(makeAnswer())
    renderAskPage({ asker })

    await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Why?{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent(MOCK_ERROR_MESSAGE)

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('region', { name: 'Sources' })).toBeInTheDocument()
    expect(asker).toHaveBeenNthCalledWith(2, { question: 'Why?' })
  })

  it('"New conversation" clears the conversation', async () => {
    const user = userEvent.setup()
    renderAskPage({ asker: () => Promise.resolve(makeAnswer()) })

    await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Why?{Enter}')
    await screen.findByRole('region', { name: 'Sources' })

    await user.click(screen.getByRole('button', { name: 'New conversation' }))

    expect(screen.queryByRole('log')).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Ask anything about your documents' }),
    ).toBeInTheDocument()
  })

  it('uses the mock error scenario with ?mock=error', async () => {
    const user = userEvent.setup()
    renderAskPage({ path: '/ask?mock=error' })

    await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Why?{Enter}')

    // The mock waits ~1.2s to imitate a real request.
    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent(
      MOCK_ERROR_MESSAGE,
    )
  })
})
