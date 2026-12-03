import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AnswerText } from './AnswerText'

describe('AnswerText', () => {
  it('turns cited [n] markers into links to the citation card', () => {
    render(
      <AnswerText turnId="turn-1" answer="Revenue grew [1] and costs fell [2]." citedSources={new Set([1, 2])} />,
    )

    expect(screen.getByRole('link', { name: 'Source 1' })).toHaveAttribute('href', '#turn-1-source-1')
    expect(screen.getByRole('link', { name: 'Source 2' })).toHaveAttribute('href', '#turn-1-source-2')
  })

  it('leaves markers without a citation as plain text', () => {
    render(<AnswerText turnId="turn-1" answer="See [1] and [9]." citedSources={new Set([1])} />)

    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getByText(/\[9\]/)).toBeInTheDocument()
  })

  it('keeps the surrounding text intact', () => {
    const { container } = render(
      <AnswerText turnId="t" answer="Before [1] after." citedSources={new Set([1])} />,
    )

    expect(container).toHaveTextContent('Before 1 after.')
  })

  it('splits blank-line-separated text into paragraphs', () => {
    const { container } = render(
      <AnswerText turnId="t" answer={'First paragraph.\n\nSecond paragraph.'} citedSources={new Set()} />,
    )

    expect(container.querySelectorAll('p')).toHaveLength(2)
  })
})
