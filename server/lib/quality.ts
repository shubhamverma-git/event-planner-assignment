import { normalizeEmail, normalizePhone, normalizeWebsite } from './normalize.ts'

export type QualityInput = {
  business_name?: string | null
  website?: string | null
  phone?: string | null
  email?: string | null
  city?: string | null
  type?: string | null
}

export type QualityBreakdown = {
  business: boolean
  website: boolean
  phone: boolean
  email: boolean
  location: boolean
  type: boolean
  score: number
}

export function qualityOf(row: QualityInput): QualityBreakdown {
  const business = Boolean(row.business_name && row.business_name.trim().length >= 2)
  const website = Boolean(normalizeWebsite(row.website))
  const phone = Boolean(normalizePhone(row.phone))
  const email = Boolean(normalizeEmail(row.email))
  const location = Boolean(row.city && row.city.trim())
  const type = row.type === 'EVENT_PLANNER' || row.type === 'VENUE'
  const flags = [business, website, phone, email, location, type]
  const score = Math.round((flags.filter(Boolean).length / flags.length) * 100)
  return { business, website, phone, email, location, type, score }
}
