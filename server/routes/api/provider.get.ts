import { defineHandler } from 'nitro'
import { providerConfig } from '../../utils/provider'

export default defineHandler(() => providerConfig())
