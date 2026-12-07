import { globSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { icons } from '@bxshefby/icons-json'
import { icons as lucide } from '@iconify-json/lucide'
import { icons as simpleIcons } from '@iconify-json/simple-icons'
import { defineConfig } from 'vite'
import { nitro } from 'nitro/vite'
import vue from '@vitejs/plugin-vue'
import vueRouter from 'vue-router/vite'
import b24ui from '@bxshefby/b24ui-nuxt/vite'

// B24 UI supplies component icons. Bundle the additional icons referenced by this template.
const root = fileURLToPath(new URL('.', import.meta.url))
const collections = [icons, lucide, simpleIcons]
const files = globSync('{src,shared,server}/**/*.{ts,vue}', { cwd: root })
const sources = files.map(file => readFileSync(new URL(file, import.meta.url), 'utf8')).join('\n')
const chatIcons = collections.map(collection => {
  const pattern = new RegExp(`i-${collection.prefix}[:-]([a-z0-9-]+)`, 'g')
  const names = new Set([...sources.matchAll(pattern)].map(match => match[1]!))
  const subset = Object.fromEntries([...names].map(name => {
    const icon = collection.icons[name]
    if (!icon) throw new Error(`В коллекции ${collection.prefix} отсутствует иконка ${name}`)
    return [name, icon]
  }))
  return { prefix: collection.prefix, width: collection.width, height: collection.height, icons: subset }
})

export default defineConfig({
  define: {
    __CHAT_ICONS__: JSON.stringify(chatIcons)
  },
  plugins: [
    vueRouter({ dts: 'src/route-map.d.ts' }),
    vue(),
    b24ui(),
    nitro({ serverDir: './server', preset: 'node-server' })
  ],
  resolve: { dedupe: ['vue', 'vue-router'] }
})
