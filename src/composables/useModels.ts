import { computed, ref } from 'vue'
import { useStorage } from '@vueuse/core'
import { $fetch } from 'ofetch'
import type { providerConfig } from '../../server/utils/provider'

type Configuration = ReturnType<typeof providerConfig>
const config = ref<Configuration>({ provider: '', model: '', configured: false, github: false, dictation: false, publicAccess: false, models: [] })
const model = useStorage<string>('chat:model', '')

export function useModels() {
  const selected = computed(() => config.value.models.find(item => item.value === model.value))
  async function fetchProvider() {
    config.value = await $fetch<Configuration>('/api/provider')
    if (!selected.value) model.value = config.value.model
  }
  return { config, model, selected, fetchProvider }
}
