import { gateway } from 'ai'
import { defineHandler, HTTPError } from 'nitro'
import { hasOperatorGrant, useUserSession } from '../../../utils/session'
import { TRANSCRIPTION_MODEL } from '../../../../shared/utils/models'

export default defineHandler(async (event) => {
  const session = await useUserSession(event)
  if (!session.data.user) throw new HTTPError({ statusCode: 401, message: 'Войдите через GitHub для диктовки.' })
  if (!hasOperatorGrant(session)) throw new HTTPError({ statusCode: 403, message: 'Введите код доступа к модели.' })
  if (!process.env.AI_GATEWAY_API_KEY) throw new HTTPError({ statusCode: 503, message: 'Диктовка требует AI Gateway.' })

  // Each token lets the browser stream audio for up to 5 minutes on the project's gateway credit,
  // consider rate limiting this route if your users are not trusted
  return gateway.experimental_transcription.getToken({
    model: TRANSCRIPTION_MODEL,
    expiresAfterSeconds: 300
  })
})
