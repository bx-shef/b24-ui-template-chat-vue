import { globSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { icons } from '@bxshefby/icons-json'
import { defineConfig } from 'vite'
import { nitro } from 'nitro/vite'
import vue from '@vitejs/plugin-vue'
import vueRouter from 'vue-router/vite'
import b24ui from '@bxshefby/b24ui-nuxt/vite'

// B24 UI supplies component icons. Bundle the additional icons referenced by this template.
const root = fileURLToPath(new URL('.', import.meta.url))
const iconNames = new Set<string>()
for (const file of globSync('src/**/*.{ts,vue}', { cwd: root })) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
  for (const match of source.matchAll(/i-bx24-([a-z0-9-]+)/g)) iconNames.add(match[1]!)
}
const chatIcons = Object.fromEntries([...iconNames].map(name => {
  const icon = icons.icons[name]
  if (!icon) throw new Error(`В коллекции bx24 отсутствует иконка ${name}`)
  return [name, icon]
}))

export default defineConfig({
  define: {
    __CHAT_ICONS__: JSON.stringify({ prefix: icons.prefix, width: icons.width, height: icons.height, icons: chatIcons })
  },
  plugins: [
    vueRouter({ dts: 'src/route-map.d.ts' }),
    vue(),
    b24ui(),
    nitro({ serverDir: './server', preset: 'node-server' })
  ],
  resolve: { dedupe: ['vue', 'vue-router'] }
})
