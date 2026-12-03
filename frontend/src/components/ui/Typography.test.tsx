import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Heading, Text } from './Typography'

describe('Heading', () => {
  it.each([1, 2, 3] as const)('renders an <h%i> for level %i', (level) => {
    render(<Heading level={level}>Title</Heading>)

    expect(screen.getByRole('heading', { level, name: 'Title' })).toBeInTheDocument()
  })

  it('defaults to level 2', () => {
    render(<Heading>Section</Heading>)

    expect(screen.getByRole('heading', { level: 2, name: 'Section' })).toBeInTheDocument()
  })
})

describe('Text', () => {
  it('renders a paragraph', () => {
    render(<Text>Hello</Text>)

    expect(screen.getByText('Hello').tagName).toBe('P')
  })

  it('applies the muted variant style', () => {
    render(<Text variant="muted">Muted</Text>)

    expect(screen.getByText('Muted')).toHaveClass('text-ink-muted')
  })

  it('merges custom class names', () => {
    render(<Text className="mt-4">Spaced</Text>)

    expect(screen.getByText('Spaced')).toHaveClass('mt-4', 'text-ink')
  })
})
