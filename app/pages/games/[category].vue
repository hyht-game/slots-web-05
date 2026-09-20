<script setup lang="ts">
const route = useRoute()

function getRouteValue(value: unknown) {
  if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : ''
  return typeof value === 'string' ? value : ''
}

const category = getRouteValue(route.params.category)

await navigateTo({
  path: '/games',
  query: {
    ...route.query,
    ...(category ? { category } : {}),
  },
}, { replace: true, redirectCode: 301 })
</script>

<template>
  <div />
</template>
