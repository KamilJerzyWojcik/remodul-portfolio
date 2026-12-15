import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { PartnerModernizationProtocolSection } from './PartnerModernizationProtocolSection'
import type { PartnerModernizationProtocol, PartnerModernizationProtocolState } from './partnerTaskTypes'

function buildProtocol(
  overrides: Partial<PartnerModernizationProtocol> & {
    state: PartnerModernizationProtocolState
  },
): PartnerModernizationProtocol {
  return {
    canUploadSigned: false,
    canDownloadGenerated: false,
    generatedAtUtc: null,
    signedFileName: null,
    signedSubmittedAtUtc: null,
    approvedAtUtc: null,
    lastUpdatedAtUtc: null,
    coordinatorComment: null,
    revisionRequestedAtUtc: null,
    ...overrides,
  }
}

function renderSection(protocol: PartnerModernizationProtocol, opts?: {
  isOffline?: boolean
  onUpload?: (orderId: string, files: File | File[]) => Promise<void>
}) {
  const onUpload = opts?.onUpload ?? vi.fn().mockResolvedValue(undefined)
  render(
    <I18nProvider>
      <ThemeProvider>
        <MemoryRouter>
          <PartnerModernizationProtocolSection
            orderId="order-1"
            protocol={protocol}
            isOffline={opts?.isOffline ?? false}
            onUpload={onUpload}
          />
        </MemoryRouter>
      </ThemeProvider>
    </I18nProvider>,
  )
  return { onUpload }
}

describe('PartnerModernizationProtocolSection', () => {
  test('not-generated state shows preparing copy and hides upload CTA', () => {
    renderSection(buildProtocol({ state: 'not-generated' }))

    expect(screen.getByTestId('pwa-partner-modernization-protocol-section')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-modernization-protocol-status'))
      .toHaveTextContent('Koordynator przygotowuje dokument')
    expect(screen.queryByTestId('pwa-partner-modernization-protocol-upload')).not.toBeInTheDocument()
  })

  test('awaiting-signature state exposes the upload CTA enabled', () => {
    renderSection(buildProtocol({ state: 'awaiting-signature', canUploadSigned: true }))

    expect(screen.getByTestId('pwa-partner-modernization-protocol-status'))
      .toHaveTextContent('Do podpisu')
    const button = screen.getByTestId('pwa-partner-modernization-protocol-upload')
    expect(button).toBeEnabled()
    expect(screen.getByTestId('pwa-partner-modernization-protocol-photos-mode'))
      .toHaveAttribute('href', '/tasks/order-1/modernization-protocol/photos')
  })

  test('awaiting-signature CTA is disabled when offline', () => {
    renderSection(buildProtocol({ state: 'awaiting-signature', canUploadSigned: true }), { isOffline: true })

    expect(screen.getByTestId('pwa-partner-modernization-protocol-upload')).toBeDisabled()
  })

  test('signed-pending-review state shows submitted file name and hides upload', () => {
    renderSection(buildProtocol({
      state: 'signed-pending-review',
      signedFileName: 'protokol-podpisany.pdf',
      signedSubmittedAtUtc: '2026-05-25T10:00:00Z',
    }))

    expect(screen.getByTestId('pwa-partner-modernization-protocol-status'))
      .toHaveTextContent('Wyslano, w weryfikacji')
    expect(screen.getByText('protokol-podpisany.pdf')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-partner-modernization-protocol-upload')).not.toBeInTheDocument()
  })

  test('approved state shows confirmation copy and hides upload', () => {
    renderSection(buildProtocol({
      state: 'approved',
      signedFileName: 'protokol-podpisany.pdf',
      approvedAtUtc: '2026-05-25T11:00:00Z',
    }))

    expect(screen.getByTestId('pwa-partner-modernization-protocol-status'))
      .toHaveTextContent('Zaakceptowano')
    expect(screen.queryByTestId('pwa-partner-modernization-protocol-upload')).not.toBeInTheDocument()
  })

  test('revision-requested state shows coordinator note + upload-revision CTA', () => {
    renderSection(buildProtocol({
      state: 'revision-requested',
      canUploadSigned: true,
      canDownloadGenerated: true,
      coordinatorComment: 'Niewyraźny podpis na stronie 2.',
      revisionRequestedAtUtc: '2026-05-25T10:30:00Z',
    }))

    expect(screen.getByTestId('pwa-partner-modernization-protocol-status'))
      .toHaveTextContent('Do poprawy')
    const note = screen.getByTestId('pwa-partner-modernization-protocol-revision-note')
    expect(note).toHaveTextContent('Niewyraźny podpis na stronie 2.')
    expect(screen.getByTestId('pwa-partner-modernization-protocol-upload'))
      .toHaveTextContent('Wgraj poprawiony protokol')
    expect(screen.getByTestId('pwa-partner-modernization-protocol-download')).toBeInTheDocument()
  })

  test('awaiting-signature state exposes the download protocol link', () => {
    renderSection(buildProtocol({ state: 'awaiting-signature', canUploadSigned: true, canDownloadGenerated: true }))

    const link = screen.getByTestId('pwa-partner-modernization-protocol-download')
    expect(link).toHaveAttribute('href', '/api/orders-v2/orders/order-1/modernization-protocol/pdf')
  })

  test('upload calls onUpload with the selected PDF file', async () => {
    const onUpload = vi.fn().mockResolvedValue(undefined)
    renderSection(buildProtocol({ state: 'awaiting-signature', canUploadSigned: true }), { onUpload })

    const input = screen.getByTestId('pwa-partner-modernization-protocol-file-input') as HTMLInputElement
    const file = new File(['pdf-bytes'], 'signed.pdf', { type: 'application/pdf' })
    fireEvent.change(input, { target: { files: [file] } })

    await waitFor(() => expect(onUpload).toHaveBeenCalledWith('order-1', [file]))
  })

  test('non-PDF file shows invalid type error and does not upload', async () => {
    const onUpload = vi.fn().mockResolvedValue(undefined)
    renderSection(buildProtocol({ state: 'awaiting-signature', canUploadSigned: true }), { onUpload })

    const input = screen.getByTestId('pwa-partner-modernization-protocol-file-input') as HTMLInputElement
    const file = new File(['png-bytes'], 'snap.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [file] } })

    expect(await screen.findByTestId('pwa-partner-modernization-protocol-error'))
      .toHaveTextContent('Dozwolone formaty to PDF, JPG i PNG.')
    expect(onUpload).not.toHaveBeenCalled()
  })
})
