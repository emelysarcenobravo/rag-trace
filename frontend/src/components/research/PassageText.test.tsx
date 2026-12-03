import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { PassageText, type PassageTextProps } from './PassageText'

function renderPassage(props: Partial<PassageTextProps>) {
  return render(
    <PassageText
      preview="Short preview..."
      terms={[]}
      variant="quote"
      emptyMessage="No excerpt was returned."
      {...props}
    />,
  )
}

describe('PassageText', () => {
  it('shows the preview, then the full passage, then the preview again', async () => {
    const user = userEvent.setup()
    renderPassage({ full: 'Short preview and the rest of the passage.' })

    const button = screen.getByRole('button', { name: 'Show full passage' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('Short preview...')).toBeInTheDocument()

    await user.click(button)
    expect(screen.getByText('Short preview and the rest of the passage.')).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(button).toHaveAccessibleName('Show less')

    await user.click(button)
    expect(screen.getByText('Short preview...')).toBeInTheDocument()
  })

  it('has no expand button when the full passage is missing', () => {
    renderPassage({ full: undefined })

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('has no expand button when the full passage is the same as the preview', () => {
    renderPassage({ preview: 'All of it.', full: 'All of it.' })

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('says so when there is no text at all', () => {
    renderPassage({ preview: '  ', full: undefined })

    expect(screen.getByText('No excerpt was returned.')).toBeInTheDocument()
  })

  it('still offers the full passage when only the preview is blank', async () => {
    const user = userEvent.setup()
    renderPassage({ preview: '', full: 'The whole passage.' })

    await user.click(screen.getByRole('button', { name: 'Show full passage' }))

    expect(screen.getByText('The whole passage.')).toBeInTheDocument()
  })
})
