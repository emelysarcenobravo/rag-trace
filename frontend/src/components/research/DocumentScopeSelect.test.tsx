import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AsyncState } from '../../types/async'
import type { DocumentSummary } from '../../types/document'
import { makeDocument } from '../documents/testData'
import { ALL_DOCUMENTS, DocumentScopeSelect } from './DocumentScopeSelect'

function renderSelect(documents: AsyncState<DocumentSummary[]>, onChange = vi.fn()) {
  render(<DocumentScopeSelect documents={documents} value={ALL_DOCUMENTS} onChange={onChange} />)
  return screen.getByRole('combobox', { name: 'Search in' })
}

describe('DocumentScopeSelect', () => {
  it('offers All documents plus only the Ready ones', () => {
    const select = renderSelect({
      status: 'success',
      data: [
        makeDocument({ id: 'a', filename: 'ready.pdf', status: 'completed' }),
        makeDocument({ id: 'b', filename: 'processing.pdf', status: 'processing' }),
        makeDocument({ id: 'c', filename: 'failed.pdf', status: 'failed' }),
      ],
    })

    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'All documents',
      'ready.pdf',
    ])
  })

  it('reports the chosen document id', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    const select = renderSelect(
      { status: 'success', data: [makeDocument({ id: 'a', filename: 'ready.pdf' })] },
      handleChange,
    )

    await user.selectOptions(select, 'ready.pdf')

    expect(handleChange).toHaveBeenCalledWith('a')
  })

  it('is disabled with a hint while documents load', () => {
    const select = renderSelect({ status: 'loading' })

    expect(select).toBeDisabled()
    expect(select).toHaveAccessibleDescription('Loading your documents…')
  })

  it('explains that all documents will be searched when the list fails to load', () => {
    const select = renderSelect({ status: 'error', error: 'Server down.' })

    expect(select).toBeEnabled()
    expect(select).toHaveAccessibleDescription(
      "Couldn't load your documents, so all of them will be searched.",
    )
  })
})
