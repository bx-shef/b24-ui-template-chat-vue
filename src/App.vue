<script setup lang="ts">
import { ru } from '@bxshefby/b24ui-nuxt/locale'
import { applyChatTheme } from './composables/useChatTheme'
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { useColorMode } from '@vueuse/core'

applyChatTheme()
const colorMode = useColorMode()
const themeColor = computed(() => colorMode.value === 'dark' ? '#09090b' : '#fafafa')

useHead({
  meta: [
    { name: 'theme-color', content: themeColor }
  ]
})
</script>

<template>
  <Suspense>
    <B24App :locale="ru" :toaster="{ position: 'top-right' }">
      <RouterView />
    </B24App>
  </Suspense>
</template>
