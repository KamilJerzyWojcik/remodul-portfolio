import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { PwaBootstrapProvider, usePwaBootstrap } from './PwaBootstrapProvider'
import { PWA_STORAGE_KEYS } from '../shared/pwaStorage'

const storageMock = vi.hoisted(() => ({
  readPwaStateValue: vi.fn(),
}))

vi.mock('../shared/pwaStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../shared/pwaStorage')>()

  return {
    ...actual,
    readPwaStateValue: storageMock.readPwaStateValue,
  }
})

vi.mock('../features/auth/authStorage', () => ({
  readStoredAuthSession: vi.fn(async () => null),
}))

function SnapshotProbe() {
  const bootstrap = usePwaBootstrap()

  return (
    <div>
      <span data-testid="bootstrap-language">{bootstrap.snapshot.language}</span>
      <span data-testid="bootstrap-hydrated">{String(bootstrap.isHydrated)}</span>
    </div>
  )
}

describe('PwaBootstrapProvider', () => {
  beforeEach(() => {
    storageMock.readPwaStateValue.mockReset()
  })

  test('accepts a stored Ukrainian language preference', async () => {
    storageMock.readPwaStateValue.mockImplementation(async (key: string) => (
      key === PWA_STORAGE_KEYS.language ? 'uk' : null
    ))

    render(
      <PwaBootstrapProvider>
        <SnapshotProbe />
      </PwaBootstrapProvider>,
    )

    await waitFor(() => expect(screen.getByTestId('bootstrap-hydrated')).toHaveTextContent('true'))
    expect(screen.getByTestId('bootstrap-language')).toHaveTextContent('uk')
  })

  test('falls back to Polish when the stored language is unsupported', async () => {
    storageMock.readPwaStateValue.mockImplementation(async (key: string) => (
      key === PWA_STORAGE_KEYS.language ? 'de' : null
    ))

    render(
      <PwaBootstrapProvider>
        <SnapshotProbe />
      </PwaBootstrapProvider>,
    )

    await waitFor(() => expect(screen.getByTestId('bootstrap-hydrated')).toHaveTextContent('true'))
    expect(screen.getByTestId('bootstrap-language')).toHaveTextContent('pl')
  })
})
