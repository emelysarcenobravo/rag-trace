import { describe, expect, it } from 'vitest'
import { formatCount, formatDate, formatPage, formatSimilarity } from './format'

describe('formatDate', () => {
  it('formats an ISO timestamp as a short date', () => {
    // Midday UTC, so the date is the same in every timezone the tests might run in.
    expect(formatDate('2026-11-28T12:00:00Z')).toBe('Nov 28, 2026')
  })

  it('handles invalid timestamps without crashing', () => {
    expect(formatDate('not-a-date')).toBe('Unknown date')
  })
})

describe('formatCount', () => {
  it('uses the singular word for 1', () => {
    expect(formatCount(1, 'page')).toBe('1 page')
  })

  it('uses the plural word for 0 and many', () => {
    expect(formatCount(0, 'page')).toBe('0 pages')
    expect(formatCount(12, 'page')).toBe('12 pages')
  })

  it('accepts an irregular plural and adds thousands separators', () => {
    expect(formatCount(1500, 'entry', 'entries')).toBe('1,500 entries')
  })
})

describe('formatPage', () => {
  it('formats a page number', () => {
    expect(formatPage(4)).toBe('Page 4')
  })

  it('says when the page was not recorded', () => {
    expect(formatPage(null)).toBe('Page not recorded')
  })
})

describe('formatSimilarity', () => {
  it('rounds to a whole percentage', () => {
    expect(formatSimilarity(0.823)).toBe('82% match')
  })

  it('clamps values outside 0–1', () => {
    expect(formatSimilarity(-0.1)).toBe('0% match')
    expect(formatSimilarity(1.2)).toBe('100% match')
  })
})
