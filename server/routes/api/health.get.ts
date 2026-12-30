import { defineHandler } from 'nitro'
import build from '../../vibecode-build.json'

export default defineHandler(() => Response.json({ ok: true, revision: build.revision }, {
  headers: { 'Cache-Control': 'no-store' }
}))
