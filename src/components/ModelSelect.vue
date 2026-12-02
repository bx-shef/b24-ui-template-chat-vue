<script setup lang="ts">
import { ref } from 'vue'
import { $fetch } from 'ofetch'
import { useModels } from '../composables/useModels'
import { useCsrf } from '../composables/useCsrf'

const { config } = useModels()
const { csrf, headerName } = useCsrf()
const open = ref(false)
const token = ref('')
const message = ref('')
async function authorize() {
  try {
    await $fetch('/api/operator', { method: 'POST', headers: { [headerName]: csrf() }, body: { token: token.value } })
    token.value = ''
    message.value = ''
    open.value = false
  } catch {
    message.value = 'Не удалось подтвердить код доступа.'
  }
}
</script>
<template>
  <B24Modal v-model:open="open" title="Серверная модель">
    <B24Button :label="config.model || 'Модель'" color="air-tertiary-no-accent" size="sm" use-dropdown />
    <template #body>
      <form v-if="config.configured" class="grid gap-3" @submit.prevent="authorize">
        <label for="access-code">Код доступа к модели</label>
        <B24Input id="access-code" v-model="token" type="password" required />
        <p v-if="message" role="alert">{{ message }}</p>
        <B24Button type="submit" label="Подключиться" color="air-primary" />
      </form>
      <p v-else>Модель подключает администратор в настройках Docker.</p>
    </template>
  </B24Modal>
</template>
