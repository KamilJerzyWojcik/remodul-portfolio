export function toDateOnly(value: string): Date {
  const parsed = new Date(`${value}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) {
    return new Date(0)
  }

  parsed.setHours(0, 0, 0, 0)
  return parsed
}
