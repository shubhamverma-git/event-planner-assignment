import { randomBytes, createHash } from 'node:crypto'

export function id(prefix: string) {
  return `${prefix}_${randomBytes(8).toString('hex')}`
}

export function stableId(prefix: string, ...parts: Array<string | null | undefined>) {
  const h = createHash('sha1').update(parts.filter(Boolean).join('|')).digest('hex').slice(0, 16)
  return `${prefix}_${h}`
}

export function nowIso() {
  return new Date().toISOString()
}

export function hashContent(payload: unknown) {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex')
}
