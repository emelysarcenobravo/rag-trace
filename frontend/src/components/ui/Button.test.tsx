import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './Button'

describe('Button', () => {
  it('renders its label as an accessible button', () => {
    render(<Button>Save</Button>)

    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('defaults to type="button" so it never submits forms by accident', () => {
    render(<Button>Save</Button>)

    expect(screen.getByRole('button')).toHaveAttribute('type', 'button')
  })

  it('allows type="submit" when requested', () => {
    render(<Button type="submit">Send</Button>)

    expect(screen.getByRole('button')).toHaveAttribute('type', 'submit')
  })

  it('calls onClick when clicked', async () => {
    const user = userEvent.setup()
    const handleClick = vi.fn()
    render(<Button onClick={handleClick}>Save</Button>)

    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(handleClick).toHaveBeenCalledTimes(1)
  })

  it('does not call onClick when disabled', async () => {
    const user = userEvent.setup()
    const handleClick = vi.fn()
    render(
      <Button onClick={handleClick} disabled>
        Save
      </Button>,
    )

    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(screen.getByRole('button')).toBeDisabled()
    expect(handleClick).not.toHaveBeenCalled()
  })

  it('applies variant styles', () => {
    render(<Button variant="danger">Delete</Button>)

    expect(screen.getByRole('button')).toHaveClass('bg-danger-600')
  })

  it('hides the decorative icon from screen readers', () => {
    render(<Button icon={<svg data-testid="icon" />}>Upload</Button>)

    expect(screen.getByTestId('icon').parentElement).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument()
  })

  it('passes ref to the underlying <button> element', () => {
    const ref = createRef<HTMLButtonElement>()
    render(<Button ref={ref}>Focus me</Button>)

    expect(ref.current).toBe(screen.getByRole('button', { name: 'Focus me' }))
  })

  it('uses aria-label as the name for icon-only buttons', () => {
    render(<Button aria-label="Close" icon={<svg />} />)

    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
  })
})
