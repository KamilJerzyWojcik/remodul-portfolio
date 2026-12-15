import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import type { Language } from '../../i18n/languages'
import { ThemeProvider, type Theme } from '../../theme/ThemeProvider'
import { PartnerTaskDetailsPage } from './PartnerTaskDetailsPage'
import type { PartnerModernizationProtocol, PartnerTaskAttempt, PartnerTaskDetails } from './partnerTaskTypes'

const usePartnerTasksRuntimeMock = vi.fn()

vi.mock('./PartnerTasksRuntimeContext', () => ({
  usePartnerTasksRuntime: () => usePartnerTasksRuntimeMock(),
}))

vi.mock('../tasks/OrdersRealtimeProvider', () => ({
  useOrdersRealtime: () => ({
    subscribeToOrder: vi.fn(() => () => undefined),
  }),
}))

function createAttemptPhoto(mediaId: string) {
  return {
    mediaId,
    previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
    completedAt: '2026-04-10T10:00:00.000Z',
    primaryTag: 'Stan ogólny',
    additionalTags: [],
  }
}

function createPendingAfterAttempt(): PartnerTaskAttempt {
  return {
    attemptNumber: 1,
    status: 'pending',
    submittedAt: '2026-04-10T12:00:00.000Z',
    decidedAt: null,
    decidedByRole: null,
    decisionNote: null,
    photos: [createAttemptPhoto('after-media-pending-1')],
  }
}

function createModernizationProtocol(
  overrides: Partial<PartnerModernizationProtocol> & Pick<PartnerModernizationProtocol, 'state'>,
): PartnerModernizationProtocol {
  return {
    canUploadSigned: false,
    canDownloadGenerated: false,
    generatedAtUtc: null,
    signedFileName: null,
    signedPackageKind: null,
    signedFilesCount: 0,
    signedSubmittedAtUtc: null,
    approvedAtUtc: null,
    lastUpdatedAtUtc: null,
    coordinatorComment: null,
    revisionRequestedAtUtc: null,
    ...overrides,
  }
}

function createDetails(overrides: Partial<PartnerTaskDetails> = {}): PartnerTaskDetails {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL/2026/0001',
    executionDate: '2026-04-10',
    location: 'Warszawa, ul. Prosta 10',
    businessStatus: 'WRealizacji',
    foremanWorkflowStatus: 'W_REALIZACJI',
    foremanContact: {
      fullName: 'Jan Brygadzista',
      phone: '+48 700 100 100',
      contactPrompt: 'Skontaktuj się z brygadzistą.',
    },
    beforePartnerConfirmation: {
      status: 'confirmed',
      sentAt: '2026-04-10T10:00:00.000Z',
      confirmedAt: '2026-04-10T10:15:00.000Z',
      approvedByRole: 'Partner',
      note: null,
    },
    afterPartnerConfirmation: {
      status: 'confirmed',
      sentAt: '2026-04-10T12:00:00.000Z',
      confirmedAt: '2026-04-10T12:15:00.000Z',
      approvedByRole: 'Partner',
      note: null,
    },
    workDocumentation: {
      isAvailable: false,
      fileName: null,
      downloadUrl: null,
      fingerprint: null,
      status: 'not_available',
      generatedAt: null,
      approvalStatus: 'missing',
    },
    beforePhotos: [],
    afterPhotos: [],
    beforeAttempts: [
      {
        attemptNumber: 1,
        status: 'approved',
        submittedAt: '2026-04-10T10:00:00.000Z',
        decidedAt: '2026-04-10T10:15:00.000Z',
        decidedByRole: 'Partner',
        decisionNote: null,
        photos: [createAttemptPhoto('before-media-1')],
      },
    ],
    afterAttempts: [
      {
        attemptNumber: 1,
        status: 'approved',
        submittedAt: '2026-04-10T12:00:00.000Z',
        decidedAt: '2026-04-10T12:15:00.000Z',
        decidedByRole: 'Partner',
        decisionNote: null,
        photos: [createAttemptPhoto('after-media-1')],
      },
    ],
    availableActions: [],
    ...overrides,
  }
}

