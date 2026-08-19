import type { RawRecord, SourceAdapter } from './types.ts'
import { MOCK_PARTYSLATE_RECORDS } from '../db/mock-catalog.ts'
import {
  normalizeBusinessName,
  normalizeCategories,
  normalizeCity,
  normalizeCountry,
  normalizeEmail,
  normalizePhone,
  normalizeState,
  normalizeWebsite,
} from '../lib/normalize.ts'

export class MockPartySlateAdapter implements SourceAdapter {
  id = 'mock_partyslate'
  name = 'Mock PartySlate (synthetic)'
  kind = 'mock' as const
  compliance = {
    authorized: true,
    basis:
      'Synthetic fixture. Production PartySlate ingestion requires authorized API/data access or explicit permission.',
  }

  async discover(): Promise<string[]> {
    return MOCK_PARTYSLATE_RECORDS.map((r) => r.externalId)
  }

  async fetch(ids?: string[]): Promise<unknown[]> {
    const set = ids ? new Set(ids) : null
    return MOCK_PARTYSLATE_RECORDS.filter((r) => !set || set.has(r.externalId))
  }

  parse(raw: unknown[]): RawRecord[] {
    return raw as RawRecord[]
  }

  normalize(records: RawRecord[]): RawRecord[] {
    return records.map((r) => ({
      ...r,
      businessName: r.businessName.trim(),
      website: normalizeWebsite(r.website),
      phone: normalizePhone(r.phone),
      email: normalizeEmail(r.email),
      city: normalizeCity(r.city),
      state: normalizeState(r.state),
      country: normalizeCountry(r.country),
      services: normalizeCategories(r.services),
      typeHint: r.typeHint || classifyHeuristic(r),
    }))
  }
}

export function classifyHeuristic(r: RawRecord) {
  const blob = `${r.businessName} ${r.venueType || ''} ${r.description || ''} ${(r.services || []).join(' ')}`.toLowerCase()
  const venueHits = /(venue|hall|loft|ballroom|estate|hotel|warehouse|courtyard|rooftop|conservatory|club|atrium|foundry)/.test(
    blob,
  )
  const plannerHits = /(planner|planning|events llc|occasions|protocol|studio)/.test(blob)
  if (r.capacity && r.venueType) return 'VENUE' as const
  if (venueHits && !plannerHits) return 'VENUE' as const
  if (plannerHits && !venueHits) return 'EVENT_PLANNER' as const
  if (r.typeHint) return r.typeHint
  return 'OTHER' as const
}

export class PartySlateAuthorizedAdapter implements SourceAdapter {
  id = 'partyslate_authorized'
  name = 'PartySlate (authorized API)'
  kind = 'authorized_api' as const
  compliance = {
    authorized: false,
    basis: 'Requires contract and PARTYSLATE_API_KEY. Not enabled.',
  }

  async discover(): Promise<string[]> {
    throw new Error(
      'Production PartySlate ingestion requires authorized API/data access or explicit permission.',
    )
  }
  async fetch(): Promise<unknown[]> {
    return this.discover()
  }
  parse(): RawRecord[] {
    return []
  }
  normalize(records: RawRecord[]): RawRecord[] {
    return records
  }
}

export class CSVAdapter implements SourceAdapter {
  id = 'csv'
  name = 'Operator CSV'
  kind = 'csv' as const
  compliance = { authorized: true, basis: 'Operator-owned file upload' }
  private rows: RawRecord[] = []

  load(rows: RawRecord[]) {
    this.rows = rows
  }

  async discover() {
    return this.rows.map((r) => r.externalId)
  }
  async fetch() {
    return this.rows
  }
  parse(raw: unknown[]) {
    return raw as RawRecord[]
  }
  normalize(records: RawRecord[]) {
    return new MockPartySlateAdapter().normalize(records)
  }
}

export class FutureSourceAdapter implements SourceAdapter {
  id = 'future'
  name = 'Future licensed feed'
  kind = 'future' as const
  compliance = { authorized: false, basis: 'Placeholder' }
  async discover() {
    return []
  }
  async fetch() {
    return []
  }
  parse() {
    return []
  }
  normalize(r: RawRecord[]) {
    return r
  }
}
