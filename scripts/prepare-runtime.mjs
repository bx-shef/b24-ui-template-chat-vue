import { cpSync } from 'node:fs'

cpSync('server/database/migrations', '.output/migrations', { recursive: true })
