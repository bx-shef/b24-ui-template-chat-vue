import { defineHandler, HTTPError } from 'nitro'
import { hasOperatorGrant, useUserSession } from '../../../../utils/session'
import { peekQuota, publicAccess } from '../../../../utils/limits'

// Старые клиенты удаляли ответ перед повтором. Не разрешаем потерю истории.
export default defineHandler(async (event) => {
  const session = await useUserSession(event)
  if (publicAccess() && !hasOperatorGrant(session)) peekQuota(event, session.id)
  throw new HTTPError({ statusCode: 409, message: 'Обновите страницу и повторите запрос.' })
})
