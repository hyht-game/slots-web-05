<script setup lang="ts">
definePageMeta({ layout: 'default' })

const brand = useBrand()
const { refreshPromotionVisibilityState, visiblePromotions } = usePromotionVisibility()
const { authReady, user } = useAuth()

const PROMOTION_COLLECTION_ORDER = [
  'daily-check-in',
  'savings-safari',
  'treasure-vault',
  'bonus-ladder',
  'carnival-of-rewards',
  'new-player-gift',
  'fortune-day-by-day',
] as const

const PROMOTION_COLLECTION_IMAGES: Record<string, string> = {
  'bonus-ladder': '/images/promos/all_promos/bonus_ladder.webp',
  'carnival-of-rewards': '/images/promos/all_promos/carnival_of_rewards.webp',
  'daily-check-in': '/images/promos/all_promos/check_in.webp',
  'fortune-day-by-day': '/images/promos/all_promos/fortune_day_by_day.webp',
  'new-player-gift': '/images/promos/all_promos/new_player_gift.webp',
  'savings-safari': '/images/promos/all_promos/savings_safari.webp',
  'treasure-vault': '/images/promos/all_promos/treasure_vault.webp',
}

const hasMounted = ref(false)
const isLoggedIn = computed(() => hasMounted.value && Boolean(user.value))
const collectionPromotions = computed(() => {
  if (!hasMounted.value) return []

  return [...visiblePromotions.value].sort((left, right) => {
    const leftIndex = PROMOTION_COLLECTION_ORDER.indexOf(left.slug as typeof PROMOTION_COLLECTION_ORDER[number])
    const rightIndex = PROMOTION_COLLECTION_ORDER.indexOf(right.slug as typeof PROMOTION_COLLECTION_ORDER[number])
    return (leftIndex < 0 ? Number.MAX_SAFE_INTEGER : leftIndex)
      - (rightIndex < 0 ? Number.MAX_SAFE_INTEGER : rightIndex)
  })
})

onMounted(() => {
  hasMounted.value = true
  void refreshPromotionVisibilityState()
})

watch(isLoggedIn, loggedIn => {
  if (!authReady.value || !loggedIn) return
  void refreshPromotionVisibilityState()
})

function getPromotionCollectionImage(slug: string, fallback: string) {
  return PROMOTION_COLLECTION_IMAGES[slug] || fallback
}

function getPromoCardEntryStyle(index: number) {
  return {
    '--promo-card-entry-delay': `${Math.min(index, 7) * 55}ms`,
  }
}

useSeoMeta({
  title: brand.copy.promotions.pageTitle,
  description: brand.copy.promotions.pageDescription,
})
</script>

<template>
  <section
    class="promotions-page promo-copy-locked"
    @copy.prevent
    @cut.prevent
    @contextmenu.prevent
    @dragstart.prevent
  >
    <div class="promotions-page__inner app-content-shell">
      <h1 class="sr-only">Promotions</h1>

      <picture class="promotions-head-banner">
        <source
          media="(max-width: 1000px)"
          srcset="/images/promos/all_promos/head-mobile.webp"
          width="407" height="139"
        >
        <img
          src="/images/promos/all_promos/head.webp"
          alt="Promotions"
          width="1585" height="305"
          draggable="false"
        >
      </picture>

      <div class="promotions-grid">
        <NuxtLink
          v-for="(promotion, index) in collectionPromotions"
          :key="promotion.id"
          :to="`/promotions/${promotion.slug}`"
          class="promotion-collection-card"
          :style="getPromoCardEntryStyle(index)"
          :aria-label="promotion.title"
        >
          <picture>
          <source v-if="PROMOTION_COLLECTION_IMAGES[promotion.slug]" media="(max-width: 1000px)" :srcset="PROMOTION_COLLECTION_IMAGES[promotion.slug]!.replace('.webp', '-mobile.webp')" width="407" height="139">
          <img
            :src="getPromotionCollectionImage(promotion.slug, promotion.cardImage)"
            :alt="promotion.title"
            class="promotion-collection-card__art"
            :loading="index < 4 ? 'eager' : 'lazy'"
            decoding="async"
            draggable="false"
            width="527" height="254"
          >
          </picture>
          <h2 class="sr-only">{{ promotion.title }}</h2>
        </NuxtLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.promotions-page { min-height: calc(100dvh - 60px); padding: 16px 20px 64px; }
.promotions-page__inner { width: 100%; }
.promotions-head-banner, .promotions-head-banner img, .promotion-collection-card picture, .promotion-collection-card__art { display: block; width: 100%; height: auto; }
.promotions-head-banner { margin-bottom: 12px; }
.promotions-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 16px; }
.promotion-collection-card { position: relative; display: block; min-width: 0; transition: filter 180ms ease; }
:root[data-brand='phiboss'] .promotions-page .promotion-collection-card { border: 0 !important; background: transparent !important; box-shadow: none !important; }
.promotion-collection-card:focus-visible { outline: 2px solid #c293ef; outline-offset: 2px; border-radius: 12px; }
@media (hover: hover) and (pointer: fine) { .promotion-collection-card:hover { filter: brightness(1.08); } }
@media (max-width: 1000px) {
  .promotions-page { padding: 8px 2px 28px; }
  .promotions-page__inner { max-width: 568px; }
  .promotions-head-banner { margin-bottom: 4px; }
  .promotions-grid { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .promotion-collection-card + .promotion-collection-card { margin-top: -2%; }
}
@media (prefers-reduced-motion: reduce) { .promotion-collection-card { transition: none; } }
</style>
