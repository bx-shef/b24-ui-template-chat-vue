import { defineConfig } from 'vite'
import { nitro } from 'nitro/vite'
import vue from '@vitejs/plugin-vue'
import vueRouter from 'vue-router/vite'
import b24ui from '@bxshefby/b24ui-nuxt/vite'

export default defineConfig({
  plugins: [
    vueRouter({ dts: 'src/route-map.d.ts' }),
    vue(),
    b24ui(),
    nitro({ serverDir: './server', preset: 'node-server' })
  ],
  resolve: { dedupe: ['vue', 'vue-router'] }
})
