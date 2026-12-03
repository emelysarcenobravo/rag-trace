import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Badge } from './Badge'

describe('Badge', () => {
  it('renders its label with the neutral tone by default', () => {
    render(<Badge>Draft</Badge>)

    expect(screen.getByText('Draft')).toHaveClass('bg-canvas')
  })

  it('applies the requested tone', () => {
    render(<Badge tone="success">Ready</Badge>)

    expect(screen.getByText('Ready')).toHaveClass('bg-success-50', 'text-success-700')
  })
})
