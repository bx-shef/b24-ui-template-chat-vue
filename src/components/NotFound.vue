<script setup lang="ts">
import { useHead } from '@unhead/vue'

useHead({ title: 'Страница не найдена · Bitrix24 UI' })
</script>

<template>
  <B24Error
    :error="{ statusCode: 404, statusMessage: 'Страница не найдена', message: 'Проверьте адрес или вернитесь на главную.' }"
    :as="{ root: 'main' }"
    :clear="{ label: 'На главную', to: '/' }"
  />
</template>
