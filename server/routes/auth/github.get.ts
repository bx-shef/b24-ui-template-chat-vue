import { FetchError, $fetch } from 'ofetch'
import { randomBytes } from 'node:crypto'
import type { H3Event } from 'nitro'
import { defineHandler, HTTPError } from 'nitro'
import { getQuery, redirect, getRequestURL, setCookie, deleteCookie, getCookie } from 'nitro/h3'
import { withQuery } from 'ufo'
import { defu } from 'defu'
import type { Endpoints } from '@octokit/types'
import { useDrizzle, tables, eq } from '../../utils/drizzle'
import { useUserSession } from '../../utils/session'

interface RequestAccessTokenResponse {
  access_token?: string
  scope?: string
  token_type?: string
  error?: string
  error_description?: string
  error_uri?: string
}

interface RequestAccessTokenOptions {
  headers?: Record<string, string>
  body?: Record<string, string>
  params?: Record<string, string>
}

export default defineHandler(async (event: H3Event) => {
  const config = {
    clientId: process.env.GITHUB_OAUTH_CLIENT_ID,
    clientSecret: process.env.GITHUB_OAUTH_CLIENT_SECRET,
  }

  const query = getQuery<{ code?: string, error?: string, state?: string }>(event)

  if (query.error) {
    throw new HTTPError({
      statusCode: 401,
      message: `GitHub login failed: ${query.error || 'Unknown error'}`,

    })
  }

  if (!config.clientId || !config.clientSecret) {
    throw new HTTPError({
      statusCode: 500,
      message: 'Missing GitHub client ID or secret',

    })
  }

  const requestURL = getRequestURL(event)
  const redirectURL = process.env.GITHUB_OAUTH_REDIRECT_URI || requestURL.origin + requestURL.pathname

  if (!query.code) {
    const state = randomBytes(24).toString('base64url')
    setCookie(event, 'github-auth-state', state, {
      httpOnly: true, sameSite: 'lax', secure: new URL(redirectURL).protocol === 'https:', path: '/auth/github', maxAge: 600
    })

    return redirect(
      withQuery('https://github.com/login/oauth/authorize' as string, {
        client_id: config.clientId,
        redirect_uri: redirectURL,
        state,
      }),
    )
  }

  const expectedState = getCookie(event, 'github-auth-state')
  deleteCookie(event, 'github-auth-state', { path: '/auth/github' })
  if (!query.state || !expectedState || query.state !== expectedState)
    throw new HTTPError({ statusCode: 400, message: 'Не удалось подтвердить вход через GitHub. Начните вход заново.' })

  const token = await requestAccessToken('https://github.com/login/oauth/access_token' as string, {
    body: {
      grant_type: 'authorization_code',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectURL,
      code: query.code,
    },
  })

  if (token.error || !token.access_token) {
    throw new HTTPError({
      statusCode: 500,
      message: 'Failed to get access token',

    })
  }

  const accessToken = token.access_token

  const user: Endpoints['GET /user']['response']['data'] = await $fetch(`https://api.github.com/user`, {
    headers: {
      'User-Agent': `Github-OAuth-${config.clientId}`,
      'Authorization': `token ${accessToken}`,
    },
  })

  // Success
  const session = await useUserSession(event)

  if (!session.data.user && session.id) {
    await useDrizzle().update(tables.chats).set({ userId: String(user.id) }).where(eq(tables.chats.userId, session.id))
  }
  await session.update(defu({
    user: {
      id: user.id.toString(),
      username: user.login,
      name: user.name || user.login,
      avatar: user.avatar_url,
    },
  }, session.data))

  return redirect('/')
})

async function requestAccessToken(url: string, options: RequestAccessTokenOptions): Promise<RequestAccessTokenResponse> {
  const headers = {
    'Content-Type': 'application/x-www-form-urlencoded',
    ...options.headers,
  }

  // Encode the body as a URLSearchParams if the content type is 'application/x-www-form-urlencoded'.
  const body = headers['Content-Type'] === 'application/x-www-form-urlencoded'
    ? new URLSearchParams(options.body || options.params || {},
      ).toString()
    : options.body

  return $fetch<RequestAccessTokenResponse>(url, {
    method: 'POST',
    headers,
    body,
  }).catch((error) => {
    /**
     * For a better error handling, only unauthorized errors are intercepted, and other errors are re-thrown.
     */
    if (error instanceof FetchError && error.status === 401) {
      return error.data
    }
    throw error
  })
}
