import { createConfigForNuxt } from '@nuxt/eslint-config/flat'

export default createConfigForNuxt({ features: { standalone: true } }, {
  ignores: ['.nuxt/**', '.output/**', '.data/**', 'dist/**', 'auto-imports.d.ts', 'components.d.ts']
}, { files: ['src/pages/**/*.vue', 'src/layouts/*.vue', 'src/components/chat/**/*.vue', 'src/components/Navbar.vue'], rules: { 'vue/multi-word-component-names': 'off' } })
