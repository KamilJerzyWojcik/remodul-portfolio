import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { saveBlobAsFile } from '../../../shared/api/fileDownload'
import {
  downloadOrderV2GeneratedWorkDocumentationPdf,
  downloadOrderV2ModernizationProtocolPdf,
  downloadOrderV2SealedWorkDocumentationPdf,
  downloadOrderV2SignedModernizationProtocolPackage,
  downloadOrderV2TechnicalPdf,
  getOrderV2Documents,
  type OrdersV2DocumentsManifest,
} from '../ordersV2Api'
import { CoordinatorOrderDocumentsPage } from './CoordinatorOrderDocumentsPage'

vi.mock('../ordersV2Api', async () => {
  const actual = await vi.importActual<typeof import('../ordersV2Api')>('../ordersV2Api')
  return {
    ...actual,
    downloadOrderV2GeneratedWorkDocumentationPdf: vi.fn(),
    downloadOrderV2ModernizationProtocolPdf: vi.fn(),
    downloadOrderV2SealedWorkDocumentationPdf: vi.fn(),
    downloadOrderV2SignedModernizationProtocolPackage: vi.fn(),
    downloadOrderV2TechnicalPdf: vi.fn(),
    getOrderV2Documents: vi.fn(),
  }
})

vi.mock('../../../shared/api/fileDownload', async () => {
  const actual = await vi.importActual<typeof import('../../../shared/api/fileDownload')>('../../../shared/api/fileDownload')
  return {
    ...actual,
    saveBlobAsFile: vi.fn(),
  }
})

const getDocumentsMock = vi.mocked(getOrderV2Documents)
const downloadTechnicalMock = vi.mocked(downloadOrderV2TechnicalPdf)
const downloadGeneratedMock = vi.mocked(downloadOrderV2GeneratedWorkDocumentationPdf)
const downloadSealedMock = vi.mocked(downloadOrderV2SealedWorkDocumentationPdf)
const downloadProtocolMock = vi.mocked(downloadOrderV2ModernizationProtocolPdf)
const downloadSignedProtocolMock = vi.mocked(downloadOrderV2SignedModernizationProtocolPackage)
const saveBlobMock = vi.mocked(saveBlobAsFile)

const generatedManifest: OrdersV2DocumentsManifest = {
  orderId: 'order-1',
  orderNumber: 'ZLV2-1',
  location: 'Warszawa, ul. Dokumentowa 77',
  executionDate: '2026-04-03',
  items: [
    {
      documentKey: 'technical-old',
      category: 'specialist',
      title: 'Stara technologia',
      fileName: 'old-tech.pdf',
      status: 'available',
      createdAt: '2026-04-01T10:00:00Z',
      sourceRole: 'Specjalista',
      downloadKind: 'technicalPdf',
      technology: 'old',
      submissionId: null,
    },
    {
      documentKey: 'technical-new',
      category: 'specialist',
      title: 'Nowa technologia',
      fileName: null,
      status: 'pending',
      createdAt: null,
      sourceRole: 'Specjalista',
      downloadKind: 'technicalPdf',
      technology: 'new',
      submissionId: null,
    },
    {
      documentKey: 'work-documentation-generated',
      category: 'workDocumentation',
      title: 'PDF finalny dokumentacji prac terenowego',
      fileName: 'work-documentation-final.pdf',
      status: 'available',
      createdAt: '2026-04-02T10:00:00Z',
      sourceRole: 'Koordynator',
      downloadKind: 'generatedWorkDocumentationPdf',
      technology: null,
      submissionId: null,
    },
    {
      documentKey: 'modernization-protocol-generated',
      category: 'modernizationProtocol',
      title: 'Protokol Example demontaz',
      fileName: 'protokol.pdf',
      status: 'available',
      createdAt: '2026-04-03T10:00:00Z',
      sourceRole: 'Koordynator',
      downloadKind: 'modernizationProtocolPdf',
      technology: null,
      submissionId: null,
    },
    {
      documentKey: 'modernization-protocol-signed-package',
      category: 'modernizationProtocol',
      title: 'Podpisany pakiet protokolu partnera',
      fileName: 'signed-protocol.zip',
      status: 'available',
      createdAt: '2026-04-03T09:00:00Z',
      sourceRole: 'Partner',
      downloadKind: 'signedModernizationProtocolPackage',
      technology: null,
      submissionId: null,
    },
  ],
}

