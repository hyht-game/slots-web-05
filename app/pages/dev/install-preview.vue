<script setup lang="ts">
if (!import.meta.dev) throw createError({ statusCode: 404, statusMessage: 'Not Found' })

const { openDailyPwaPrompt } = useDailyPwaPromptModal()
const { refreshGameConfig } = useGameConfig()

onMounted(async () => {
  await refreshGameConfig().catch(() => undefined)
  openDailyPwaPrompt()
  await navigateTo('/', { replace: true })
})
</script>

<template>
  <p class="sr-only" role="status">Opening install preview...</p>
</template>