function renderDetails(
  node: ReactNode,
  initialPath = '/tasks/order-1',
  initialLanguage?: Language,
  initialTheme?: Theme,
) {
  return render(
    <I18nProvider initialLanguage={initialLanguage}>
      <ThemeProvider initialTheme={initialTheme}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/tasks/:orderId" element={node} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </I18nProvider>,
  )
}

function createRuntime(details: PartnerTaskDetails, overrides: Record<string, unknown> = {}) {
  return {
    isHydrated: true,
    hasOfflineSnapshot: true,
    canPersistOffline: true,
    taskBuckets: {
      active: [],
      completed: [],
    },
    detailsByOrderId: {
      [details.orderId]: details,
    },
    syncState: 'synced',
    lastSuccessfulSyncAt: '2026-04-10T12:16:00.000Z',
    refreshTasks: vi.fn(),
    refreshTaskDetails: vi.fn(),
    decidePartnerReview: vi.fn(),
    uploadSignedModernizationProtocol: vi.fn(),
    ...overrides,
  }
}

describe('PartnerTaskDetailsPage', () => {
  afterEach(() => {
    usePartnerTasksRuntimeMock.mockReset()
  })

  test('links to both approved Start prac and Stan po demontażu review packages', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(createDetails()))

    renderDetails(<PartnerTaskDetailsPage />, '/tasks/order-1?fromTab=completed')

    expect(screen.getByTestId('pwa-partner-approved-card-before')).toHaveAttribute(
      'href',
      '/tasks/order-1/review/before?fromTab=completed',
    )
    expect(screen.getByTestId('pwa-partner-approved-card-before')).toHaveTextContent('Zatwierdzono: Start prac')
    expect(screen.getByTestId('pwa-partner-approved-card-after')).toHaveAttribute(
      'href',
      '/tasks/order-1/review/after?fromTab=completed',
    )
    expect(screen.getByTestId('pwa-partner-approved-card-after')).toHaveTextContent('Zatwierdzono: Stan po demontażu')
  })

  test('shows stale realtime data notice on a saved detail and refreshes only that detail', () => {
    const refreshTaskDetails = vi.fn()
    usePartnerTasksRuntimeMock.mockReturnValue(
      createRuntime(createDetails(), {
        syncState: 'error',
        refreshTaskDetails,
      }),
    )

    renderDetails(<PartnerTaskDetailsPage />)

    expect(screen.getByText('ZL/2026/0001')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-realtime-stale-data-notice')).toHaveTextContent('Nie udało się pobrać nowych danych')

    fireEvent.click(screen.getByTestId('pwa-realtime-stale-data-refresh'))

    expect(refreshTaskDetails).toHaveBeenCalledWith('order-1')
  })

  test('shows workDocumentation as informational and protocol as the primary signing task', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(createDetails({
      workDocumentation: {
        isAvailable: true,
        fileName: 'dokumentacja-prac-do-podpisu.pdf',
        downloadUrl: '/api/orders-v2/orders/order-1/work-documentation/generated-pdf/download',
        fingerprint: 'fingerprint-1',
        status: 'ready',
        generatedAt: '2026-04-10T12:16:00.000Z',
        approvalStatus: 'approved',
      },
      modernizationProtocol: {
        state: 'awaiting-signature',
        canUploadSigned: true,
        canDownloadGenerated: true,
        generatedAtUtc: '2026-04-10T12:20:00.000Z',
        signedFileName: null,
        signedPackageKind: null,
        signedFilesCount: 0,
        signedSubmittedAtUtc: null,
        approvedAtUtc: null,
        lastUpdatedAtUtc: '2026-04-10T12:20:00.000Z',
        coordinatorComment: null,
        revisionRequestedAtUtc: null,
      },
    })))

    renderDetails(<PartnerTaskDetailsPage />)

    const workDocumentation = screen.getByTestId('pwa-partner-work-documentation-info-section')
    const protocol = screen.getByTestId('pwa-partner-modernization-protocol-section')
    expect(workDocumentation).toHaveTextContent('Dokumentacja prac do wglądu')
    expect(workDocumentation).toHaveTextContent('To plik informacyjny')
    expect(screen.getByTestId('pwa-partner-work-documentation-info-download')).toHaveAttribute(
      'href',
      '/api/orders-v2/orders/order-1/work-documentation/generated-pdf/download',
    )
    expect(protocol).toHaveTextContent('Protokol Example demontaz')
    expect(protocol).toHaveTextContent('Pobierz protokół')
    expect(screen.getByTestId('pwa-partner-modernization-protocol-photos-mode')).toHaveAttribute(
      'href',
      '/tasks/order-1/modernization-protocol/photos',
    )
    expect(screen.queryByTestId('pwa-partner-signed-work-documentation-section')).not.toBeInTheDocument()
  })

  test('localizes foreman contact prompt instead of rendering backend copy', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(createDetails({
      foremanContact: {
        fullName: 'Jan Brygadzista',
        phone: '+48 700 100 100',
        contactPrompt: 'Masz pytania do zlecenia? Skontaktuj sie z przypisanym brygadzista.',
      },
    })))

    renderDetails(<PartnerTaskDetailsPage />, '/tasks/order-1', 'uk')

    const contactCard = screen.getByTestId('pwa-partner-foreman-contact-card')
    expect(contactCard).toHaveTextContent('Контакт особи, яка виконує це замовлення.')
    expect(contactCard).not.toHaveTextContent('Masz pytania do zlecenia')
  })

  test('hides not-generated modernization protocol until K3 is confirmed', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(createDetails({
      afterPartnerConfirmation: {
        status: 'pending',
        sentAt: '2026-04-10T12:00:00.000Z',
        confirmedAt: null,
        approvedByRole: null,
        note: null,
      },
      afterAttempts: [createPendingAfterAttempt()],
      modernizationProtocol: createModernizationProtocol({ state: 'not-generated' }),
      availableActions: ['approve_after', 'reject_after'],
    })))

    renderDetails(<PartnerTaskDetailsPage />)

    expect(screen.queryByTestId('pwa-partner-modernization-protocol-section')).not.toBeInTheDocument()
  })

  test('shows not-generated modernization protocol after K3 is confirmed', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(createDetails({
      modernizationProtocol: createModernizationProtocol({ state: 'not-generated' }),
    })))

    renderDetails(<PartnerTaskDetailsPage />)

    expect(screen.getByTestId('pwa-partner-modernization-protocol-section')).toBeInTheDocument()
  })

  test('shows actionable modernization protocol state even if K3 confirmation snapshot lags behind', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(createDetails({
      afterPartnerConfirmation: {
        status: 'pending',
        sentAt: '2026-04-10T12:00:00.000Z',
        confirmedAt: null,
        approvedByRole: null,
        note: null,
      },
      afterAttempts: [createPendingAfterAttempt()],
      modernizationProtocol: createModernizationProtocol({
        state: 'awaiting-signature',
        canUploadSigned: true,
        canDownloadGenerated: true,
      }),
      availableActions: ['approve_after', 'reject_after'],
    })))

    renderDetails(<PartnerTaskDetailsPage />)

    expect(screen.getByTestId('pwa-partner-modernization-protocol-section')).toBeInTheDocument()
  })

  test('promotes the active review card above protocol and marks it as the current action', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(createDetails({
      afterPartnerConfirmation: {
        status: 'pending',
        sentAt: '2026-04-10T12:00:00.000Z',
        confirmedAt: null,
        approvedByRole: null,
        note: null,
      },
      afterAttempts: [createPendingAfterAttempt()],
      modernizationProtocol: createModernizationProtocol({
        state: 'awaiting-signature',
        canUploadSigned: true,
        canDownloadGenerated: true,
      }),
      availableActions: ['approve_after', 'reject_after'],
    })))

    const { container } = renderDetails(<PartnerTaskDetailsPage />)

    const reviewCard = screen.getByTestId('pwa-partner-review-card-after')
    const protocol = screen.getByTestId('pwa-partner-modernization-protocol-section')
    expect(screen.getByTestId('pwa-partner-review-card-cta-badge')).toHaveTextContent('Do akceptacji')
    expect(reviewCard.firstElementChild).toHaveClass('border-accent/40')
    expect(reviewCard.firstElementChild).toHaveClass('bg-accent/5')
    expect(
      Array.from(container.querySelectorAll('[data-testid]')).indexOf(reviewCard),
    ).toBeLessThan(Array.from(container.querySelectorAll('[data-testid]')).indexOf(protocol))
  })

  test('keeps the promoted review card available in light and dark theme', () => {
    const details = createDetails({
      afterPartnerConfirmation: {
        status: 'pending',
        sentAt: '2026-04-10T12:00:00.000Z',
        confirmedAt: null,
        approvedByRole: null,
        note: null,
      },
      afterAttempts: [createPendingAfterAttempt()],
      availableActions: ['approve_after', 'reject_after'],
    })
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(details))

    const { unmount } = renderDetails(<PartnerTaskDetailsPage />, '/tasks/order-1', undefined, 'light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(screen.getByTestId('pwa-partner-review-card-cta-badge')).toBeInTheDocument()

    unmount()
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(details))
    renderDetails(<PartnerTaskDetailsPage />, '/tasks/order-1', undefined, 'dark')

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(screen.getByTestId('pwa-partner-review-card-cta-badge')).toBeInTheDocument()
  })

  test('uploads a selected signed protocol PDF through the modernization protocol flow', async () => {
    const uploadSignedModernizationProtocol = vi.fn().mockResolvedValue(undefined)
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(createDetails({
      workDocumentation: {
        isAvailable: true,
        fileName: 'dokumentacja-prac-do-podpisu.pdf',
        downloadUrl: '/api/orders-v2/orders/order-1/work-documentation/generated-pdf/download',
        fingerprint: 'fingerprint-1',
        status: 'ready',
        generatedAt: '2026-04-10T12:16:00.000Z',
        approvalStatus: 'approved',
      },
      modernizationProtocol: {
        state: 'awaiting-signature',
        canUploadSigned: true,
        canDownloadGenerated: true,
        generatedAtUtc: '2026-04-10T12:20:00.000Z',
        signedFileName: null,
        signedPackageKind: null,
        signedFilesCount: 0,
        signedSubmittedAtUtc: null,
        approvedAtUtc: null,
        lastUpdatedAtUtc: '2026-04-10T12:20:00.000Z',
        coordinatorComment: null,
        revisionRequestedAtUtc: null,
      },
    }), { uploadSignedModernizationProtocol }))

    renderDetails(<PartnerTaskDetailsPage />)

    fireEvent.click(screen.getByTestId('pwa-partner-modernization-protocol-upload'))

    const signedPdf = new File(['%PDF-1.7'], 'podpisany-protokol.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByTestId('pwa-partner-modernization-protocol-file-input'), {
      target: { files: [signedPdf] },
    })

    await waitFor(() => {
      expect(uploadSignedModernizationProtocol).toHaveBeenCalledWith('order-1', [signedPdf])
    })
  })

  test('shows submitted protocol photo package without signed workDocumentation UI', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(createDetails({
      workDocumentation: {
        isAvailable: true,
        fileName: 'dokumentacja-prac-do-podpisu.pdf',
        downloadUrl: '/api/orders-v2/orders/order-1/work-documentation/generated-pdf/download',
        fingerprint: 'fingerprint-1',
        status: 'ready',
        generatedAt: '2026-04-10T12:16:00.000Z',
        approvalStatus: 'approved',
      },
      modernizationProtocol: {
        state: 'signed-pending-review',
        canUploadSigned: false,
        canDownloadGenerated: true,
        generatedAtUtc: '2026-04-10T12:20:00.000Z',
        signedFileName: null,
        signedPackageKind: 'photos',
        signedFilesCount: 3,
        signedSubmittedAtUtc: '2026-05-09T11:57:53.8851412+00:00',
        approvedAtUtc: null,
        lastUpdatedAtUtc: '2026-05-09T11:57:53.8851412+00:00',
        coordinatorComment: null,
        revisionRequestedAtUtc: null,
      },
    })))

    renderDetails(<PartnerTaskDetailsPage />)

    const protocol = screen.getByTestId('pwa-partner-modernization-protocol-section')
    expect(protocol).toHaveTextContent('Zdjęcia podpisanego protokołu: 3')
    expect(protocol).toHaveTextContent('Wyslano. Koordynator zweryfikuje podpis.')
    expect(screen.queryByTestId('pwa-partner-signed-work-documentation-section')).not.toBeInTheDocument()
  })

  test('rejects mixing PDF and photos before protocol upload', () => {
    const uploadSignedModernizationProtocol = vi.fn()
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(createDetails({
      workDocumentation: {
        isAvailable: true,
        fileName: 'dokumentacja-prac-do-podpisu.pdf',
        downloadUrl: '/api/orders-v2/orders/order-1/work-documentation/generated-pdf/download',
        fingerprint: 'fingerprint-1',
        status: 'ready',
        generatedAt: '2026-04-10T12:16:00.000Z',
        approvalStatus: 'approved',
      },
      modernizationProtocol: {
        state: 'awaiting-signature',
        canUploadSigned: true,
        canDownloadGenerated: true,
        generatedAtUtc: '2026-04-10T12:20:00.000Z',
        signedFileName: null,
        signedPackageKind: null,
        signedFilesCount: 0,
        signedSubmittedAtUtc: null,
        approvedAtUtc: null,
        lastUpdatedAtUtc: '2026-04-10T12:20:00.000Z',
        coordinatorComment: null,
        revisionRequestedAtUtc: null,
      },
    }), { uploadSignedModernizationProtocol }))

    renderDetails(<PartnerTaskDetailsPage />)

    fireEvent.click(screen.getByTestId('pwa-partner-modernization-protocol-upload'))

    const signedPdf = new File(['%PDF-1.7'], 'podpisany.pdf', { type: 'application/pdf' })
    const photo = new File(['image'], 'strona-1.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByTestId('pwa-partner-modernization-protocol-file-input'), {
      target: { files: [signedPdf, photo] },
    })

    expect(screen.getByText('W jednej wysyłce dodaj jeden PDF albo zdjęcia, bez mieszania typów.')).toBeInTheDocument()
    expect(uploadSignedModernizationProtocol).not.toHaveBeenCalled()
  })

  test('opens protocol photo package manager as a separate screen', () => {
    usePartnerTasksRuntimeMock.mockReturnValue(createRuntime(createDetails({
      workDocumentation: {
        isAvailable: true,
        fileName: 'dokumentacja-prac-do-podpisu.pdf',
        downloadUrl: '/api/orders-v2/orders/order-1/work-documentation/generated-pdf/download',
        fingerprint: 'fingerprint-1',
        status: 'ready',
        generatedAt: '2026-04-10T12:16:00.000Z',
        approvalStatus: 'approved',
      },
      modernizationProtocol: {
        state: 'revision-requested',
        canUploadSigned: true,
        canDownloadGenerated: true,
        generatedAtUtc: '2026-04-10T12:20:00.000Z',
        signedFileName: null,
        signedPackageKind: null,
        signedFilesCount: 0,
        signedSubmittedAtUtc: null,
        approvedAtUtc: null,
        lastUpdatedAtUtc: '2026-04-10T12:20:00.000Z',
        coordinatorComment: 'Doslij wyrazniejsze zdjecia.',
        revisionRequestedAtUtc: '2026-04-10T13:00:00.000Z',
      },
    })))

    renderDetails(<PartnerTaskDetailsPage />)

    expect(screen.getByTestId('pwa-partner-modernization-protocol-photos-mode')).toHaveAttribute(
      'href',
      '/tasks/order-1/modernization-protocol/photos',
    )
  })
})
