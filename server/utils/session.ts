import { sessionSecret } from './data'
import { useSession, type HTTPEvent, type Session } from 'nitro/h3'

export interface UserSession extends Session {
  operator?: boolean
  user?: {
    id: string
    name: string
    avatar: string
    username: string
  }
}

export function useUserSession (event: HTTPEvent) {
  return useSession<UserSession>(event, {
    password: sessionSecret()
  })
}
