import { createHmac, timingSafeEqual } from 'node:crypto'
import { useSession, type HTTPEvent } from 'nitro/h3'
import { sessionSecret } from './data'

export interface PublicSession {
  operator: boolean
  user?: { id: string, name: string, avatar: string, username: string }
}

interface SessionData {
  operatorGrant?: string
  user?: PublicSession['user']
}

export function useUserSession(event: HTTPEvent) {
  return useSession<SessionData>(event, { password: sessionSecret() })
}

export function operatorGrant(sessionId: string | undefined) {
  const token = process.env.CHAT_OPERATOR_TOKEN
  if (!token || !sessionId) return undefined
  return createHmac('sha256', token).update('chat-operator\0' + sessionId).digest('hex')
}

export function hasOperatorGrant(session: Awaited<ReturnType<typeof useUserSession>>) {
  const expected = operatorGrant(session.id)
  const presented = session.data.operatorGrant
  if (!expected || typeof presented !== 'string' || !/^[0-9a-f]{64}$/.test(presented)) return false
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(presented, 'hex'))
}
