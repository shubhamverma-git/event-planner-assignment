type Level = 'debug' | 'info' | 'warn' | 'error'

function redact(value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/email|phone/i.test(k) && typeof v === 'string') {
        out[k] = `***${v.slice(-4)}`
      } else {
        out[k] = redact(v)
      }
    }
    return out
  }
  return value
}

export function log(level: Level, msg: string, fields: Record<string, unknown> = {}) {
  const line = {
    ts: new Date().toISOString(),
    level,
    msg,
    ...((redact(fields) as object) || {}),
  }
  const serialized = JSON.stringify(line)
  if (level === 'error') console.error(serialized)
  else if (level === 'warn') console.warn(serialized)
  else console.log(serialized)
}
