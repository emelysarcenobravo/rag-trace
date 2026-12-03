import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DocumentStatus } from '../../types/document'
import { DocumentListItem } from './DocumentListItem'
import { makeDocument } from './testData'

describe('DocumentListItem', () => {
  it('shows the filename, upload date, page count, and chunk count', () => {
    render(<DocumentListItem document={makeDocument()} />)

    expect(screen.getByRole('heading', { name: 'report.pdf' })).toBeInTheDocument()
    expect(screen.getByText('Nov 28, 2026')).toHaveAttribute('dateTime', '2026-11-28T12:00:00Z')
    expect(screen.getByText('12 pages')).toBeInTheDocument()
    expect(screen.getByText('34 chunks')).toBeInTheDocument()
  })

  it('uses singular words for a count of 1', () => {
    render(<DocumentListItem document={makeDocument({ page_count: 1, chunk_count: 1 })} />)

    expect(screen.getByText('1 page')).toBeInTheDocument()
    expect(screen.getByText('1 chunk')).toBeInTheDocument()
  })

  it('omits counts that are not available yet', () => {
    render(
      <DocumentListItem
        document={makeDocument({ status: 'processing', page_count: null, chunk_count: null })}
      />,
    )

    expect(screen.queryByText(/pages?$/)).not.toBeInTheDocument()
    expect(screen.queryByText(/chunks?$/)).not.toBeInTheDocument()
  })

  it('shows the full filename on hover for long names', () => {
    const filename = 'a-very-long-filename-that-will-be-truncated-in-narrow-layouts.pdf'
    render(<DocumentListItem document={makeDocument({ filename })} />)

    expect(screen.getByRole('heading', { name: filename })).toHaveAttribute('title', filename)
  })

  it.each<[DocumentStatus, string]>([
    ['uploaded', 'Uploaded'],
    ['processing', 'Processing'],
    ['completed', 'Ready'],
    ['failed', 'Failed'],
  ])('labels status "%s" as "%s"', (status, label) => {
    render(<DocumentListItem document={makeDocument({ status })} />)

    expect(screen.getByText(label, { selector: 'span' })).toBeInTheDocument()
  })

  it('explains what to do when processing failed', () => {
    render(<DocumentListItem document={makeDocument({ status: 'failed' })} />)

    expect(screen.getByText(/Try uploading this file again/)).toBeInTheDocument()
  })

  it('does not show the failure message for other statuses', () => {
    render(<DocumentListItem document={makeDocument({ status: 'completed' })} />)

    expect(screen.queryByText(/Processing failed/)).not.toBeInTheDocument()
  })
})
