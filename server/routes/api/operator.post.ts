import { defineHandler, HTTPError } from 'nitro'
import { readValidatedBody } from 'nitro/h3'
import { z } from 'zod'
import { verifyOperatorToken } from '../../utils/provider'
import { useUserSession } from '../../utils/session'

export default defineHandler(async event => {
  const { token } = await readValidatedBody(event, z.object({ token: z.string().max(2048) }).parse)
  if (!verifyOperatorToken(token)) throw new HTTPError({ statusCode: 403, message: 'Неверный код доступа.' })
  const session = await useUserSession(event)
  await session.update({ operator: true })
  return { ok: true }
})
