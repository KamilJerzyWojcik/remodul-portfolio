import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DocumentUploadField } from './DocumentUploadField'

test('instant mode uploads immediately after selecting a file', async () => {
  const onUpload = vi.fn().mockResolvedValue(undefined)

  render(
    <DocumentUploadField
      label="Dokumentacja prac"
      valueFileName=""
      hasFile={false}
      isUploading={false}
      isEditable
      commitMode="instant"
      onUpload={onUpload}
      onDownload={() => undefined}
      testIdPrefix="doc-upload"
    />,
  )

  const file = new File(['%PDF-1.4'], 'work-documentation.pdf', { type: 'application/pdf' })
  fireEvent.change(screen.getByTestId('doc-upload-file'), { target: { files: [file] } })

  await waitFor(() => expect(onUpload).toHaveBeenCalledWith(file))
  expect(screen.queryByTestId('doc-upload-save')).not.toBeInTheDocument()
})

test('explicit mode waits for save before uploading', async () => {
  const onUpload = vi.fn().mockResolvedValue(undefined)

  render(
    <DocumentUploadField
      label="Dokumentacja prac"
      valueFileName=""
      hasFile={false}
      isUploading={false}
      isEditable
      commitMode="explicit"
      onUpload={onUpload}
      onDownload={() => undefined}
      testIdPrefix="doc-upload-explicit"
    />,
  )

  const file = new File(['%PDF-1.4'], 'work-documentation.pdf', { type: 'application/pdf' })
  fireEvent.change(screen.getByTestId('doc-upload-explicit-file'), { target: { files: [file] } })
  expect(onUpload).not.toHaveBeenCalled()

  fireEvent.click(screen.getByTestId('doc-upload-explicit-save'))
  await waitFor(() => expect(onUpload).toHaveBeenCalledWith(file))
})

test('uploaded state shows truncated filename with title and download action', () => {
  render(
    <DocumentUploadField
      label="Dokumentacja prac"
      valueFileName="bardzo-dluga-nazwa-dokumentacji prac.pdf"
      hasFile
      isUploading={false}
      isEditable
      commitMode="instant"
      onUpload={async () => undefined}
      onDownload={() => undefined}
      testIdPrefix="doc-upload-uploaded"
    />,
  )

  const fileName = screen.getByTestId('doc-upload-uploaded-name')
  expect(fileName).toHaveTextContent('bardzo-dluga-nazwa-dokumentacji prac.pdf')
  expect(fileName).toHaveAttribute('title', 'bardzo-dluga-nazwa-dokumentacji prac.pdf')
  expect(fileName.className).toContain('truncate')
  expect(screen.getByTestId('doc-upload-uploaded-download')).toBeInTheDocument()
})

test('simple mode keeps upload always available and hides edit/cancel controls', async () => {
  const onUpload = vi.fn().mockResolvedValue(undefined)

  render(
    <DocumentUploadField
      label="Stara technologia"
      valueFileName="old.pdf"
      hasFile
      isUploading={false}
      isEditable
      mode="simple"
      onUpload={onUpload}
      onDownload={() => undefined}
      testIdPrefix="doc-upload-simple"
    />,
  )

  expect(screen.getByTestId('doc-upload-simple-file')).toBeInTheDocument()
  expect(screen.getByTestId('doc-upload-simple-download')).toBeInTheDocument()
  expect(screen.getByTestId('doc-upload-simple-file-icon')).toBeInTheDocument()
  expect(screen.queryByTestId('doc-upload-simple-selected-file')).not.toBeInTheDocument()
  expect(screen.queryByTestId('doc-upload-simple-edit')).not.toBeInTheDocument()
  expect(screen.queryByTestId('doc-upload-simple-cancel-edit')).not.toBeInTheDocument()
  expect(screen.queryByTestId('doc-upload-simple-save')).not.toBeInTheDocument()
  expect(screen.getByTestId('doc-upload-simple-download').className).toContain('px-3')
  expect(screen.getByTestId('doc-upload-simple-select').className).toContain('px-3')

  const file = new File(['%PDF-1.4'], 'new.pdf', { type: 'application/pdf' })
  fireEvent.change(screen.getByTestId('doc-upload-simple-file'), { target: { files: [file] } })

  await waitFor(() => expect(onUpload).toHaveBeenCalledWith(file))
})

test('simple mode error highlights upload container border', () => {
  render(
    <DocumentUploadField
      label="Stara technologia"
      valueFileName=""
      hasFile={false}
      isUploading={false}
      isEditable
      mode="simple"
      error
      onUpload={async () => undefined}
      onDownload={() => undefined}
      testIdPrefix="doc-upload-error"
    />,
  )

  const container = screen.getByTestId('doc-upload-error-uploaded')
  expect(container.className).toContain('ui-upload-error')
})
