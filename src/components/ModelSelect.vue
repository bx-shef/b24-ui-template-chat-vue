<script setup lang="ts">
import { computed, ref } from 'vue'
import { $fetch } from 'ofetch'
import { useUserSession } from '../composables/useUserSession'
import { useModels } from '../composables/useModels'
import { useCsrf } from '../composables/useCsrf'

const { config, model } = useModels()
const { csrf, headerName } = useCsrf()
const { fetchSession } = useUserSession()
const open = ref(false)
const token = ref('')
const message = ref('')
async function authorize() {
  try {
    await $fetch('/api/operator', { method: 'POST', headers: { [headerName]: csrf() }, body: { token: token.value } })
    await fetchSession()
    token.value = ''
    message.value = ''
    open.value = false
  } catch {
    message.value = 'Не удалось подтвердить код доступа.'
  }
}
const modelItems = computed(() => config.value.models.map(item => {
  const prefix = item.value.split('/')[0]
  const icon = prefix === 'anthropic' ? 'i-simple-icons:anthropic'
    : prefix === 'google' ? 'i-bx24-common-service-google'
    : prefix === 'openai' ? 'i-simple-icons:openai' : undefined
  return { ...item, icon }
}))
</script>
<template>
  <B24SelectMenu
    v-model="model"
    :items="modelItems"
    :icon="modelItems.find(item => item.value === model)?.icon"
    :b24ui="{ item: 'rounded-md data-highlighted:bg-elevated', viewport: 'p-1' }"
    value-key="value"
    size="sm"
    :aria-label="[modelItems.find(item => item.value === model)?.label, 'Выбрать модель'].filter(Boolean).join(' — ')"
    color="air-tertiary-no-accent"
  />
  <B24Modal v-model:open="open" :b24ui="{ body: 'pb-6' }" title="Доступ к модели">
    <B24Button icon="i-bx24-outline-key" aria-label="Доступ к модели" color="air-tertiary-no-accent" size="sm" />
    <template #body>
      <p v-if="config.configured && config.publicAccess">Модель подключена на сервере, вводить код не нужно. В демо действуют лимиты: число вопросов в час, длина вопроса и ответа.</p>
      <form v-else-if="config.configured" class="grid gap-3" @submit.prevent="authorize">
        <label for="access-code">Код доступа к модели</label>
        <B24Input id="access-code" v-model="token" type="password" required />
        <p v-if="message" role="alert" class="font-medium text-[#af1931] dark:text-[#ffadb9]">{{ message }}</p>
        <B24Button type="submit" label="Подключиться" color="air-primary" />
      </form>
      <p v-else>Модель подключает администратор в настройках Docker.</p>
    </template>
  </B24Modal>
</template>
