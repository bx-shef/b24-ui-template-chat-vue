import { defineMiddleware, HTTPResponse } from 'nitro'

export default defineMiddleware(async (event, next) => {
  const { pathname } = new URL(event.req.url)
  if (pathname === '/' || /^\/chat\/[^/]+\/?$/i.test(pathname)) return next()

  const response = await next()
  if (response instanceof HTTPResponse
    && (response.status ?? 200) === 200
    && response.headers.get('content-type')?.startsWith('text/html')) {
    return new HTTPResponse(response.body ?? null, { status: 404, headers: response.headers })
  }
  return response
})
