import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ConversationTurn } from '../../hooks/useConversation'
import { AssistantMessage, UserMessage } from './Messages'
import { makeAnswer, makeCitation } from './testData'

function turnWith(response: ConversationTurn['response']): ConversationTurn {
  return { id: 'turn-1', question: 'How did revenue change?', response }
}

describe('UserMessage', () => {
  it('shows the question and labels it for screen readers', () => {
    const { container } = render(<UserMessage question="How did revenue change?" />)

    expect(container).toHaveTextContent('You asked: How did revenue change?')
  })
})

describe('AssistantMessage', () => {
  it('shows a loading indicator while answering', () => {
    render(<AssistantMessage turn={turnWith({ status: 'loading' })} onRetry={vi.fn()} />)

    expect(screen.getByRole('status')).toHaveTextContent('Searching your documents…')
  })

  it('shows the error and retries this turn', async () => {
    const user = userEvent.setup()
    const handleRetry = vi.fn()
    render(
      <AssistantMessage
        turn={turnWith({ status: 'error', error: 'Unable to generate an answer.' })}
        onRetry={handleRetry}
      />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Unable to generate an answer.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(handleRetry).toHaveBeenCalledWith('turn-1')
  })

  it('shows the answer with linked citations and their sources', () => {
    render(
      <AssistantMessage turn={turnWith({ status: 'success', data: makeAnswer() })} onRetry={vi.fn()} />,
    )

    expect(screen.getByText(/Revenue grew 12%/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Source 1' })).toHaveAttribute('href', '#turn-1-source-1')

    const sources = screen.getByRole('region', { name: 'Sources' })
    const card = within(sources).getByRole('listitem')
    expect(card).toHaveAttribute('id', 'turn-1-source-1')
    expect(card).toHaveTextContent('report.pdf')
    expect(card).toHaveTextContent('Page 4')
    expect(card).toHaveTextContent('Revenue increased 12% year over year.')
  })

  it('lists every retrieved passage with page and match score inside a collapsible section', async () => {
    const user = userEvent.setup()
    render(
      <AssistantMessage turn={turnWith({ status: 'success', data: makeAnswer() })} onRetry={vi.fn()} />,
    )

    const summary = screen.getByText('Show all 2 retrieved passages')
    const details = summary.closest('details')
    expect(details).not.toHaveAttribute('open')

    await user.click(summary)

    expect(details).toHaveAttribute('open')
    expect(details).toHaveTextContent('82% match')
    expect(details).toHaveTextContent('notes.pdf')
    expect(details).toHaveTextContent('Page not recorded')
  })

  it('shows a "no relevant information" answer without a sources section', () => {
    render(
      <AssistantMessage
        turn={turnWith({
          status: 'success',
          data: {
            answer: "I couldn't find relevant information in the available documents.",
            citations: [],
            sources: [],
          },
        })}
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByText(/couldn't find relevant information/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Sources' })).not.toBeInTheDocument()
    expect(screen.queryByText(/retrieved passage/)).not.toBeInTheDocument()
  })

  it('shows "Page not recorded" for citations without a page number', () => {
    render(
      <AssistantMessage
        turn={turnWith({
          status: 'success',
          data: makeAnswer({ citations: [makeCitation({ page_number: null })] }),
        })}
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByRole('region', { name: 'Sources' })).toHaveTextContent('Page not recorded')
  })
})
