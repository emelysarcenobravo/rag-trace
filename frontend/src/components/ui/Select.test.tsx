import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Select } from './Select'

describe('Select', () => {
  it('connects the label, hint, and options', () => {
    render(
      <Select label="Search in" hint="Pick one.">
        <option value="">All</option>
        <option value="a">A</option>
      </Select>,
    )

    const select = screen.getByRole('combobox', { name: 'Search in' })
    expect(select).toHaveAccessibleDescription('Pick one.')
    expect(screen.getAllByRole('option')).toHaveLength(2)
  })

  it('reports changes', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <Select label="Search in" onChange={(event) => handleChange(event.target.value)}>
        <option value="">All</option>
        <option value="a">A</option>
      </Select>,
    )

    await user.selectOptions(screen.getByRole('combobox'), 'A')

    expect(handleChange).toHaveBeenCalledWith('a')
  })
})
