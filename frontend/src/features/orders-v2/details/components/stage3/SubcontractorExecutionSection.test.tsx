import { fireEvent, render, screen } from '@testing-library/react'
import type { OrdersV2Worker } from '../../../ordersV2Api'
import { SubcontractorExecutionSection } from './SubcontractorExecutionSection'

const workers: OrdersV2Worker[] = [
  {
    workerId: 'worker-sub-1',
    subcontractorId: 'sub-1',
    firstName: 'Ala',
    lastName: 'Monter',
    phone: '',
    email: '',
    isActive: true,
  },
  {
    workerId: 'worker-sub-2',
    subcontractorId: 'sub-1',
    firstName: 'Ola',
    lastName: 'Monter',
    phone: '',
    email: '',
    isActive: true,
  },
]

function renderSection(overrides: Partial<Parameters<typeof SubcontractorExecutionSection>[0]> = {}) {
  const onSetForemanWorkerId = vi.fn()
  const onToggleWorkersDropdown = vi.fn()
  const onToggleWorker = vi.fn()
  const onEnterEditMode = vi.fn()
  const onConfirmCrew = vi.fn()

  render(
    <SubcontractorExecutionSection
      detailsVm={{
        location: 'Lodz, ul. Delegowana 7',
        executionDate: '2026-03-31',
        coordinatorContact: 'Jan Koordynator',
      }}
      formVm={{
        isEditing: true,
        workers,
        foremanWorkerId: '',
        workerIds: [],
        isWorkersDropdownOpen: true,
        selectedWorkers: [],
        foremanLabel: '-',
        workerLabels: '-',
        error: null,
        completed: false,
      }}
      actionsVm={{
        setForemanWorkerId: onSetForemanWorkerId,
        toggleWorkersDropdown: onToggleWorkersDropdown,
        toggleWorker: onToggleWorker,
        enterEditMode: onEnterEditMode,
        confirmCrew: onConfirmCrew,
      }}
      t={(key) => key}
      {...overrides}
    />,
  )

  return {
    onSetForemanWorkerId,
    onToggleWorkersDropdown,
    onToggleWorker,
    onEnterEditMode,
    onConfirmCrew,
  }
}

describe('SubcontractorExecutionSection', () => {
  test('renderuje tryb edycji i przekazuje akcje formularza', () => {
    const {
      onSetForemanWorkerId,
      onToggleWorkersDropdown,
      onToggleWorker,
      onConfirmCrew,
    } = renderSection()

    expect(screen.getByTestId('orders-v2-details-subcontractor-crew')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-subcontractor-crew-edit-panel')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-subcontractor-selected-workers')).toHaveTextContent('Brak wybranych pracownikow.')

    fireEvent.click(screen.getByTestId('orders-v2-subcontractor-workers-toggle'))
    fireEvent.click(screen.getByTestId('orders-v2-subcontractor-worker-option-worker-sub-1').querySelector('input') as HTMLInputElement)
    fireEvent.change(screen.getByTestId('orders-v2-subcontractor-foreman'), { target: { value: 'worker-sub-1' } })
    fireEvent.click(screen.getByTestId('orders-v2-subcontractor-confirm-crew'))

    expect(onToggleWorkersDropdown).toHaveBeenCalled()
    expect(onToggleWorker).toHaveBeenCalledWith('worker-sub-1')
    expect(onSetForemanWorkerId).toHaveBeenCalledWith('worker-sub-1')
    expect(onConfirmCrew).toHaveBeenCalled()
  })

  test('renderuje readonly i pozwala wejsc ponownie w edycje', () => {
    const { onEnterEditMode } = renderSection({
      formVm: {
        isEditing: false,
        workers,
        foremanWorkerId: '',
        workerIds: [],
        isWorkersDropdownOpen: false,
        selectedWorkers: [],
        foremanLabel: 'Ala Monter',
        workerLabels: 'Ala Monter, Ola Monter',
        error: null,
        completed: false,
      },
    })

    expect(screen.getByTestId('orders-v2-subcontractor-crew-readonly')).toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-subcontractor-crew-readonly-foreman')).toHaveTextContent('Ala Monter')
    expect(screen.getByTestId('orders-v2-subcontractor-crew-readonly-workers')).toHaveTextContent('Ala Monter, Ola Monter')
    expect(screen.queryByTestId('orders-v2-subcontractor-confirm-crew')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('orders-v2-subcontractor-crew-edit'))

    expect(onEnterEditMode).toHaveBeenCalled()
  })

  test('renderuje banner bledu i sukcesu', () => {
    renderSection({
      formVm: {
        isEditing: true,
        workers,
        foremanWorkerId: '',
        workerIds: [],
        isWorkersDropdownOpen: true,
        selectedWorkers: [],
        foremanLabel: '-',
        workerLabels: '-',
        error: 'MISSING_FOREMAN',
        completed: true,
      },
    })

    expect(screen.getByTestId('orders-v2-subcontractor-crew-error')).toHaveTextContent('MISSING_FOREMAN')
    expect(screen.getByTestId('orders-v2-subcontractor-crew-completed')).toBeInTheDocument()
  })
})
