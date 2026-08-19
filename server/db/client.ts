import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '../..')
const dataDir = path.join(root, 'data')
const dbPath = path.join(dataDir, 'meridian.db')

export function openDb() {
  fs.mkdirSync(dataDir, { recursive: true })
  const db = new Database(dbPath)
  db.pragma('foreign_keys = ON')
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
  db.exec(schema)
  return db
}

export type DB = ReturnType<typeof openDb>
