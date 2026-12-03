import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { TextArea } from './TextArea'

describe('TextArea', () => {
  it('connects the label to a textarea', () => {
    render(<TextArea label="Question" />)

    expect(screen.getByRole('textbox', { name: 'Question' }).tagName).toBe('TEXTAREA')
  })

  it('defaults to 4 rows', () => {
    render(<TextArea label="Question" />)

    expect(screen.getByLabelText('Question')).toHaveAttribute('rows', '4')
  })

  it('announces both hint and error', () => {
    render(<TextArea label="Question" hint="Be specific." error="Question is required." />)

    const textarea = screen.getByLabelText('Question')
    expect(textarea).toHaveAttribute('aria-invalid', 'true')
    expect(textarea).toHaveAccessibleDescription('Be specific. Question is required.')
  })

  it('accepts typed text', async () => {
    const user = userEvent.setup()
    render(<TextArea label="Question" />)

    await user.type(screen.getByLabelText('Question'), 'What is RAG?')

    expect(screen.getByLabelText('Question')).toHaveValue('What is RAG?')
  })
})
