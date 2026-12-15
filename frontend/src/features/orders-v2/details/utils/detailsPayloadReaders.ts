export function readPayloadGuid(payload: Record<string, unknown> | null, key: string): string {
  if (!payload) return ''
  const value = payload[key]
  return typeof value === 'string' ? value : ''
}

export function readPayloadGuidList(payload: Record<string, unknown> | null, key: string): string[] {
  if (!payload) return []
  const value = payload[key]
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

export function readPayloadString(payload: Record<string, unknown> | null, key: string): string {
  if (!payload) return ''
  const value = payload[key]
  return typeof value === 'string' ? value.trim() : ''
}

export function readPayloadStringList(payload: Record<string, unknown> | null, key: string): string[] {
  if (!payload) return []
  const value = payload[key]
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
}