const sealedManifest: OrdersV2DocumentsManifest = {
  ...generatedManifest,
  items: generatedManifest.items.map((item) =>
    item.documentKey === 'work-documentation-generated'
      ? {
          documentKey: 'work-documentation-sealed',
          category: 'workDocumentation',
          title: 'Finalny PDF dokumentacji prac',
          fileName: 'work-documentation-sealed.pdf',
          status: 'available',
          createdAt: '2026-04-02T11:00:00Z',
          sourceRole: 'Koordynator',
          downloadKind: 'sealedWorkDocumentationPdf',
          technology: null,
          submissionId: null,
        }
      : item,
  ),
}

function renderPage() {
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={['/orders-v2/orders/order-1/documents']}>
        <Routes>
          <Route path="/orders-v2/orders/:orderId/documents" element={<CoordinatorOrderDocumentsPage />} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  )
}

describe('CoordinatorOrderDocumentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getDocumentsMock.mockResolvedValue(generatedManifest)
    downloadTechnicalMock.mockResolvedValue({ blob: new Blob(['old']), fileName: 'old-tech.pdf' })
    downloadGeneratedMock.mockResolvedValue({ blob: new Blob(['generated']), fileName: 'work-documentation-final.pdf' })
    downloadSealedMock.mockResolvedValue({ blob: new Blob(['sealed']), fileName: 'work-documentation-sealed.pdf' })
    downloadProtocolMock.mockResolvedValue({ blob: new Blob(['protocol']), fileName: 'protokol.pdf' })
    downloadSignedProtocolMock.mockResolvedValue({ blob: new Blob(['signed-protocol']), fileName: 'signed-protocol.zip' })
  })

  test('renders generated workDocumentation before sealing and uses generated workDocumentation download', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByTestId('coordinator-documents-page')).toBeInTheDocument())

    expect(screen.getByTestId('coordinator-documents-section-specialist')).toHaveTextContent('Pliki od specjalisty')
    expect(screen.getByTestId('coordinator-documents-section-work-documentation')).toHaveTextContent('Dokumentacja prac')
    expect(screen.getByTestId('coordinator-documents-section-modernization-protocol')).toHaveTextContent('Protokol do podpisu')
    expect(screen.getByTestId('coordinator-documents-row-work-documentation-generated')).toHaveTextContent('PDF finalny dokumentacji prac terenowego')
    expect(screen.queryByTestId('coordinator-documents-row-work-documentation-sealed')).not.toBeInTheDocument()
    expect(screen.getByTestId('coordinator-documents-row-technical-new')).toHaveTextContent('Ten plik jeszcze sie nie pojawil')
    expect(screen.queryByTestId('coordinator-documents-download-technical-new')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('coordinator-documents-download-technical-old'))
    await waitFor(() => expect(downloadTechnicalMock).toHaveBeenCalledWith('order-1', 'old'))
    expect(saveBlobMock).toHaveBeenCalledWith(expect.any(Blob), 'old-tech.pdf')

    fireEvent.click(screen.getByTestId('coordinator-documents-download-work-documentation-generated'))
    await waitFor(() => expect(downloadGeneratedMock).toHaveBeenCalledWith('order-1'))

    fireEvent.click(screen.getByTestId('coordinator-documents-download-modernization-protocol-generated'))
    await waitFor(() => expect(downloadProtocolMock).toHaveBeenCalledWith('order-1'))

    fireEvent.click(screen.getByTestId('coordinator-documents-download-modernization-protocol-signed-package'))
    await waitFor(() => expect(downloadSignedProtocolMock).toHaveBeenCalledWith('order-1'))
  })

  test('renders sealed workDocumentation after sealing and uses sealed workDocumentation download', async () => {
    getDocumentsMock.mockResolvedValue(sealedManifest)
    renderPage()

    await waitFor(() => expect(screen.getByTestId('coordinator-documents-page')).toBeInTheDocument())

    expect(screen.getByTestId('coordinator-documents-row-work-documentation-sealed')).toHaveTextContent('Finalny PDF dokumentacji prac')
    expect(screen.queryByTestId('coordinator-documents-row-work-documentation-generated')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('coordinator-documents-download-work-documentation-sealed'))
    await waitFor(() => expect(downloadSealedMock).toHaveBeenCalledWith('order-1'))
  })
})
