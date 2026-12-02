import { defineHandler } from 'nitro'
import { isMethod } from 'nitro/h3'
import { hasOperatorGrant, useUserSession } from '../../utils/session'

export default defineHandler(async (event) => {
  if (isMethod(event, 'DELETE')) {
    const session = await useUserSession(event)
    await session.clear()
    return { success: true }
  }

  const session = await useUserSession(event)

  return { operator: hasOperatorGrant(session), user: session.data.user }
})
