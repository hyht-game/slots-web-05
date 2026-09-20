<script setup lang="ts">
const route = useRoute()
const provider = Array.isArray(route.params.provider) ? route.params.provider[0] : route.params.provider

await navigateTo({
  path: '/games',
  query: {
    category: 'ALL',
    ...(provider ? { provider } : {}),
  },
}, { redirectCode: 301, replace: true })
</script>
