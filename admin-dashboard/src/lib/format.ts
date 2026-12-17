// The backend stores naive UTC datetimes (no "Z"), so add it before parsing.
export function toDate(iso: string): Date {
  return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`)
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '-'
  return toDate(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function fmtAgo(iso: string): string {
  const s = Math.round((Date.now() - toDate(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}

/** "vehicle_breakdown" -> "Vehicle breakdown" */
export function label(value: string): string {
  const s = value.replace(/_/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const pct = (n: number, digits = 0) => `${n.toFixed(digits)}%`
