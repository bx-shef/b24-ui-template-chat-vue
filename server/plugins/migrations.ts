import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { definePlugin } from 'nitro'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { useDrizzle } from '../utils/drizzle'

export default definePlugin(async () => {
  const folder = ['migrations', '.output/migrations', 'server/database/migrations'].find(path => existsSync(resolve(path, 'meta/_journal.json')))
  if (!folder) throw new Error('Отсутствуют миграции базы чата')
  await migrate(useDrizzle(), { migrationsFolder: resolve(folder) })
})
