import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Citation, Source } from '../../types/question'
import { CitationList } from './CitationList'
import { makeCitation, makeSource } from './testData'

function renderList(citations: Citation[], sources: Source[] = [makeSource()]) {
  return render(<CitationList turnId="turn-1" citations={citations} sources={sources} />)
}

function cards() {
  return within(screen.getByRole('region', { name: 'Sources' })).getAllByRole('listitem')
}

describe('CitationList', () => {
  it('shows the number, filename, page, match score, and quote returned by the backend', () => {
    renderList([makeCitation()])

    const [card] = cards()
    expect(card).toHaveAttribute('id', 'turn-1-source-1')
    expect(card).toHaveTextContent('Source 1')
    expect(card).toHaveTextContent('report.pdf')
    expect(card).toHaveTextContent('Page 4')
    expect(card).toHaveTextContent('82% match')
    expect(within(card).getByText('Revenue increased 12% year over year.').tagName).toBe(
      'BLOCKQUOTE',
    )
  })

  it('sits in its own labeled section with a count, apart from the answer', () => {
    renderList([makeCitation(), makeCitation({ source: 2, chunk_id: 'chunk-2' })])

    expect(screen.getByRole('heading', { name: /Sources/ })).toHaveTextContent('2 cited passages')
  })

  it('orders citations by number so they match the [n] markers', () => {
    renderList([
      makeCitation({ source: 3, chunk_id: 'chunk-3', filename: 'c.pdf' }),
      makeCitation({ source: 1, chunk_id: 'chunk-1', filename: 'a.pdf' }),
    ])

    expect(cards().map((card) => card.id)).toEqual(['turn-1-source-1', 'turn-1-source-3'])
  })

  it('renders nothing when there are no citations', () => {
    const { container } = renderList([])

    expect(container).toBeEmptyDOMElement()
  })
})

describe('CitationList with missing metadata', () => {
  it('says the page was not recorded instead of inventing one', () => {
    renderList([makeCitation({ page_number: null })])

    const [card] = cards()
    expect(card).toHaveTextContent('Page not recorded')
    expect(card).not.toHaveTextContent(/Page \d/)
  })

  it('leaves out the match score when no retrieved passage matches the citation', () => {
    renderList([makeCitation({ chunk_id: 'chunk-unknown' })])

    expect(cards()[0]).not.toHaveTextContent('% match')
  })

  it('says no excerpt was returned when the quote is blank', () => {
    renderList([makeCitation({ quote: '   ' })])

    expect(cards()[0]).toHaveTextContent('No excerpt was returned for this source.')
    expect(screen.queryByRole('blockquote')).not.toBeInTheDocument()
  })

  it('says the filename is not available when it is blank', () => {
    renderList([makeCitation({ filename: '' })])

    expect(cards()[0]).toHaveTextContent('Filename not available')
  })
})
