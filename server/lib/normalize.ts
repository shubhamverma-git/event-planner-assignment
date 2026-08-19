const LEGAL_SUFFIX =
  /\b(llc|l\.l\.c\.|inc|inc\.|incorporated|ltd|ltd\.|co|co\.|company|corp|corp\.|llp|pllc|pc)\b/gi

const US_STATES: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA',
  hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS',
  kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA',
  michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO', montana: 'MT',
  nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND',
  ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI',
  'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT',
  vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV',
  wisconsin: 'WI', wyoming: 'WY', 'district of columbia': 'DC', dc: 'DC',
}

export function normalizeBusinessName(name: string | null | undefined): string {
  if (!name) return ''
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(LEGAL_SUFFIX, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null
  let digits = phone.replace(/\D/g, '')
  if (!digits) return null
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1)
  if (digits.length !== 10) return digits
  return digits
}

export function formatPhone(phone: string | null | undefined): string | null {
  const n = normalizePhone(phone)
  if (!n || n.length !== 10) return phone || null
  return `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}`
}

export function normalizeEmail(email: string | null | undefined): string | null {
  if (!email) return null
  const v = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return null
  return v
}

export function normalizeWebsite(url: string | null | undefined): string | null {
  if (!url) return null
  let v = url.trim()
  if (!v) return null
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`
  try {
    const u = new URL(v)
    u.hash = ''
    u.search = ''
    let host = u.hostname.toLowerCase()
    if (host.startsWith('www.')) host = host.slice(4)
    const path = u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '')
    return `https://${host}${path}`
  } catch {
    return null
  }
}

export function normalizeDomain(url: string | null | undefined): string | null {
  const site = normalizeWebsite(url)
  if (!site) return null
  try {
    let host = new URL(site).hostname.toLowerCase()
    if (host.startsWith('www.')) host = host.slice(4)
    return host
  } catch {
    return null
  }
}

export function normalizeState(state: string | null | undefined): string | null {
  if (!state) return null
  const t = state.trim()
  if (t.length === 2) return t.toUpperCase()
  return US_STATES[t.toLowerCase()] || t
}

export function normalizeCountry(country: string | null | undefined): string {
  if (!country) return 'US'
  const c = country.trim().toLowerCase()
  if (c === 'usa' || c === 'united states' || c === 'us' || c === 'u.s.') return 'US'
  return country.trim().toUpperCase().slice(0, 2)
}

export function normalizeCity(city: string | null | undefined): string | null {
  if (!city) return null
  return city
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase())
}

const CATEGORY_MAP: Record<string, string> = {
  weddings: 'Wedding',
  wedding: 'Wedding',
  corporate: 'Corporate',
  social: 'Social',
  gala: 'Gala',
  nonprofit: 'Nonprofit',
  luxury: 'Luxury',
  rooftop: 'Rooftop',
  ballroom: 'Ballroom',
  garden: 'Garden',
  hotel: 'Hotel',
  loft: 'Loft',
  museum: 'Museum',
  restaurant: 'Restaurant',
  destination: 'Destination',
}

export function normalizeCategories(raw: string[] | string | null | undefined): string[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,;/|]/)
      : []
  const out = new Set<string>()
  for (const item of list) {
    const key = item.trim().toLowerCase()
    if (!key) continue
    out.add(CATEGORY_MAP[key] || item.trim().replace(/\s+/g, ' '))
  }
  return [...out]
}

export function dice(a: string, b: string): number {
  if (!a || !b) return 0
  if (a === b) return 1
  const bigrams = (s: string) => {
    const g: string[] = []
    for (let i = 0; i < s.length - 1; i++) g.push(s.slice(i, i + 2))
    return g
  }
  const A = bigrams(a)
  const B = bigrams(b)
  if (!A.length || !B.length) return 0
  const map = new Map<string, number>()
  for (const g of A) map.set(g, (map.get(g) || 0) + 1)
  let inter = 0
  for (const g of B) {
    const n = map.get(g) || 0
    if (n > 0) {
      inter++
      map.set(g, n - 1)
    }
  }
  return (2 * inter) / (A.length + B.length)
}
