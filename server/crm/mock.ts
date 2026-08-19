export type CRMOrg = {
  localId: string
  name: string
  type: string
  website?: string | null
  email?: string | null
  phone?: string | null
  city?: string | null
}

export interface CRMAdapter {
  findOrganization(localId: string): Promise<{ crmId: string } | null>
  createOrganization(org: CRMOrg): Promise<{ crmId: string }>
  updateOrganization(crmId: string, org: CRMOrg): Promise<void>
  syncOrganization(org: CRMOrg): Promise<{ crmId: string; status: 'created' | 'updated' }>
  syncBatch(orgs: CRMOrg[]): Promise<{ ok: number; errors: number }>
}

export class MockCRMAdapter implements CRMAdapter {
  private byLocal = new Map<string, string>()
  private store = new Map<string, CRMOrg>()

  async findOrganization(localId: string) {
    const crmId = this.byLocal.get(localId)
    return crmId ? { crmId } : null
  }

  async createOrganization(org: CRMOrg) {
    const crmId = `crm_${org.localId.slice(-10)}`
    this.byLocal.set(org.localId, crmId)
    this.store.set(crmId, org)
    return { crmId }
  }

  async updateOrganization(crmId: string, org: CRMOrg) {
    this.store.set(crmId, org)
  }

  async syncOrganization(org: CRMOrg) {
    const existing = await this.findOrganization(org.localId)
    if (existing) {
      await this.updateOrganization(existing.crmId, org)
      return { crmId: existing.crmId, status: 'updated' as const }
    }
    const created = await this.createOrganization(org)
    return { crmId: created.crmId, status: 'created' as const }
  }

  async syncBatch(orgs: CRMOrg[]) {
    let ok = 0
    let errors = 0
    for (const o of orgs) {
      try {
        await this.syncOrganization(o)
        ok++
      } catch {
        errors++
      }
    }
    return { ok, errors }
  }

  snapshot() {
    return [...this.store.entries()].map(([crmId, org]) => ({ crmId, ...org }))
  }
}

export const mockCrm = new MockCRMAdapter()
