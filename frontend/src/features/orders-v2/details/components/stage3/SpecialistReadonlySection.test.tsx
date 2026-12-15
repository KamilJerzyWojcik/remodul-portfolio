import { fireEvent, render, screen } from '@testing-library/react'
import { SpecialistReadonlySection } from './SpecialistReadonlySection'

describe('SpecialistReadonlySection', () => {
  test('renders execution readonly state and downloads workDocumentation', () => {
    const downloadWorkDocumentation = vi.fn()

    render(
      <SpecialistReadonlySection
        vm={{
          title: 'ordersV2.details.stage3ReadonlyTitle',
          isInvoiceStage: false,
          workDocumentationStoredPath: 'C:\\RemodulFiles\\order-5\\PCA_ORD_13447.pdf',
          workDocumentationFileName: 'PCA_ORD_13447.pdf',
          invoiceIssued: '',
          checklist: [
            { key: 'workDocumentation', complete: true },
          ],
        }}
        actionsVm={{
          downloadWorkDocumentation,
        }}
        t={(key) => key}
      />,
    )

    expect(screen.getByTestId('orders-v2-stage3-panel-specialist-readonly')).toBeInTheDocument()
    expect(screen.getByText('ordersV2.details.stage3ReadonlyTitle')).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-specialist-stage3-invoice-issued')).not.toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-specialist-stage3-work-documentation-name')).toHaveTextContent('PCA_ORD_13447.pdf')

    fireEvent.click(screen.getByTestId('orders-v2-specialist-stage3-work-documentation-download'))

    expect(downloadWorkDocumentation).toHaveBeenCalledTimes(1)
  })

  test('renders invoice details on invoice stage', () => {
    render(
      <SpecialistReadonlySection
        vm={{
          title: 'ordersV2.details.stage4ReadonlyTitle',
          isInvoiceStage: true,
          workDocumentationStoredPath: 'C:\\RemodulFiles\\order-6\\PCA_ORD_20001.pdf',
          workDocumentationFileName: 'PCA_ORD_20001.pdf',
          invoiceIssued: 'FV/12/03/2026',
          checklist: [
            { key: 'modernizationProtocol', complete: true },
          ],
        }}
        actionsVm={{
          downloadWorkDocumentation: vi.fn(),
        }}
        t={(key) => key}
      />,
    )

    expect(screen.getByText('ordersV2.details.stage4ReadonlyTitle')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-specialist-stage3-invoice-issued')).toHaveTextContent('FV/12/03/2026')
    expect(screen.getByTestId('orders-v2-specialist-stage3-checklist')).toBeInTheDocument()
  })
})
