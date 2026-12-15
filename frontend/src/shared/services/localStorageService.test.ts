import {
  readStorage,
  readStorageRaw,
  removeStorage,
  removeStorageRaw,
  writeStorage,
  writeStorageRaw,
} from './localStorageService'

beforeEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

test('zapisuje i odczytuje wartosc dla klucza domenowego', () => {
  writeStorage('theme', 'dark')
  expect(readStorage('theme')).toBe('dark')
})

test('usuwa wartosc dla klucza domenowego', () => {
  writeStorage('theme', 'dark')
  removeStorage('theme')
  expect(readStorage('theme')).toBeNull()
})

test('readStorage zwraca null gdy storage rzuci wyjatkiem', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('storage unavailable')
  })

  expect(readStorage('language')).toBeNull()
})

test('writeStorage i removeStorage nie rzucaja gdy storage rzuca wyjatkiem', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('storage unavailable')
  })
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
    throw new Error('storage unavailable')
  })

  expect(() => writeStorage('language', 'pl')).not.toThrow()
  expect(() => removeStorage('language')).not.toThrow()
})

test('raw helpers zapisują i usuwają wartość dla dynamicznego klucza', () => {
  writeStorageRaw('remodul_section_orders-v2', 'true')

  expect(readStorageRaw('remodul_section_orders-v2')).toBe('true')

  removeStorageRaw('remodul_section_orders-v2')

  expect(readStorageRaw('remodul_section_orders-v2')).toBeNull()
})

test('raw helpers nie rzucają gdy storage rzuca wyjątkiem', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('storage unavailable')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('storage unavailable')
  })
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
    throw new Error('storage unavailable')
  })

  expect(readStorageRaw('dynamic-key')).toBeNull()
  expect(() => writeStorageRaw('dynamic-key', 'value')).not.toThrow()
  expect(() => removeStorageRaw('dynamic-key')).not.toThrow()
})
