import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Card, CardContent, CardHeader } from './Card'
import { EmptyState } from './EmptyState'

describe('Card', () => {
  it('renders header title, description, action, and content', () => {
    render(
      <Card>
        <CardHeader
          title="Your documents"
          description="PDF files only."
          action={<button type="button">Upload</button>}
        />
        <CardContent>Body text</CardContent>
      </Card>,
    )

    expect(screen.getByRole('heading', { level: 2, name: 'Your documents' })).toBeInTheDocument()
    expect(screen.getByText('PDF files only.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument()
    expect(screen.getByText('Body text')).toBeInTheDocument()
  })

  it('omits the description when not provided', () => {
    const { container } = render(<CardHeader title="Title only" />)

    expect(container.querySelectorAll('p')).toHaveLength(0)
  })
})

describe('EmptyState', () => {
  it('renders title, description, and action', () => {
    render(
      <EmptyState
        icon={<svg />}
        title="Nothing here"
        description="Add something to get started."
        action={<button type="button">Add</button>}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument()
    expect(screen.getByText('Add something to get started.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
  })
})
