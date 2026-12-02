import { z } from 'zod'

// Users only send text, reasoning and tool parts come from the model
export const userMessageSchema = z.object({
  id: z.string().min(1).max(128),
  role: z.literal('user'),
  parts: z.array(z.union([
    z.object({ type: z.literal('text'), text: z.string().max(32000) }),
    z.object({
      type: z.literal('file'), filename: z.string().max(256).optional(), mediaType: z.string().regex(/^(image\/[a-zA-Z0-9.+-]+|application\/pdf)$/),
      url: z.string().max(6_000_000).regex(/^data:(image\/[a-zA-Z0-9.+-]+|application\/pdf);base64,[a-zA-Z0-9+/=]+$/)
    }).refine(file => file.url.startsWith('data:' + file.mediaType + ';base64,'))
  ])).min(1).max(8)
})
