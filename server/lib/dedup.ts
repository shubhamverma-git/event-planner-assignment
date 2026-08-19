import { dice } from './normalize.ts'

export type OrgRow = {
  id: string
  type: string
  business_name: string
  normalized_business_name: string
  website: string | null
  normalized_domain: string | null
  phone: string | null
  normalized_phone: string | null
  email: string | null
  city: string | null
  state: string | null
  status: string
}

export type MatchResult = {
  a: string
  b: string
  confidence: number
  reasons: string[]
}

export function scorePair(a: OrgRow, b: OrgRow): MatchResult | null {
  if (a.id === b.id) return null
  if (a.status !== 'ACTIVE' || b.status !== 'ACTIVE') return null

  const reasons: string[] = []
  let score = 0

  const add = (w: number, reason: string) => {
    score = Math.min(1, score + w)
    reasons.push(reason)
  }

  if (a.normalized_domain && a.normalized_domain === b.normalized_domain) {
    add(0.45, 'Website / domain match')
  }
  if (a.normalized_phone && a.normalized_phone === b.normalized_phone) {
    add(0.3, 'Phone match')
  }
  if (a.email && b.email && a.email === b.email) {
    add(0.3, 'Email match')
  }
  if (
    a.normalized_business_name &&
    a.normalized_business_name === b.normalized_business_name
  ) {
    add(0.2, 'Exact normalized name')
  }

  const nameSim = dice(a.normalized_business_name, b.normalized_business_name)
  const sameCity =
    Boolean(a.city && b.city && a.city.toLowerCase() === b.city.toLowerCase())
  const sameState = Boolean(a.state && b.state && a.state === b.state)

  if (a.normalized_business_name === b.normalized_business_name && sameCity) {
    add(0.18, 'Name + city')
  }
  if (nameSim >= 0.86 && sameCity && sameState) {
    add(0.22, 'Name similarity + location')
  }
  if (nameSim >= 0.72) {
    add(0.15 * nameSim, `Fuzzy name similarity (${Math.round(nameSim * 100)}%)`)
  }

  if (a.type !== b.type) {
    const hard =
      a.normalized_domain === b.normalized_domain ||
      (a.normalized_phone && a.normalized_phone === b.normalized_phone)
    if (!hard) return null
  }

  if (score < 0.8) return null
  const [left, right] = a.id < b.id ? [a.id, b.id] : [b.id, a.id]
  return { a: left, b: right, confidence: Math.round(score * 1000) / 1000, reasons }
}

export function findCandidates(orgs: OrgRow[]): MatchResult[] {
  const blocks = new Map<string, OrgRow[]>()
  const addTo = (key: string, o: OrgRow) => {
    if (!key) return
    const arr = blocks.get(key) || []
    arr.push(o)
    blocks.set(key, arr)
  }
  for (const o of orgs) {
    if (o.normalized_domain) addTo(`d:${o.normalized_domain}`, o)
    if (o.normalized_phone) addTo(`p:${o.normalized_phone}`, o)
    if (o.email) addTo(`e:${o.email}`, o)
    addTo(`n:${o.normalized_business_name.slice(0, 8)}:${(o.city || '').toLowerCase()}`, o)
  }

  const seen = new Set<string>()
  const out: MatchResult[] = []
  for (const group of blocks.values()) {
    const uniq = [...new Map(group.map((g) => [g.id, g])).values()]
    for (let i = 0; i < uniq.length; i++) {
      for (let j = i + 1; j < uniq.length; j++) {
        const m = scorePair(uniq[i], uniq[j])
        if (!m) continue
        const key = `${m.a}|${m.b}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push(m)
      }
    }
  }
  return out.sort((x, y) => y.confidence - x.confidence)
}

export function band(confidence: number) {
  if (confidence >= 0.95) return 'high'
  if (confidence >= 0.8) return 'review'
  return 'low'
}
