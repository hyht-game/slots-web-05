<script setup lang="ts">
import { getPromotionBySlug } from '~/mock/promotions'
import { applyBrandToPromotion } from '~/utils/brandPromotion'

definePageMeta({ layout: 'default' })

const route = useRoute()
const brand = useBrand()

const promotion = computed(() => {
  const slug = route.params.slug
  const sourcePromotion = typeof slug === 'string' ? getPromotionBySlug(slug) : undefined
  return sourcePromotion ? applyBrandToPromotion(sourcePromotion, brand) : undefined
})

watchEffect(() => {
  if (!promotion.value) {
    throw createError({ statusCode: 404, statusMessage: 'Promotion not found' })
  }
})
</script>

<template>
  <PromotionDetailPage v-if="promotion" :promo="promotion" />
</template>
