import { defineHandler, HTTPError } from 'nitro'
import { assertBodySize, readValidatedBody } from 'nitro/h3'
import { z } from 'zod'
import { verifyOperatorToken } from '../../utils/provider'
import { operatorGrant, useUserSession } from '../../utils/session'

export default defineHandler(async event => {
  assertBodySize(event, 16_384)
  const { token } = await readValidatedBody(event, z.object({ token: z.string().max(2048) }).parse)
  if (!verifyOperatorToken(token)) throw new HTTPError({ statusCode: 403, message: 'Неверный код доступа.' })
  const session = await useUserSession(event)
  await session.update({ operatorGrant: operatorGrant(session.id) })
  return { ok: true }
})
