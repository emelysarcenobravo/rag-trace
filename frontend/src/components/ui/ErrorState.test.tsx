import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ErrorState } from './ErrorState'

describe('ErrorState', () => {
  it('announces the title and message as an alert', () => {
    render(<ErrorState title="Couldn't load" message="The server is unavailable." />)

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load")
    expect(alert).toHaveTextContent('The server is unavailable.')
  })

  it('uses a default title', () => {
    render(<ErrorState message="Oops." />)

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
  })

  it('hides the retry button when no onRetry is given', () => {
    render(<ErrorState message="Oops." />)

    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('calls onRetry when "Try again" is clicked', async () => {
    const user = userEvent.setup()
    const handleRetry = vi.fn()
    render(<ErrorState message="Oops." onRetry={handleRetry} />)

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(handleRetry).toHaveBeenCalledTimes(1)
  })
})
