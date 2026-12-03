import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { RetrievedSources } from './RetrievedSources'
import { makeCitation, makeSource } from './testData'

describe('RetrievedSources', () => {
  it('lists every passage in ranked order and marks which ones the answer cited', () => {
    render(
      <RetrievedSources
        sources={[
          makeSource(),
          makeSource({ chunk_id: 'chunk-2', filename: 'notes.pdf', similarity: 0.41 }),
        ]}
        citations={[makeCitation({ chunk_id: 'chunk-1', source: 1 })]}
        terms={[]}
      />,
    )

    const [first, second] = screen.getAllByRole('listitem')
    expect(first).toHaveTextContent('#1')
    expect(first).toHaveTextContent('report.pdf')
    expect(first).toHaveTextContent('82% match')
    expect(first).toHaveTextContent('Cited as [1]')
    expect(second).toHaveTextContent('notes.pdf')
    expect(second).toHaveTextContent('41% match')
    expect(second).toHaveTextContent('Not cited')
  })

  it('labels missing page numbers, excerpts, and filenames instead of filling them in', () => {
    render(
      <RetrievedSources
        sources={[makeSource({ page_number: null, excerpt: '', filename: '  ' })]}
        citations={[]}
        terms={[]}
      />,
    )

    const item = screen.getByRole('listitem')
    expect(item).toHaveTextContent('Page not recorded')
    expect(item).toHaveTextContent('No excerpt was returned for this passage.')
    expect(item).toHaveTextContent('Filename not available')
  })

  it('offers the full passage and highlights question words', async () => {
    const user = userEvent.setup()
    render(
      <RetrievedSources
        sources={[makeSource({ excerpt: 'Costs fell...', content: 'Costs fell sharply in Q3.' })]}
        citations={[]}
        terms={['costs']}
      />,
    )

    const item = screen.getByRole('listitem')
    expect(within(item).getByText('Costs').tagName).toBe('MARK')

    await user.click(within(item).getByRole('button', { name: 'Show full passage' }))

    expect(item).toHaveTextContent('Costs fell sharply in Q3.')
  })

  it('renders nothing when no passages were retrieved', () => {
    const { container } = render(<RetrievedSources sources={[]} citations={[]} terms={[]} />)

    expect(container).toBeEmptyDOMElement()
  })
})
