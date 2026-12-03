import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { MAX_QUESTION_LENGTH } from '../../types/question'
import { QuestionForm } from './QuestionForm'

/** QuestionForm is controlled by its parent, so tests wrap it with real state. */
function ControlledForm({
  onSubmit,
  isAsking = false,
  initialValue = '',
}: {
  onSubmit: (question: string) => void
  isAsking?: boolean
  initialValue?: string
}) {
  const [value, setValue] = useState(initialValue)
  return <QuestionForm value={value} onChange={setValue} onSubmit={onSubmit} isAsking={isAsking} />
}

describe('QuestionForm', () => {
  it('has a labelled text box with the backend character limit', () => {
    render(<ControlledForm onSubmit={vi.fn()} />)

    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveAttribute(
      'maxLength',
      String(MAX_QUESTION_LENGTH),
    )
  })

  it('disables Ask until a question is typed', async () => {
    const user = userEvent.setup()
    render(<ControlledForm onSubmit={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Ask' })).toBeDisabled()

    await user.type(screen.getByRole('textbox'), '   ')
    expect(screen.getByRole('button', { name: 'Ask' })).toBeDisabled()

    await user.type(screen.getByRole('textbox'), 'Why?')
    expect(screen.getByRole('button', { name: 'Ask' })).toBeEnabled()
  })

  it('submits the trimmed question with the Ask button', async () => {
    const user = userEvent.setup()
    const handleSubmit = vi.fn()
    render(<ControlledForm onSubmit={handleSubmit} />)

    await user.type(screen.getByRole('textbox'), '  What is RAG?  ')
    await user.click(screen.getByRole('button', { name: 'Ask' }))

    expect(handleSubmit).toHaveBeenCalledWith('What is RAG?')
  })

  it('submits with Enter and adds a new line with Shift+Enter', async () => {
    const user = userEvent.setup()
    const handleSubmit = vi.fn()
    render(<ControlledForm onSubmit={handleSubmit} />)
    const textbox = screen.getByRole('textbox')

    await user.type(textbox, 'Line one{Shift>}{Enter}{/Shift}line two')
    expect(textbox).toHaveValue('Line one\nline two')
    expect(handleSubmit).not.toHaveBeenCalled()

    await user.type(textbox, '{Enter}')
    expect(handleSubmit).toHaveBeenCalledWith('Line one\nline two')
  })

  it('does not submit while an answer is loading', async () => {
    const user = userEvent.setup()
    const handleSubmit = vi.fn()
    render(<ControlledForm onSubmit={handleSubmit} isAsking initialValue="Another question" />)

    expect(screen.getByRole('button', { name: 'Answering…' })).toBeDisabled()

    await user.type(screen.getByRole('textbox'), '{Enter}')
    expect(handleSubmit).not.toHaveBeenCalled()
  })

  it('explains that each question is answered on its own', () => {
    render(<ControlledForm onSubmit={vi.fn()} />)

    expect(screen.getByRole('textbox')).toHaveAccessibleDescription(
      /Each question is answered on its own/,
    )
  })

  it('shows a character counter near the limit', () => {
    render(<ControlledForm onSubmit={vi.fn()} initialValue={'a'.repeat(3600)} />)

    expect(screen.getByText(/3600 \/ 4000 characters/)).toBeInTheDocument()
  })
})
