import { computed, ref } from 'vue'
import { $fetch } from 'ofetch'

const config = ref({ model: '', configured: false, github: false, webSearch: false })
export function useModels() {
  return {
    config,
    model: computed(() => config.value.model),
    fetchProvider: async () => { config.value = await $fetch('/api/provider') }
  }
}
