import type { Promotion, PromotionSidebarLink } from '~/mock/promotions'
import { MOCK_PROMOTIONS, PROMOTION_SIDEBAR_LINKS } from '~/mock/promotions'
import { getPromotionBuyModalBySlug } from '~/mock/promotion-modals'
import { CYCLE_SIGN_IN_ACTIVITY_ID } from '~/composables/usePromotionRuntime'
import { isActivityDisplayConfigInWindow, isBonusLadderActivityOpen, isCarnivalActivityOpen, isChooseOneFromThreeActivityOpen, isCycleSignInActivityOpen, isDailyFortuneActivityOpen, isPiggyActivityOpen, isRechargeRebateActivityOpen } from '~/api/useActivityInfo'
import { applyBrandToPromotion } from '~/utils/brandPromotion'

type PromotionShowcaseLike = {
  action?: string
  slug?: string
}

type PromotionVisibilityClock = Readonly<{ value: number }>

function getSidebarLinkSlug(link: PromotionSidebarLink) {
  if (link.id === 'all-promos') return undefined
  return link.id || link.path.split('/').filter(Boolean).at(-1)
}

export function usePromotionVisibility(clock?: PromotionVisibilityClock) {
  const brand = useBrand()
  const { user } = useAuth()
  const {
    activityDisplayConfig,
    activityInfo,
    refreshActivityDisplayConfig,
    refreshActivityInfo,
  } = useActivityInfo()

  const isLoggedIn = computed(() => Boolean(user.value))
  const fallbackNow = ref(Date.now())
  const visibilityNow = clock ?? fallbackNow
  let visibilityTimer: number | null = null

  onMounted(() => {
    if (clock || visibilityTimer) return
    fallbackNow.value = Date.now()
    visibilityTimer = window.setInterval(() => {
      fallbackNow.value = Date.now()
    }, 1000)
  })

  onBeforeUnmount(() => {
    if (!visibilityTimer) return
    window.clearInterval(visibilityTimer)
    visibilityTimer = null
  })

  function getVisibilityNow() {
    return visibilityNow.value
  }

  function isActivityDisplayEnabled(activityId: number, now = getVisibilityNow()) {
    const activityConfig = activityDisplayConfig.value.find(config => config.id === activityId)
    return isActivityDisplayConfigInWindow(activityConfig, now)
  }

  function isRuntimePromotionVisible(slug?: string, now = getVisibilityNow()) {
    if (!slug) return false

    if (slug === 'daily-check-in') {
      if (!isActivityDisplayEnabled(CYCLE_SIGN_IN_ACTIVITY_ID, now)) return false
      return !isLoggedIn.value
        || isCycleSignInActivityOpen(activityInfo.value, CYCLE_SIGN_IN_ACTIVITY_ID)
    }

    const modal = getPromotionBuyModalBySlug(slug)
    if (!modal?.id) return true
    if (!isActivityDisplayEnabled(modal.id, now)) return false
    if (!isLoggedIn.value) return true

    if (modal.kind === 'new-player-gift') {
      return isChooseOneFromThreeActivityOpen(activityInfo.value, modal.id)
    }

    if (modal.kind === 'savings-safari') {
      return isPiggyActivityOpen(activityInfo.value, modal.id)
    }

    if (modal.kind === 'treasure-vault') {
      return isRechargeRebateActivityOpen(activityInfo.value, modal.id)
    }

    if (modal.kind === 'fortune-day-by-day') {
      return isDailyFortuneActivityOpen(activityInfo.value, modal.id)
    }

    if (modal.kind === 'bonus-ladder') {
      return isBonusLadderActivityOpen(activityInfo.value, modal.id)
    }

    if (modal.kind === 'carnival-of-rewards') {
      return isCarnivalActivityOpen(activityInfo.value, modal.id)
    }

    return true
  }

  function isPromotionVisible(promotion: Promotion) {
    return Boolean(promotion && isRuntimePromotionVisible(promotion.slug, getVisibilityNow()))
  }

  function isPromotionSlugVisible(slug?: string, now = getVisibilityNow()) {
    return isRuntimePromotionVisible(slug, now)
  }

  function isPromotionShowcaseItemVisible(item: PromotionShowcaseLike, now = getVisibilityNow()) {
    if (item.action === 'checkin') return isRuntimePromotionVisible('daily-check-in', now)
    if (item.action === 'promotion') return isPromotionSlugVisible(item.slug, now)
    return true
  }

  const visiblePromotions = computed(() => MOCK_PROMOTIONS
    .filter(isPromotionVisible)
    .map(promotion => applyBrandToPromotion(promotion, brand)))
  const visiblePromotionSidebarLinks = computed(() => PROMOTION_SIDEBAR_LINKS.filter((link) => {
    const slug = getSidebarLinkSlug(link)
    return !slug || isPromotionSlugVisible(slug, getVisibilityNow())
  }))

  async function refreshPromotionVisibilityState() {
    const activityConfigPromise = refreshActivityDisplayConfig().catch(() => ({
      details: {},
      display: activityDisplayConfig.value,
    }))

    if (!isLoggedIn.value) {
      await activityConfigPromise
      return
    }

    await Promise.all([
      activityConfigPromise,
      refreshActivityInfo({ replace: true }).catch(() => activityInfo.value),
    ])
  }

  return {
    isPromotionShowcaseItemVisible,
    isPromotionSlugVisible,
    refreshPromotionVisibilityState,
    visiblePromotions,
    visiblePromotionSidebarLinks,
  }
}
