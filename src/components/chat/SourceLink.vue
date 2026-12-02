<script setup lang="ts">
import GoToMIcon from '@bitrix24/b24icons-vue/outline/GoToMIcon'

defineProps<{
  url: string
  favicon: string
  label: string
}>()
</script>

<template>
  <B24Button
    :to="url"
    target="_blank"
    :avatar="{ src: favicon }"
    :label="label"
    :trailing-icon="GoToMIcon"
    size="xs"
    color="air-tertiary-no-accent"
    class="rounded-full align-middle"
  />
</template>
