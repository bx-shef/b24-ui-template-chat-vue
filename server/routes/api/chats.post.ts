import { defineHandler, HTTPError } from 'nitro'
import { assertBodySize, readValidatedBody } from 'nitro/h3'
import { z } from 'zod'
import { useUserSession } from '../../utils/session'
import { useDrizzle, tables } from '../../utils/drizzle'
import { assertPromptFits, consumeChatCreationQuota, publicAccess } from '../../utils/limits'

export default defineHandler(async (event) => {
  const session = await useUserSession(event)

  assertBodySize(event, 256_000)
  const { input } = await readValidatedBody(event, z.object({
    input: z.string().trim().min(1).max(32000)
  }).parse)
  if (publicAccess()) {
    assertPromptFits(input)
    consumeChatCreationQuota(event, session.id)
  }
  const db = useDrizzle()

  const [chat] = await db.insert(tables.chats).values({
    title: '',
    userId: session.data.user?.id || session.id!
  }).returning()
  if (!chat) {
    throw new HTTPError({ statusCode: 500, statusMessage: 'Failed to create chat' })
  }

  await db.insert(tables.messages).values({
    chatId: chat.id,
    role: 'user',
    parts: [{ type: 'text', text: input }]
  })

  return chat
})
