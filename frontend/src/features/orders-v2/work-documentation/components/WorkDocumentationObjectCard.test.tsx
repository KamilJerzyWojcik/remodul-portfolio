import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { WorkDocumentationObjectCard } from './WorkDocumentationObjectCard'

describe('WorkDocumentationObjectCard', () => {
  test('shows missing-on-store exception and does not render photo placeholders', () => {
    render(
      <WorkDocumentationObjectCard
        name="Agregat z planu"
        isClientWarehouse
        clientWarehouseLabel="Magazyn klienta"
        isMissingOnStore
        missingOnStoreComment="Obiektu nie ma na sklepie"
        completeness="complete"
        demolitionSection={{
          title: 'Demontaż',
          statusLabel: 'Zaliczone wyjątkiem',
          emptyMessage: null,
          photoCountLabel: 'Brak obiektu na sklepie',
          shotSlots: [],
          extraPhotos: [],
        }}
        warehouseReceiptSection={null}
        previewUrls={{}}
        isPreviewLoading={false}
        language="pl"
      />,
    )

    const exception = screen.getByTestId('orders-v2-work-documentation-object-missing-on-store')
    expect(exception).toHaveTextContent('Zaliczone wyjątkiem')
    expect(exception).toHaveTextContent('Obiektu nie ma na sklepie')
    expect(screen.getByText('Brak obiektu na sklepie')).toBeInTheDocument()
    expect(screen.queryByText('Demontaż')).not.toBeInTheDocument()
    expect(screen.queryByText('Kwit magazynowy')).not.toBeInTheDocument()
  })

  test('shows cancellation reason and does not render object photos', () => {
    render(
      <WorkDocumentationObjectCard
        name="Agregat z planu"
        isCancelledWithReason
        cancellationReason="Klient nie udostepnil obiektu do demontazu."
        cancellationMetaLabel="podwykonawca, 14.04.2026 09:10"
        completeness="complete"
        demolitionSection={{
          title: 'Demontaż',
          statusLabel: 'Zaliczone bez zdjęć',
          emptyMessage: null,
          photoCountLabel: 'Zaliczone bez zdjęć',
          shotSlots: [],
          extraPhotos: [],
        }}
        warehouseReceiptSection={null}
        previewUrls={{}}
        isPreviewLoading={false}
        language="pl"
      />,
    )

    const cancellation = screen.getByTestId('orders-v2-work-documentation-object-cancelled')
    expect(cancellation).toHaveTextContent('Zaliczone bez zdjęć')
    expect(cancellation).toHaveTextContent('Klient nie udostepnil obiektu do demontazu.')
    expect(cancellation).toHaveTextContent('podwykonawca, 14.04.2026 09:10')
    expect(screen.queryByText('Demontaż')).not.toBeInTheDocument()
  })
})
