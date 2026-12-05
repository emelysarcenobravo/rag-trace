import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { MULTIPLE_FILES_MESSAGE } from '../../api/upload'
import type { UploadState } from '../../hooks/useDocumentUpload'
import { makePdfFile } from '../../test/xhr'
import { UploadPanel, type UploadPanelProps } from './UploadPanel'
import { makeUploadResult } from './uploadTestData'

function renderPanel(props: Partial<UploadPanelProps> = {}) {
  const handlers = { onFile: vi.fn(), onReject: vi.fn(), onAskAbout: vi.fn() }
  render(
    <MemoryRouter>
      <UploadPanel state={{ status: 'idle' }} isBusy={false} {...handlers} {...props} />
    </MemoryRouter>,
  )
  return handlers
}

function drop(files: File[]) {
  fireEvent.drop(screen.getByTestId('upload-dropzone'), { dataTransfer: { files } })
}

describe('UploadPanel choosing files', () => {
  it('passes the chosen file on', async () => {
    // applyAccept: false lets the test pick any file, like dragging would.
    const user = userEvent.setup({ applyAccept: false })
    const { onFile } = renderPanel()
    const file = makePdfFile()

    await user.upload(screen.getByLabelText('PDF file'), file)

    expect(onFile).toHaveBeenCalledWith(file)
  })

  it('opens the file picker from the "Choose a PDF" button', async () => {
    const user = userEvent.setup()
    renderPanel()
    const input = screen.getByLabelText('PDF file')
    const openPicker = vi.spyOn(input, 'click')

    await user.click(screen.getByRole('button', { name: 'Choose a PDF' }))

    expect(openPicker).toHaveBeenCalled()
  })

  it('only offers PDF files in the picker and explains the limits', () => {
    renderPanel()

    expect(screen.getByLabelText('PDF file')).toHaveAttribute('accept', 'application/pdf,.pdf')
    expect(screen.getByRole('button', { name: 'Choose a PDF' })).toHaveAccessibleDescription(
      'PDF files up to 10 MB, with selectable text.',
    )
  })

  it('accepts one dropped file', () => {
    const { onFile } = renderPanel()
    const file = makePdfFile()

    drop([file])

    expect(onFile).toHaveBeenCalledWith(file)
  })

  it('rejects several dropped files at once', () => {
    const { onFile, onReject } = renderPanel()

    drop([makePdfFile('a.pdf'), makePdfFile('b.pdf')])

    expect(onReject).toHaveBeenCalledWith('', MULTIPLE_FILES_MESSAGE)
    expect(onFile).not.toHaveBeenCalled()
  })

  it('ignores files and disables the button while an upload is in progress', () => {
    const { onFile } = renderPanel({
      isBusy: true,
      state: { status: 'processing', filename: 'report.pdf' },
    })

    drop([makePdfFile()])

    expect(onFile).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Choose a PDF' })).toBeDisabled()
  })
})

describe('UploadPanel status', () => {
  function renderState(state: UploadState) {
    return renderPanel({ state, isBusy: state.status === 'uploading' || state.status === 'processing' })
  }

  it('shows upload progress as a progress bar', () => {
    renderState({ status: 'uploading', filename: 'report.pdf', percent: 40 })

    const bar = screen.getByRole('progressbar', { name: 'Uploading report.pdf' })
    expect(bar).toHaveAttribute('aria-valuenow', '40')
    expect(screen.getByText(/40%/)).toBeInTheDocument()
  })

  it('shows that the server is processing the file', () => {
    renderState({ status: 'processing', filename: 'report.pdf' })

    expect(screen.getByRole('progressbar', { name: 'Processing report.pdf' })).not.toHaveAttribute(
      'aria-valuenow',
    )
    expect(screen.getByText(/Extracting text and indexing passages/)).toBeInTheDocument()
  })

  it('confirms success with what the backend reported, and links to Ask', async () => {
    const user = userEvent.setup()
    const { onAskAbout } = renderState({
      status: 'success',
      result: makeUploadResult({ page_count: 1, chunk_count: 3 }),
    })

    expect(screen.getByText(/is ready to search: 1 page, 3 passages\./)).toBeInTheDocument()
    expect(screen.getByText('report.pdf is ready to search.')).toBeInTheDocument() // announced

    await user.click(screen.getByRole('link', { name: 'Ask about this document' }))
    expect(onAskAbout).toHaveBeenCalledWith('doc-new')
  })

  it('shows errors as an alert', () => {
    renderState({ status: 'error', filename: 'scan.pdf', error: 'No text.' })

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't upload scan.pdf. No text.")
  })

  it('leaves out the filename when there is none', () => {
    renderState({ status: 'error', filename: '', error: MULTIPLE_FILES_MESSAGE })

    expect(screen.getByRole('alert')).toHaveTextContent(MULTIPLE_FILES_MESSAGE)
    expect(screen.getByRole('alert')).not.toHaveTextContent("Couldn't upload")
  })
})
