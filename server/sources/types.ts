export type OrgType = 'EVENT_PLANNER' | 'VENUE' | 'OTHER'

export type RawRecord = {
  externalId: string
  businessName: string
  contactName?: string | null
  website?: string | null
  phone?: string | null
  email?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
  address?: string | null
  typeHint?: OrgType | null
  venueType?: string | null
  capacity?: number | null
  services?: string[]
  description?: string | null
  sourceUrl?: string | null
}

export type SourceAdapter = {
  id: string
  name: string
  kind: 'mock' | 'authorized_api' | 'csv' | 'future'
  compliance: { authorized: boolean; basis: string }
  discover(): Promise<string[]>
  fetch(ids?: string[]): Promise<unknown[]>
  parse(raw: unknown[]): RawRecord[]
  normalize(records: RawRecord[]): RawRecord[]
}
