import { resolve } from 'node:path'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'

export const dataDir = resolve(process.env.CHAT_DATA_DIR || '.data')
mkdirSync(dataDir, { recursive: true })

export function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET
  const path = resolve(dataDir, 'session-secret')
  try {
    writeFileSync(path, randomBytes(48).toString('hex'), { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
  return readFileSync(path, 'utf8').trim()
}
