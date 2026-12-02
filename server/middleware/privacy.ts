import { defineHandler } from 'nitro'

export default defineHandler(event => {
  const path = new URL(event.req.url).pathname
  if (!path.startsWith('/chat/') && !path.startsWith('/api/')) return
  event.res.headers.set('Cache-Control', 'private, no-store')
  event.res.headers.set('X-Robots-Tag', 'noindex, nofollow')
  event.res.headers.set('Referrer-Policy', 'no-referrer')
})
