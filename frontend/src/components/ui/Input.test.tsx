import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Input } from './Input'

describe('Input', () => {
  it('connects the label to the input', () => {
    render(<Input label="Email" />)

    expect(screen.getByLabelText('Email')).toBeInstanceOf(HTMLInputElement)
  })

  it('uses a custom id when provided', () => {
    render(<Input label="Email" id="email-field" />)

    expect(screen.getByLabelText('Email')).toHaveAttribute('id', 'email-field')
  })

  it('announces the hint as the input description', () => {
    render(<Input label="Email" hint="We never share it." />)

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('We never share it.')
  })

  it('marks the input invalid and announces the error', () => {
    render(<Input label="Email" error="Email is required." />)

    const input = screen.getByLabelText('Email')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Email is required.')
    expect(screen.getByText('Email is required.')).toBeInTheDocument()
  })

  it('is not marked invalid without an error', () => {
    render(<Input label="Email" />)

    expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid')
  })

  it('accepts typed text', async () => {
    const user = userEvent.setup()
    render(<Input label="Name" />)

    await user.type(screen.getByLabelText('Name'), 'Ada')

    expect(screen.getByLabelText('Name')).toHaveValue('Ada')
  })
})
