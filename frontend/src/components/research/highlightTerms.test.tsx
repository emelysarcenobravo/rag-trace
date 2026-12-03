import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { extractSearchTerms, highlightTerms } from './highlightTerms'

function marked(text: string, terms: string[]) {
  const { container } = render(<p>{highlightTerms(text, terms)}</p>)
  return {
    text: container.textContent,
    marks: [...container.querySelectorAll('mark')].map((mark) => mark.textContent),
  }
}

describe('extractSearchTerms', () => {
  it('keeps meaningful words and drops common ones', () => {
    expect(extractSearchTerms('How did revenue change in 2024?')).toEqual([
      'revenue',
      'change',
      '2024',
    ])
  })

  it('ignores case, punctuation, short words, and repeats', () => {
    expect(extractSearchTerms('Revenue? REVENUE, an AI revenue!')).toEqual(['revenue'])
  })

  it('returns nothing for a question of only common words', () => {
    expect(extractSearchTerms('What is it about?')).toEqual([])
  })
})

describe('highlightTerms', () => {
  it('marks whole words that start with a term, in any case', () => {
    expect(marked('Revenue changed; revenues rose.', ['revenue', 'change'])).toEqual({
      text: 'Revenue changed; revenues rose.',
      marks: ['Revenue', 'changed', 'revenues'],
    })
  })

  it('does not mark a term in the middle of a word', () => {
    expect(marked('The exchange rate.', ['change']).marks).toEqual([])
  })

  it('leaves text unchanged when there are no terms', () => {
    expect(marked('Revenue grew.', [])).toEqual({ text: 'Revenue grew.', marks: [] })
  })

  it('treats special characters in terms as plain text', () => {
    expect(marked('Use a+b here.', ['a+b']).marks).toEqual(['a+b'])
  })
})
