import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import b24ui from '@bxshefby/b24ui-nuxt/vite'

export default defineConfig({
  plugins: [vue(), b24ui()],
  resolve: { dedupe: ['vue', 'vue-router'] }
})
