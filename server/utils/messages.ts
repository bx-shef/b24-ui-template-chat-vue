import { z } from 'zod'

// Users only send text, reasoning and tool parts come from the model
export const userMessageSchema = z.object({
  id: z.string().optional(),
  role: z.literal('user'),
  parts: z.array(z.union([
    z.object({ type: z.literal('text'), text: z.string().max(32000) }),
    z.object({
      type: z.literal('file'), filename: z.string().max(256).optional(), mediaType: z.string().regex(/^(image\/(png|jpeg|webp)|application\/pdf)$/),
      url: z.string().max(6_000_000).regex(/^data:(image\/(png|jpeg|webp)|application\/pdf);base64,[a-zA-Z0-9+/=]+$/)
    })
  ])).min(1).max(8)
})
