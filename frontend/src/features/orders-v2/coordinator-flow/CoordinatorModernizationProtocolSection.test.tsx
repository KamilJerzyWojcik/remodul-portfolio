import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import {
  CoordinatorModernizationProtocolSection,
  type ModernizationProtocolSnapshot,
} from './CoordinatorModernizationProtocolSection'
import {
  downloadOrderV2ModernizationProtocolPdf,
  downloadOrderV2SignedModernizationProtocolPackage,
} from '../ordersV2Api'
import { saveBlobAsFile } from '../../../shared/api/fileDownload'

vi.mock('../ordersV2Api', () => ({
  downloadOrderV2ModernizationProtocolPdf: vi.fn(() =>
    Promise.resolve({ blob: new Blob(['pdf']), fileName: 'protocol.pdf' }),
  ),
  downloadOrderV2SignedModernizationProtocolPackage: vi.fn(() =>
    Promise.resolve({ blob: new Blob(['zip']), fileName: 'signed.zip' }),
  ),
}))

vi.mock('../../../shared/api/fileDownload', () => ({
  saveBlobAsFile: vi.fn(),
}))

const downloadGeneratedMock = vi.mocked(downloadOrderV2ModernizationProtocolPdf)
const downloadSignedMock = vi.mocked(downloadOrderV2SignedModernizationProtocolPackage)
const saveBlobMock = vi.mocked(saveBlobAsFile)

function t(key: string) {
  return key
}

const idleStep = {
  generate: () => Promise.resolve(),
  approveSigned: () => Promise.resolve(),
  requestRevision: () => Promise.resolve(),
  pendingAction: null,
  isSaving: false,
  errorKey: null,
} as const

function notGeneratedSnapshot(): ModernizationProtocolSnapshot {
  return { state: 'not-generated' }
}

describe('CoordinatorModernizationProtocolSection', () => {
  test('Generate button is disabled when the foreman-after gate is not cleared', () => {
    render(
      <CoordinatorModernizationProtocolSection
        orderId="order-1"
        snapshot={notGeneratedSnapshot()}
        step={idleStep}
        generateActionState={{
          canGenerate: false,
          blockerKey: 'ordersV2.coordinatorFlow.workDocumentation.blockers.waitingForAfterWorkDecision',
        }}
        t={t}
      />,
    )

    const generateButton = screen.getByTestId('coordinator-flow-modernization-protocol-generate')
    expect(generateButton).toBeDisabled()
  })

  test('Generate button is enabled once the foreman after stage is approved', () => {
    render(
      <CoordinatorModernizationProtocolSection
        orderId="order-1"
        snapshot={notGeneratedSnapshot()}
        step={idleStep}
        generateActionState={{ canGenerate: true, blockerKey: null }}
        t={t}
      />,
    )

    const generateButton = screen.getByTestId('coordinator-flow-modernization-protocol-generate')
    expect(generateButton).not.toBeDisabled()
  })

  test('downloads the generated protocol in the background instead of opening a new tab', async () => {
    render(
      <CoordinatorModernizationProtocolSection
        orderId="order-1"
        snapshot={{ state: 'awaiting-signature' }}
        step={idleStep}
        generateActionState={{ canGenerate: true, blockerKey: null }}
        t={t}
      />,
    )

    const button = screen.getByTestId('coordinator-flow-modernization-protocol-download-generated')
    expect(button.tagName).toBe('BUTTON')

    fireEvent.click(button)

    await waitFor(() => expect(saveBlobMock).toHaveBeenCalled())
    expect(downloadGeneratedMock).toHaveBeenCalledWith('order-1')
  })

  test('downloads the signed package in the background instead of opening a new tab', async () => {
    render(
      <CoordinatorModernizationProtocolSection
        orderId="order-1"
        snapshot={{ state: 'signed-pending-review' }}
        step={idleStep}
        generateActionState={{ canGenerate: true, blockerKey: null }}
        t={t}
      />,
    )

    const button = screen.getByTestId('coordinator-flow-modernization-protocol-download-signed')
    expect(button.tagName).toBe('BUTTON')

    fireEvent.click(button)

    await waitFor(() => expect(saveBlobMock).toHaveBeenCalled())
    expect(downloadSignedMock).toHaveBeenCalledWith('order-1')
  })
})
