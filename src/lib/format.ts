export function loc(city?: string | null, state?: string | null) {
  return [city, state].filter(Boolean).join(', ') || '—'
}

export function timeAgo(iso?: string | null) {
  if (!iso) return '—'
  const ms = Date.now() - new Date(iso).getTime()
  const m = Math.floor(ms / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return `${d}d ago`
}

export function typeLabel(t: string) {
  if (t === 'EVENT_PLANNER') return 'Planner'
  if (t === 'VENUE') return 'Venue'
  return 'Other'
}
