import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ConversationTurn } from '../../hooks/useConversation'
import { Conversation } from './Conversation'
import { makeAnswer } from './testData'

const TURNS: ConversationTurn[] = [
  { id: 'turn-1', question: 'First?', response: { status: 'success', data: makeAnswer() } },
  { id: 'turn-2', question: 'Second?', response: { status: 'loading' } },
]

/** jsdom has no scrolling, so record the calls instead. */
function spyOnScroll() {
  const scrollIntoView = vi.fn()
  Element.prototype.scrollIntoView = scrollIntoView
  return scrollIntoView
}

function preferReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: reduce && query === '(prefers-reduced-motion: reduce)' })),
  )
}

describe('Conversation', () => {
  afterEach(() => {
    // @ts-expect-error -- remove the test-only method again.
    delete Element.prototype.scrollIntoView
  })

  it('lists every question and answer in a labelled log', () => {
    spyOnScroll()
    render(<Conversation turns={TURNS} onRetry={vi.fn()} />)

    const log = screen.getByRole('log', { name: 'Conversation' })
    // One list item per turn (citations inside answers have their own lists).
    expect(log.querySelectorAll(':scope > ol > li')).toHaveLength(2)
    expect(screen.getByText('First?')).toBeInTheDocument()
    expect(screen.getByText('Second?')).toBeInTheDocument()
  })

  it('scrolls the newest question into view smoothly', () => {
    const scrollIntoView = spyOnScroll()
    preferReducedMotion(false)
    render(<Conversation turns={TURNS} onRetry={vi.fn()} />)

    expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'smooth', block: 'start' })
    expect(scrollIntoView.mock.contexts.at(-1)).toHaveTextContent('Second?')
  })

  it('jumps without animation when the user prefers reduced motion', () => {
    const scrollIntoView = spyOnScroll()
    preferReducedMotion(true)
    render(<Conversation turns={TURNS} onRetry={vi.fn()} />)

    expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'auto', block: 'start' })
  })
})
