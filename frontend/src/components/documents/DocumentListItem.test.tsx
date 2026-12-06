import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { jsonResponse, mockedFetch } from '../../test/http'
import type { DocumentStatus } from '../../types/document'
import { DocumentListItem } from './DocumentListItem'
import { makeDocument, makeSample } from './testData'

describe('DocumentListItem', () => {
  it('shows the filename, upload date, and chunk count for a completed document', () => {
    render(<DocumentListItem document={makeDocument()} />)

    expect(screen.getByRole('heading', { name: 'report.pdf' })).toBeInTheDocument()
    expect(screen.getByText('Nov 28, 2026')).toHaveAttribute(
      'dateTime',
      '2026-11-28T12:00:00.123456Z',
    )
    expect(screen.getByText('34 chunks')).toBeInTheDocument()
  })

  it('uses the singular word for 1 chunk', () => {
    render(<DocumentListItem document={makeDocument({ chunk_count: 1 })} />)

    expect(screen.getByText('1 chunk')).toBeInTheDocument()
  })

  it('omits the upload date when the backend has none', () => {
    render(<DocumentListItem document={makeDocument({ created_at: null })} />)

    expect(screen.queryByText('Uploaded')).not.toBeInTheDocument()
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

  it.each<[DocumentStatus, string]>([
    ['uploaded', "This file hasn't been processed."],
    ['processing', "Processing hasn't finished."],
    ['failed', 'Processing failed. Try uploading this file again.'],
  ])('explains status "%s"', (status, note) => {
    render(<DocumentListItem document={makeDocument({ status })} />)

    expect(screen.getByText(note)).toBeInTheDocument()
  })

  it.each<DocumentStatus>(['uploaded', 'processing', 'failed'])(
    'never shows "Ready" or a chunk count for status "%s"',
    (status) => {
      render(<DocumentListItem document={makeDocument({ status, chunk_count: 3 })} />)

      expect(screen.queryByText('Ready')).not.toBeInTheDocument()
      expect(screen.queryByText(/chunks?$/)).not.toBeInTheDocument()
    },
  )

  it('shows no status note for a completed document', () => {
    render(<DocumentListItem document={makeDocument({ status: 'completed' })} />)

    expect(screen.queryByText(/processed|finished|failed/i)).not.toBeInTheDocument()
  })

  it('marks sample documents and credits their public-domain source', () => {
    render(
      <DocumentListItem
        document={makeDocument({ filename: 'the-gift-of-the-magi.pdf', is_demo: true })}
        sample={makeSample()}
      />,
    )

    expect(screen.getByText('Sample')).toBeInTheDocument()
    expect(screen.getByText(/by O\. Henry/)).toHaveTextContent(
      'The Gift of the Magi by O. Henry (William Sydney Porter) · Short story (holiday story with a twist ending) · Public domain · Source',
    )
    const source = screen.getByRole('link', { name: /^Source\s*\(opens in a new tab\)$/ })
    expect(source).toHaveAttribute('href', 'https://www.gutenberg.org/ebooks/2776')
    expect(source).toHaveAttribute('target', '_blank')
    expect(source).toHaveAttribute('rel', 'noreferrer')
  })

  it("doesn't mark the user's own documents as samples", () => {
    render(<DocumentListItem document={makeDocument()} />)

    expect(screen.queryByText('Sample')).not.toBeInTheDocument()
  })

  describe('Download PDF', () => {
    function pdfResponse(): Response {
      return new Response('%PDF-1.7', { headers: { 'Content-Type': 'application/pdf' } })
    }

    it('saves the PDF under its original filename', async () => {
      const user = userEvent.setup()
      const createObjectURL = vi.fn(() => 'blob:report')
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        expect(this.download).toBe('report.pdf')
        expect(this.href).toBe('blob:report')
      })
      mockedFetch().mockResolvedValueOnce(pdfResponse())
      render(<DocumentListItem document={makeDocument({ id: 'doc-7' })} />)

      await user.click(screen.getByRole('button', { name: 'Download PDF of report.pdf' }))

      expect(click).toHaveBeenCalledOnce()
      expect(mockedFetch().mock.calls[0][0]).toBe('http://localhost:8000/documents/doc-7/file')
      click.mockRestore()
    })

    it("shows the backend's reason when the download fails", async () => {
      const user = userEvent.setup()
      mockedFetch().mockResolvedValueOnce(
        jsonResponse({ detail: 'Unable to download the PDF right now. Please try again.' }, 503),
      )
      render(<DocumentListItem document={makeDocument()} />)

      await user.click(screen.getByRole('button', { name: /Download PDF/ }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Unable to download the PDF right now. Please try again.',
      )
      expect(screen.getByRole('button', { name: /Download PDF/ })).toBeEnabled()
    })

    it('is offered for samples too', () => {
      render(<DocumentListItem document={makeDocument({ is_demo: true, filename: 'the-way-to-wealth.pdf' })} />)

      expect(screen.getByRole('button', { name: 'Download PDF of the-way-to-wealth.pdf' })).toBeInTheDocument()
    })

    it("isn't offered when the PDF wasn't kept (guest uploads)", () => {
      render(<DocumentListItem document={makeDocument({ has_pdf: false })} />)

      expect(screen.queryByRole('button', { name: /Download PDF/ })).not.toBeInTheDocument()
    })
  })
})
