<script setup lang="ts">
import { NOTIFICATION_PROMPT_ENABLED } from '~/constants/notifications'
import { useElementSize, useElementVisibility, useVirtualList, useWindowSize } from '@vueuse/core'
import type { Game } from '~/mock/games'
import type { GameProviderItem } from '~/api/useGameConfig'
import { PROMOTION_HOME_POPUP_CONFIG, getPromotionBuyModalByActivityId, getPromotionBuyModalBySlug } from '~/mock/promotion-modals'
import type { PromotionBuyModal } from '~/mock/promotion-modals'
import DailyCheckin from '~/components/daily/DailyCheckin.vue'
import PaymentMethodModal from '~/components/payment/PaymentMethodModal.vue'
import PaymentRedirectLock from '~/components/payment/PaymentRedirectLock.vue'
import type { PaymentMethodItem } from '~/api/usePaymentMethods'
import { useDailyCheckin } from '~/composables/useDailyCheckin'
import { CYCLE_SIGN_IN_ACTIVITY_ID } from '~/composables/usePromotionRuntime'
import type { ActivityDetailConfigMap, ActivityDisplayConfigItem, ActivityInfo } from '~/api/useActivityInfo'
import { getActivityDisplayTimeMs, getActivityOrderedBonusLadder, getActivityOrderedCarnival, getActivityOrderedChooseOneFromThree, getActivityOrderedCycleSignIn, getActivityOrderedDailyFortune, getActivityOrderedRechargeRebate, isActivityDisplayConfigInWindow } from '~/api/useActivityInfo'
import { REWARD_TYPE } from '~/constants/reward-types'
import { getProviderImageSrc } from '~/lib/provider-images'
import { isMobileLikeBrowser, openPendingExternalTab, redirectPendingExternalTab } from '~/lib/utils'
import { PAYMENT_RETURN_PLAYER_DATA_REFRESH_EVENT } from '~/utils/paymentReturnEvents'
import type { PaymentReturnPlayerDataRefreshDetail } from '~/utils/paymentReturnEvents'
import { onSharedViewportChange, preloadDailyCheckinSpineForOpen, preloadPromotionModalSpineForOpen, waitForSpineTeardownToSettle } from '~/utils/spineWebcomponents'

definePageMeta({ layout: 'default' })

const route = useRoute()
const brand = useBrand()
const isPageVisible = ref(true)
const hasMounted = ref(false)
const { authReady, authUserKey, user } = useAuth()
const { isAuthModalOpen, openAuthModal } = useAuthModal()
const { openGameSearchModal } = useGameSearchModal()
const { toast } = useToast()
const isNotificationPermissionOpen = useState('notification-permission-modal-open', () => false)
const { enterHall, hasClaimedInstallReward } = usePlayerHall()
const { activityDetailConfig, activityDisplayConfig, activityInfo, activityInfoPending, claimCycleSignIn, refreshActivityDisplayConfig, refreshActivityInfo } = useActivityInfo()
const activityCountdownNow = ref(Date.now())
const { buildPromotionBuyModal, getConfiguredCycleSignIn, isCycleSignInRuntimeOpen, isPromotionRuntimeOpen, mergeCycleSignInWithDetailConfig, syncDailyCheckinSnapshot } = usePromotionRuntime()
const { isPromotionShowcaseItemVisible, isPromotionSlugVisible, refreshPromotionVisibilityState } = usePromotionVisibility(activityCountdownNow)
const { claimRewardBox } = useRewardBox()
const { captureDailyCheckinRewardFlightOrigins, playDailyCheckinRewardFlights } = useDailyCheckinRewardFlights()
const { refreshShopInfo, shopInfo } = useShopInfo()
const { createPaymentOrder, isCreatingPaymentOrder } = usePaymentOrders()
const { paymentMethods, paymentMethodsError, paymentMethodsPending, refreshPaymentMethods } = usePaymentMethods()
const { consumePlayerDataRefresh, shouldRefreshPlayerData } = usePlayerDataRefreshGate()
const { installApp } = useInstallAppAction()
const { isLeaving: isInstallGuideLeaving, isOpen: isInstallGuideOpen } = useInstallGuide()
const {
  isGatePending: isDailyPwaPromptGatePending,
  isOpen: isDailyPwaPromptOpen,
} = useDailyPwaPromptModal()
const { isInstalled: isPwaInstalled } = usePwaInstall()
const {
  isOnboardingActive: isNewUserOnboardingActive,
} = useNewUserReward()
const { width: viewportWidth } = useWindowSize()

const bannerFrameRef = ref<HTMLElement | null>(null)
const { height: bannerFrameHeight } = useElementSize(bannerFrameRef)
const mobileMainBannerRef = ref<HTMLElement | null>(null)
const isDesktopMainBannerVisible = useElementVisibility(bannerFrameRef)
const isMobileMainBannerVisible = useElementVisibility(mobileMainBannerRef)

type GameCarouselExpose = { canScrollNext: boolean; canScrollPrev: boolean; scrollPrev: () => void; scrollNext: () => void }
type DailyCheckinExpose = InstanceType<typeof DailyCheckin>
const DESKTOP_GAME_PAGE_SIZE = 8
const MOBILE_GAME_PAGE_COLUMN_COUNT = 4
const MOBILE_GAME_PAGE_ROW_COUNT = 3
const MOBILE_GAME_PAGE_SIZE = MOBILE_GAME_PAGE_COLUMN_COUNT * MOBILE_GAME_PAGE_ROW_COUNT
const MOBILE_GAME_VISIBLE_COLUMN_COUNT = 3.5
const DESKTOP_INITIAL_CONTENT_COUNT = 1
const MOBILE_INITIAL_CONTENT_COUNT = 2

// 移动端/桌面端两套首页都会参与 SSR，由 CSS 断点决定显示哪一套，
// 这样首帧就有真实内容（不再先渲染一个空占位块再整页重排）。
// 挂载完成后只保留当前断点的那一套，避免两端 DOM 同时存在。
const shouldRenderMobileHome = computed(() => !hasMounted.value || viewportWidth.value < 1001)
const shouldRenderDesktopHome = computed(() => !hasMounted.value || viewportWidth.value >= 1001)
const HOME_PINCH_ZOOM_SCALE_THRESHOLD = 1.02
const QUICK_BUY_SCROLL_EDGE_THRESHOLD = 12
const PWA_COLD_START_DEFER_MS = 1200
const MAX_HOME_AUTO_POPUPS_PER_SEQUENCE = 3
const ENABLE_TOP_GAMES_RENDERING = true
// Keep the existing key so previously recorded daily popup state remains valid.
const HOME_POPUP_SEEN_STORAGE_KEY = 'spinbison:home-claimable-popup-seen'

// 每个标签区域都有独立轮播实例，父层按钮按 tag id 找到对应列表控制滚动。
const carouselRefs = ref<Record<string, GameCarouselExpose | null>>({})
const dailyCheckinRef = ref<DailyCheckinExpose | null>(null)
const providersCarouselRef = ref<GameCarouselExpose | null>(null)
const activityInfoSyncedAt = ref(Date.now())
const checkinCountdownTargetAt = ref(0)
const newPlayerGiftCountdownTargetAt = ref(0)
const fortuneCountdownTargetAt = ref(0)
const desktopGameSectionRefs = ref<Record<string, HTMLElement | null>>({})
const mobileGameSectionRefs = ref<Record<string, HTMLElement | null>>({})
const visibleDesktopContentIds = ref<Record<string, boolean>>({})
const visibleMobileContentIds = ref<Record<string, boolean>>({})
const visibleMobileDeferredSectionIds = ref<Record<string, boolean>>({})
const mobileTabButtonRefs = ref<Record<string, HTMLElement | null>>({})
const desktopGameSectionPages = ref<Record<string, number>>({})
const pendingDesktopGameSectionLoads = new Set<string>()
const mobileTabsScrollerRef = ref<HTMLElement | null>(null)
const desktopTabsScrollerRef = ref<HTMLElement | null>(null)
const canMobileTabsScrollNext = ref(false)
const showMobileTabsHint = ref(false)
const hasPlayedMobileTabsHint = ref(false)
const quickBuyTrackRef = ref<HTMLElement | null>(null)
const mobilePromoTrackRef = ref<HTMLElement | null>(null)
const isMobilePromoVisible = useElementVisibility(mobilePromoTrackRef)
const dealsScrollRef = ref<HTMLElement | null>(null)
const hasQuickBuyOverflow = ref(false)
const canQuickBuyScrollPrev = ref(false)
const canQuickBuyScrollNext = ref(false)
const canDealTicketsScrollNext = ref(false)
const canMobileGameGridScrollPrev = ref(false)
const canMobileGameGridScrollNext = ref(false)
const isHomePinchZooming = ref(false)
const hasLoadedHomePlayerData = ref(false)
const lastHomeSyncUserKey = ref('')
let mobileTabsHintTimer: ReturnType<typeof setTimeout> | null = null
let dragClickSuppressTimer: number | null = null
let quickBuyResizeObserver: ResizeObserver | null = null
let quickBuyScrollStateFrame: number | null = null
let dealTicketsScrollStateFrame: number | null = null
let homePinchZoomFrame: number | null = null
let stopHomeViewportTracking: (() => void) | null = null
let paymentReturnHomePopupTimers: number[] = []
let homeActivityCountdownRefreshPending = false
let homeActivityCountdownRefreshRetryAt = 0
const refreshedHomeActivityCountdownKeys = new Set<string>()
let desktopDeferredObserver: IntersectionObserver | null = null
const desktopDeferredTargets = new Map<string, HTMLElement>()
let mobileDeferredObserver: IntersectionObserver | null = null
const mobileDeferredTargets = new Map<string, HTMLElement>()

function isStandalonePwaLaunch() {
  if (!import.meta.client) return false
  return window.matchMedia('(display-mode: standalone)').matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true
}

function runAfterPwaColdStart(callback: () => void, delay = PWA_COLD_START_DEFER_MS) {
  if (!import.meta.client || !isStandalonePwaLaunch()) {
    callback()
    return
  }

  window.setTimeout(callback, delay)
}

function getHomeViewportScale() {
  if (!import.meta.client) return 1

  const visualViewport = window.visualViewport
  const viewportScale = visualViewport?.scale
  const normalizedViewportScale = typeof viewportScale === 'number'
    && Number.isFinite(viewportScale)
    && viewportScale > 0
    ? viewportScale
    : 1
  const widthRatio = visualViewport?.width && window.innerWidth
    ? window.innerWidth / visualViewport.width
    : 1

  return Math.max(
    normalizedViewportScale,
    Number.isFinite(widthRatio) && widthRatio > 0 ? widthRatio : 1,
  )
}

function syncHomePinchZoomState() {
  homePinchZoomFrame = null
  if (!import.meta.client) return

  const nextPinchZooming = getHomeViewportScale() > HOME_PINCH_ZOOM_SCALE_THRESHOLD
  document.documentElement.classList.toggle('is-home-pinch-zoomed', nextPinchZooming)

  if (isHomePinchZooming.value === nextPinchZooming) return
  isHomePinchZooming.value = nextPinchZooming

  if (nextPinchZooming) {
    stopMainAutoplay()
    stopMobilePromoAutoplay()
    stopActivityCountdownTimer()
    return
  }

  syncTopAutoplay()
  syncMobilePromoAutoplay()
  startActivityCountdownTimer()
}

function scheduleHomePinchZoomStateSync() {
  if (!import.meta.client || homePinchZoomFrame !== null) return
  homePinchZoomFrame = window.requestAnimationFrame(syncHomePinchZoomState)
}

function startHomePinchZoomTracking() {
  if (!import.meta.client) return

  stopHomeViewportTracking?.()
  syncHomePinchZoomState()
  stopHomeViewportTracking = onSharedViewportChange(scheduleHomePinchZoomStateSync)
}

function stopHomePinchZoomTracking() {
  if (!import.meta.client) return

  if (homePinchZoomFrame !== null) {
    window.cancelAnimationFrame(homePinchZoomFrame)
    homePinchZoomFrame = null
  }
  stopHomeViewportTracking?.()
  stopHomeViewportTracking = null
  document.documentElement.classList.remove('is-home-pinch-zoomed')
  isHomePinchZooming.value = false
}

const dragScrollState = {
  axis: 'x' as 'x' | 'y',
  bounceOffset: 0,
  bounceFrame: null as number | null,
  element: null as HTMLElement | null,
  hasDragged: false,
  lastTime: 0,
  lastX: 0,
  lastY: 0,
  startLeft: 0,
  startTop: 0,
  startX: 0,
  startY: 0,
  moveFrame: null as number | null,
  pointerId: null as number | null,
  pendingX: 0,
  pendingY: 0,
  suppressNextClick: false,
}
const dealTicketDragState = {
  element: null as HTMLElement | null,
  hasDragged: false,
  pointerId: null as number | null,
  startScrollTop: 0,
  startX: 0,
  startY: 0,
  suppressClick: false,
}

function getDragScrollMax(element: HTMLElement) {
  return dragScrollState.axis === 'y'
    ? Math.max(0, element.scrollHeight - element.clientHeight)
    : Math.max(0, element.scrollWidth - element.clientWidth)
}

function getDragScrollPosition(element: HTMLElement) {
  return dragScrollState.axis === 'y' ? element.scrollTop : element.scrollLeft
}

function setDragScrollPosition(element: HTMLElement, value: number) {
  if (dragScrollState.axis === 'y') {
    element.scrollTop = value
  } else {
    element.scrollLeft = value
  }
}

function setDragScrollBounce(element: HTMLElement, offset: number) {
  dragScrollState.bounceOffset = offset
  element.style.transform = dragScrollState.axis === 'y'
    ? `translate3d(0, ${offset}px, 0)`
    : `translate3d(${offset}px, 0, 0)`
}

function stopDesktopDragBounce() {
  if (dragScrollState.bounceFrame !== null) {
    cancelAnimationFrame(dragScrollState.bounceFrame)
    dragScrollState.bounceFrame = null
  }
}

function stopDesktopDragMoveFrame() {
  if (dragScrollState.moveFrame !== null) {
    cancelAnimationFrame(dragScrollState.moveFrame)
    dragScrollState.moveFrame = null
  }
}

function resetDesktopDragBounce(element: HTMLElement) {
  stopDesktopDragBounce()

  const startOffset = dragScrollState.bounceOffset
  if (Math.abs(startOffset) < 0.5) {
    dragScrollState.bounceOffset = 0
    element.style.transform = ''
    return
  }

  const startTime = performance.now()
  const duration = 360

  const tick = (now: number) => {
    if (dragScrollState.element && dragScrollState.element !== element) return

    const progress = Math.min(1, (now - startTime) / duration)
    const eased = 1 - Math.pow(1 - progress, 3)
    setDragScrollBounce(element, startOffset * (1 - eased))

    if (progress < 1) {
      dragScrollState.bounceFrame = requestAnimationFrame(tick)
      return
    }

    dragScrollState.bounceFrame = null
    dragScrollState.bounceOffset = 0
    element.style.transform = ''
  }

  dragScrollState.bounceFrame = requestAnimationFrame(tick)
}

function getCarouselRef(tagId: string) {
  return (el: any) => { carouselRefs.value[tagId] = el }
}

function getMobileGameSectionRef(tagId: string) {
  return (el: any) => { mobileGameSectionRefs.value[tagId] = el as HTMLElement | null }
}

function revealDesktopContent(contentId: string) {
  if (visibleDesktopContentIds.value[contentId]) return
  visibleDesktopContentIds.value = {
    ...visibleDesktopContentIds.value,
    [contentId]: true,
  }
  unobserveDesktopDeferredTarget(contentId)
}

function getDesktopDeferredObserver() {
  if (!import.meta.client || !('IntersectionObserver' in window)) return null

  desktopDeferredObserver ||= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      const contentId = (entry.target as HTMLElement).dataset.desktopDeferredId
      if (contentId) revealDesktopContent(contentId)
    }
  }, {
    rootMargin: '160px 0px 240px 0px',
    threshold: 0.01,
  })

  return desktopDeferredObserver
}

function unobserveDesktopDeferredTarget(contentId: string) {
  const element = desktopDeferredTargets.get(contentId)
  if (!element) return

  desktopDeferredObserver?.unobserve(element)
  desktopDeferredTargets.delete(contentId)
  delete element.dataset.desktopDeferredId
}

function shouldRenderDesktopContent(content: HomeContentSection, index: number) {
  // SSR / hydration 阶段统一不渲染具体 rail，保证服务端与客户端首帧一致；
  // 挂载后由 seedInitialDesktopContentVisibility 与 IntersectionObserver 逐段补齐。
  if (!hasMounted.value) return false
  return Boolean(visibleDesktopContentIds.value[content.id])
}

function setDesktopDeferredTarget(content: HomeContentSection, index: number, element: HTMLElement | null) {
  if (!import.meta.client) return

  const previousElement = desktopDeferredTargets.get(content.id)
  if (previousElement && previousElement !== element) {
    desktopDeferredObserver?.unobserve(previousElement)
    desktopDeferredTargets.delete(content.id)
    delete previousElement.dataset.desktopDeferredId
  }

  if (!element) {
    unobserveDesktopDeferredTarget(content.id)
    return
  }

  element.dataset.desktopDeferredId = content.id
  desktopDeferredTargets.set(content.id, element)

  if (shouldRenderDesktopContent(content, index) || viewportWidth.value < 1001) {
    desktopDeferredObserver?.unobserve(element)
    return
  }

  const observer = getDesktopDeferredObserver()
  if (!observer) {
    revealDesktopContent(content.id)
    return
  }

  observer.observe(element)
}

function getDesktopContentSectionRef(content: HomeContentSection, index: number) {
  return (el: any) => {
    const element = el as HTMLElement | null
    if (content.kind === 'game') {
      desktopGameSectionRefs.value[content.section.id] = element
    }
    setDesktopDeferredTarget(content, index, element)
  }
}

function seedInitialDesktopContentVisibility() {
  const nextVisibleContentIds = { ...visibleDesktopContentIds.value }

  homeContentSections.value.forEach((content, index) => {
    if (index < DESKTOP_INITIAL_CONTENT_COUNT) nextVisibleContentIds[content.id] = true
  })

  visibleDesktopContentIds.value = nextVisibleContentIds
}

function resetDesktopDeferredVisibility() {
  visibleDesktopContentIds.value = {}
  seedInitialDesktopContentVisibility()
}

function revealDesktopGameSection(tagId: string) {
  const targetContent = homeContentSections.value.find(content => content.kind === 'game' && content.section.id === tagId)
  if (targetContent) revealDesktopContent(targetContent.id)
}

function getDesktopDeferredSectionTargetId(sectionId: string) {
  return `deferred:${sectionId}`
}

function shouldRenderDesktopDeferredSection(sectionId: string) {
  return Boolean(visibleDesktopContentIds.value[getDesktopDeferredSectionTargetId(sectionId)])
}

function getDesktopDeferredSectionRef(sectionId: string) {
  return (el: any) => {
    if (!import.meta.client) return

    const targetId = getDesktopDeferredSectionTargetId(sectionId)
    const element = el as HTMLElement | null
    const previousElement = desktopDeferredTargets.get(targetId)
    if (previousElement && previousElement !== element) {
      desktopDeferredObserver?.unobserve(previousElement)
      desktopDeferredTargets.delete(targetId)
      delete previousElement.dataset.desktopDeferredId
    }

    if (!element) {
      unobserveDesktopDeferredTarget(targetId)
      return
    }

    element.dataset.desktopDeferredId = targetId
    desktopDeferredTargets.set(targetId, element)

    if (shouldRenderDesktopDeferredSection(sectionId) || viewportWidth.value < 1001) {
      desktopDeferredObserver?.unobserve(element)
      return
    }

    const observer = getDesktopDeferredObserver()
    if (!observer) {
      revealDesktopContent(targetId)
      return
    }
    observer.observe(element)
  }
}

function revealMobileContent(contentId: string) {
  if (visibleMobileContentIds.value[contentId]) return
  visibleMobileContentIds.value = {
    ...visibleMobileContentIds.value,
    [contentId]: true,
  }
  unobserveMobileDeferredTarget(`content:${contentId}`)
}

function revealMobileDeferredSection(sectionId: string) {
  if (visibleMobileDeferredSectionIds.value[sectionId]) return
  visibleMobileDeferredSectionIds.value = {
    ...visibleMobileDeferredSectionIds.value,
    [sectionId]: true,
  }
  unobserveMobileDeferredTarget(`deferred:${sectionId}`)
}

function revealMobileDeferredTarget(targetId: string) {
  if (targetId.startsWith('content:')) {
    revealMobileContent(targetId.slice('content:'.length))
    return
  }

  if (targetId.startsWith('deferred:')) {
    revealMobileDeferredSection(targetId.slice('deferred:'.length))
  }
}

function getMobileDeferredObserver() {
  if (!import.meta.client || !('IntersectionObserver' in window)) return null

  mobileDeferredObserver ||= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      const targetId = (entry.target as HTMLElement).dataset.mobileDeferredId
      if (targetId) revealMobileDeferredTarget(targetId)
    }
  }, {
    rootMargin: '320px 0px 320px 0px',
    threshold: 0.01,
  })

  return mobileDeferredObserver
}

function unobserveMobileDeferredTarget(targetId: string) {
  const element = mobileDeferredTargets.get(targetId)
  if (!element) return

  mobileDeferredObserver?.unobserve(element)
  mobileDeferredTargets.delete(targetId)
  delete element.dataset.mobileDeferredId
}

function setMobileDeferredTarget(targetId: string, element: HTMLElement | null, isAlreadyVisible: boolean) {
  if (!import.meta.client) return

  const previousElement = mobileDeferredTargets.get(targetId)
  if (previousElement && previousElement !== element) {
    mobileDeferredObserver?.unobserve(previousElement)
    mobileDeferredTargets.delete(targetId)
    delete previousElement.dataset.mobileDeferredId
  }

  if (!element) {
    unobserveMobileDeferredTarget(targetId)
    return
  }

  element.dataset.mobileDeferredId = targetId
  mobileDeferredTargets.set(targetId, element)

  if (isAlreadyVisible || viewportWidth.value >= 1001) {
    mobileDeferredObserver?.unobserve(element)
    return
  }

  const observer = getMobileDeferredObserver()
  if (!observer) {
    revealMobileDeferredTarget(targetId)
    return
  }

  observer.observe(element)
}

function shouldRenderMobileContent(content: HomeContentSection, index: number) {
  if (index < MOBILE_INITIAL_CONTENT_COUNT) return true
  if (hasMounted.value && viewportWidth.value >= 1001) return true
  return Boolean(visibleMobileContentIds.value[content.id])
}

function shouldRenderMobileDeferredSection(sectionId: string) {
  if (hasMounted.value && viewportWidth.value >= 1001) return true
  return Boolean(visibleMobileDeferredSectionIds.value[sectionId])
}

function seedInitialMobileContentVisibility() {
  const nextVisibleContentIds = { ...visibleMobileContentIds.value }

  homeContentSections.value.forEach((content, index) => {
    if (index < MOBILE_INITIAL_CONTENT_COUNT) {
      nextVisibleContentIds[content.id] = true
    }
  })

  visibleMobileContentIds.value = nextVisibleContentIds
}

function resetMobileDeferredVisibility() {
  visibleMobileContentIds.value = {}
  visibleMobileDeferredSectionIds.value = {}
  seedInitialMobileContentVisibility()
}

function revealMobileGameSection(tagId: string) {
  const targetContent = homeContentSections.value.find(content => content.kind === 'game' && content.section.id === tagId)
  if (targetContent) revealMobileContent(targetContent.id)
}

function getMobileContentSectionRef(content: HomeContentSection, index: number) {
  return (el: any) => {
    const element = el as HTMLElement | null
    if (content.kind === 'game') {
      mobileGameSectionRefs.value[content.section.id] = element
    }

    setMobileDeferredTarget(`content:${content.id}`, element, shouldRenderMobileContent(content, index))
  }
}

function getMobileDeferredSectionRef(sectionId: string) {
  return (el: any) => {
    const element = el as HTMLElement | null
    setMobileDeferredTarget(`deferred:${sectionId}`, element, shouldRenderMobileDeferredSection(sectionId))
  }
}

function getMobileTabButtonRef(tagId: string) {
  return (el: any) => { mobileTabButtonRefs.value[tagId] = el as HTMLElement | null }
}

function setQuickBuyTrackRef(el: Element | ComponentPublicInstance | null) {
  quickBuyTrackRef.value = el instanceof HTMLElement ? el : null
}

function syncQuickBuyScrollState(element: HTMLElement) {
  const scrollLeft = Math.max(0, element.scrollLeft)
  const maxScrollLeft = Math.max(0, element.scrollWidth - element.clientWidth)

  hasQuickBuyOverflow.value = maxScrollLeft > QUICK_BUY_SCROLL_EDGE_THRESHOLD
  canQuickBuyScrollPrev.value = scrollLeft > QUICK_BUY_SCROLL_EDGE_THRESHOLD
  canQuickBuyScrollNext.value = scrollLeft < maxScrollLeft - QUICK_BUY_SCROLL_EDGE_THRESHOLD
}

function updateQuickBuyScrollState() {
  const el = quickBuyTrackRef.value
  if (!el) {
    hasQuickBuyOverflow.value = false
    canQuickBuyScrollPrev.value = false
    canQuickBuyScrollNext.value = false
    return
  }

  syncQuickBuyScrollState(el)

  requestAnimationFrame(() => {
    const latestEl = quickBuyTrackRef.value
    if (!latestEl) return
    syncQuickBuyScrollState(latestEl)
  })

  window.setTimeout(() => {
    const latestEl = quickBuyTrackRef.value
    if (!latestEl) return
    syncQuickBuyScrollState(latestEl)
  }, 120)
}

function scheduleQuickBuyScrollStateUpdate() {
  if (!import.meta.client) return
  if (quickBuyScrollStateFrame !== null) {
    window.cancelAnimationFrame(quickBuyScrollStateFrame)
  }

  quickBuyScrollStateFrame = window.requestAnimationFrame(() => {
    quickBuyScrollStateFrame = null
    updateQuickBuyScrollState()
  })
}

function syncDealTicketsScrollState(element: HTMLElement) {
  const maxScrollTop = Math.max(0, element.scrollHeight - element.clientHeight)
  canDealTicketsScrollNext.value = element.scrollTop < maxScrollTop - 8
}

function updateDealTicketsScrollState() {
  const element = dealsScrollRef.value
  if (!element) {
    canDealTicketsScrollNext.value = false
    return
  }

  syncDealTicketsScrollState(element)
}

function scheduleDealTicketsScrollStateUpdate() {
  if (!import.meta.client) return
  if (dealTicketsScrollStateFrame !== null) {
    window.cancelAnimationFrame(dealTicketsScrollStateFrame)
  }

  dealTicketsScrollStateFrame = window.requestAnimationFrame(() => {
    dealTicketsScrollStateFrame = null
    updateDealTicketsScrollState()
  })
}

function startDesktopDragScroll(event: PointerEvent | MouseEvent, dragElement?: HTMLElement | null, axis: 'x' | 'y' = 'x') {
  const targetElement = dragElement || event.currentTarget as HTMLElement | null
  if (event.button !== 0 || viewportWidth.value < 1001 || !targetElement) return
  const element = targetElement

  // PC 端轮播模拟触摸滑动；只有真正拖拽超过阈值后才拦截点击。
  stopDesktopDragMoveFrame()
  stopDesktopDragBounce()
  dragScrollState.axis = axis
  dragScrollState.element = element
  dragScrollState.hasDragged = false
  dragScrollState.pointerId = 'pointerId' in event ? event.pointerId : null
  dragScrollState.startX = event.clientX
  dragScrollState.startY = event.clientY
  dragScrollState.lastX = event.clientX
  dragScrollState.lastY = event.clientY
  dragScrollState.pendingX = event.clientX
  dragScrollState.pendingY = event.clientY
  dragScrollState.lastTime = performance.now()
  dragScrollState.startLeft = element.scrollLeft
  dragScrollState.startTop = element.scrollTop

}

function applyDesktopDragScrollMove() {
  const element = dragScrollState.element
  if (!element) {
    dragScrollState.moveFrame = null
    return
  }

  const delta = dragScrollState.axis === 'y'
    ? dragScrollState.pendingY - dragScrollState.startY
    : dragScrollState.pendingX - dragScrollState.startX
  // 很小的鼠标位移仍然算普通点击，避免游戏卡片和购买卡片误触发拖拽。
  if (!dragScrollState.hasDragged && Math.abs(delta) <= 3) {
    dragScrollState.moveFrame = null
    return
  }
  if (!dragScrollState.hasDragged && dragScrollState.axis === 'x') {
    const verticalDelta = dragScrollState.pendingY - dragScrollState.startY
    if (Math.abs(verticalDelta) > Math.abs(delta) * 0.72) {
      finishDesktopDragScroll()
      dragScrollState.moveFrame = null
      return
    }
  }
  const canScroll = dragScrollState.axis === 'y'
    ? element.scrollHeight > element.clientHeight + 2
    : element.scrollWidth > element.clientWidth + 2
  if (!canScroll) {
    dragScrollState.moveFrame = null
    return
  }
  if (!dragScrollState.hasDragged) {
    dragScrollState.hasDragged = true
    element.classList.add('drag-scroll--dragging')
    if (dragScrollState.pointerId !== null && element.setPointerCapture && !element.hasPointerCapture?.(dragScrollState.pointerId)) {
      element.setPointerCapture(dragScrollState.pointerId)
    }
  }

  const now = performance.now()
  const movement = dragScrollState.axis === 'y'
    ? dragScrollState.pendingY - dragScrollState.lastY
    : dragScrollState.pendingX - dragScrollState.lastX
  dragScrollState.lastX = dragScrollState.pendingX
  dragScrollState.lastY = dragScrollState.pendingY
  dragScrollState.lastTime = now

  const nextPosition = getDragScrollPosition(element) - movement
  const maxScroll = getDragScrollMax(element)
  setDragScrollPosition(element, Math.max(0, Math.min(maxScroll, nextPosition)))

  dragScrollState.moveFrame = null
}

function moveDesktopDragScroll(event: PointerEvent | MouseEvent) {
  const element = dragScrollState.element
  if (!element) return
  if ('pointerId' in event && dragScrollState.pointerId !== null && event.pointerId !== dragScrollState.pointerId) return

  dragScrollState.pendingX = event.clientX
  dragScrollState.pendingY = event.clientY

  if (dragScrollState.moveFrame === null) {
    dragScrollState.moveFrame = requestAnimationFrame(applyDesktopDragScrollMove)
  }

  if (dragScrollState.hasDragged) event.preventDefault()
}

function finishDesktopDragScroll(event?: PointerEvent | MouseEvent) {
  const element = dragScrollState.element
  if (!element) return
  if (event && 'pointerId' in event && dragScrollState.pointerId !== null && event.pointerId !== dragScrollState.pointerId) return

  stopDesktopDragMoveFrame()
  element.classList.remove('drag-scroll--dragging')
  if (event && 'pointerId' in event && element.hasPointerCapture?.(event.pointerId)) {
    element.releasePointerCapture(event.pointerId)
  }
  dragScrollState.suppressNextClick = dragScrollState.hasDragged
  if (dragClickSuppressTimer) window.clearTimeout(dragClickSuppressTimer)
  if (dragScrollState.suppressNextClick) {
    dragClickSuppressTimer = window.setTimeout(() => {
      dragScrollState.suppressNextClick = false
      dragClickSuppressTimer = null
    }, 160)
  }
  dragScrollState.hasDragged = false
  dragScrollState.bounceOffset = 0
  dragScrollState.element = null
  dragScrollState.pointerId = null
  requestAnimationFrame(updateQuickBuyScrollState)
}

function stopDesktopDragInertia() {
  stopDesktopDragMoveFrame()
  if (dragScrollState.element) resetDesktopDragBounce(dragScrollState.element)
}

function blockDesktopDragClick(event: MouseEvent) {
  if (!dragScrollState.suppressNextClick) return

  // 用户真实拖拽后，阻止浏览器在 pointerup 后补发的 click。
  event.preventDefault()
  event.stopPropagation()
  dragScrollState.suppressNextClick = false
  if (dragClickSuppressTimer) {
    window.clearTimeout(dragClickSuppressTimer)
    dragClickSuppressTimer = null
  }
}

function blurAfterPointerActivation(event: MouseEvent | TouchEvent) {
  if (event instanceof MouseEvent && event.detail <= 0) return
  requestAnimationFrame(() => {
    (event.currentTarget as HTMLElement | null)?.blur()
  })
}

function blurCardFocus(event: FocusEvent) {
  ;(event.currentTarget as HTMLElement | null)?.blur()
}

function startDealTicketDrag(event: PointerEvent) {
  const element = event.currentTarget as HTMLElement | null
  if (event.button !== 0 || viewportWidth.value < 1001 || !element) return

  dealTicketDragState.element = element
  dealTicketDragState.hasDragged = false
  dealTicketDragState.pointerId = event.pointerId
  dealTicketDragState.startScrollTop = element.scrollTop
  dealTicketDragState.startX = event.clientX
  dealTicketDragState.startY = event.clientY
  dealTicketDragState.suppressClick = false

}

function moveDealTicketDrag(event: PointerEvent) {
  const element = dealTicketDragState.element
  if (!element || event.pointerId !== dealTicketDragState.pointerId) return

  const deltaX = event.clientX - dealTicketDragState.startX
  const deltaY = event.clientY - dealTicketDragState.startY
  const canScroll = element.scrollHeight > element.clientHeight + 2
  if (!canScroll) return

  if (!dealTicketDragState.hasDragged && Math.hypot(deltaX, deltaY) < 6) return

  dealTicketDragState.hasDragged = true
  dealTicketDragState.suppressClick = true
  element.classList.add('drag-scroll--dragging')
  if (!element.hasPointerCapture?.(event.pointerId)) {
    element.setPointerCapture?.(event.pointerId)
  }
  element.scrollTop = dealTicketDragState.startScrollTop - deltaY
  scheduleDealTicketsScrollStateUpdate()
  event.preventDefault()
}

function finishDealTicketDrag(event?: PointerEvent) {
  const element = dealTicketDragState.element
  if (!element) return
  if (event && event.pointerId !== dealTicketDragState.pointerId) return

  element.classList.remove('drag-scroll--dragging')
  if (event && element.hasPointerCapture?.(event.pointerId)) {
    element.releasePointerCapture(event.pointerId)
  }
  scheduleDealTicketsScrollStateUpdate()
  dealTicketDragState.element = null
  dealTicketDragState.pointerId = null
  dealTicketDragState.hasDragged = false
}

function handleDealTicketClick(event: MouseEvent, sourceOrderId?: number) {
  if (dealTicketDragState.suppressClick) {
    event.preventDefault()
    event.stopPropagation()
    dealTicketDragState.suppressClick = false
    return
  }

  buyDealTicket(sourceOrderId)
}

const showCheckin = ref(false)
const activeHomeCheckin = ref(false)
const isHomeCheckinOpening = ref(false)
const activeHomePromotionModal = ref<PromotionBuyModal | null>(null)
const cachedHomePromotionModal = ref<PromotionBuyModal | null>(null)
const showHomePromotionModal = ref(false)
type HomePopupQueueItem =
  | { id: number | string; kind: 'checkin'; activityId: number }
  | { id: number | string; kind: 'promotion'; modal: PromotionBuyModal }
const pendingHomePopupItems = ref<HomePopupQueueItem[]>([])
const hasStartedHomePromotionSequence = ref(false)
const isSyncingHomePopups = ref(false)
const isPreloadingHomePopup = ref(false)
const activityDrivenHomePopupItems = ref<HomePopupQueueItem[]>([])
const currentCycleSignInActivityId = ref<number | null>(null)
const activeHomePopupUserKey = ref('')
const pendingQuickBuyOrder = ref<{ orderSource: PaymentOrderSource; sourceOrderId: number } | null>(null)
const isQuickBuyPaymentRedirecting = ref(false)
// The auth singleton may already contain a restored browser session while the
// SSR HTML was rendered as a guest. Delay auth-dependent DOM until mounted.
const isLoggedIn = computed(() => hasMounted.value && Boolean(user.value))
const isQuickBuyPaymentMethodModalOpen = computed(() => Boolean(pendingQuickBuyOrder.value))
const isCheckinFlightPreview = computed(() => import.meta.dev && route.query.checkinPreview === 'day7')
const shouldPauseHomeAmbientAnimations = computed(() => (
  !isPageVisible.value
  || isHomePinchZooming.value
  || isAuthModalOpen.value
  || isDailyPwaPromptGatePending.value
  || isDailyPwaPromptOpen.value
  || isInstallGuideOpen.value
  || isInstallGuideLeaving.value
  || isNewUserOnboardingActive.value
  || activeHomeCheckin.value
  || Boolean(activeHomePromotionModal.value)
  || isQuickBuyPaymentMethodModalOpen.value
))

usePaymentRedirectReturnUnlock(isQuickBuyPaymentRedirecting)

let homePopupSyncId = 0
let promoShowcaseModalRequestId = 0
let promoShowcaseCheckinRequestId = 0
let promoShowcaseModalOpenedRequestId = 0
let promoShowcaseCheckinOpenedRequestId = 0
const renderedHomePromotionModal = computed(() => activeHomePromotionModal.value ?? cachedHomePromotionModal.value)
const homePromotionImagePreloads = new Map<string, Promise<void>>()

function shouldCacheHomePromotionModal(modal: PromotionBuyModal | null | undefined) {
  return modal?.kind === 'savings-safari' && isMobileLikeBrowser()
}

function setActiveHomePromotionModal(modal: PromotionBuyModal | null) {
  activeHomePromotionModal.value = modal
  if (shouldCacheHomePromotionModal(modal)) {
    cachedHomePromotionModal.value = modal
  }
}

function clearCachedHomePromotionModal(modal?: PromotionBuyModal | null) {
  if (!modal || cachedHomePromotionModal.value?.kind === modal.kind) {
    cachedHomePromotionModal.value = null
  }
}

function getHomePromotionImageSources(modal: PromotionBuyModal) {
  switch (modal.kind) {
    case 'new-player-gift':
      return []
    case 'coinback-24h':
      return [modal.backgroundImage, modal.closedBoxImage, modal.openBoxImage]
    case 'power-up-rewards':
      return [modal.titleImage, modal.batteryLeftImage, modal.batteryRightImage, modal.arrowIcon, modal.lockIcon]
    case 'savings-safari':
      return [modal.powerImage]
    case 'treasure-vault':
      return []
    case 'bonus-ladder':
      return [
        '/images/promos/bouns_ladder/bg-free.webp',
        '/images/promos/bouns_ladder/bg-pay.webp',
        '/images/promos/bouns_ladder/lock.svg',
      ]
  }

  return []
}

function preloadHomePromotionImage(src: string) {
  const cached = homePromotionImagePreloads.get(src)
  if (cached) return cached

  const request = fetch(src, { cache: 'force-cache' })
    .then(async response => {
      if (!response.ok) return
      // Cache compressed bytes now; defer the decoded bitmap allocation until
      // the corresponding modal is actually rendered.
      await response.blob()
    })
    .catch(() => undefined)
  homePromotionImagePreloads.set(src, request)
  return request
}

async function warmHomePromotionModalAssets(modal: PromotionBuyModal) {
  await Promise.all([
    preloadPromotionModalSpineForOpen(modal.kind).catch(() => false),
    ...getHomePromotionImageSources(modal).filter(Boolean).map(preloadHomePromotionImage),
  ])
}

function buildHomePromotionModalFromState(modal: PromotionBuyModal) {
  return buildPromotionBuyModal(modal, {
    activityInfoState: activityInfo.value,
    detailConfigs: activityDetailConfig.value,
    displayConfigs: activityDisplayConfig.value,
  })
}

async function tryOpenHomePromotionModalFromState(modal: PromotionBuyModal, options: { shouldOpen?: () => boolean } = {}) {
  if (!activityInfo.value) return false

  if (!isPromotionRuntimeOpen(modal, { activityId: modal.id, activityInfoState: activityInfo.value, displayConfigs: activityDisplayConfig.value })) {
    setActiveHomePromotionModal(null)
    clearCachedHomePromotionModal(modal)
    showHomePromotionModal.value = false
    toast('This promotion is not available right now.', 'info')
    return true
  }

  const nextModal = buildHomePromotionModalFromState(modal)
  if (!nextModal) return false

  await openHomePromotionModalAfterSpineReady(nextModal, options)
  return true
}

async function openHomeCheckinAfterSpineReady(options: {
  shouldOpen?: () => boolean
  spineReadyPromise?: Promise<unknown>
} = {}) {
  if (options.shouldOpen && !options.shouldOpen()) return false
  await Promise.race([
    options.spineReadyPromise || preloadDailyCheckinSpineForOpen().catch(() => false),
    new Promise<void>(resolve => window.setTimeout(resolve, 1200)),
  ])
  if (options.shouldOpen && !options.shouldOpen()) return false
  activeHomeCheckin.value = true
  showCheckin.value = true
  return true
}

async function openHomePromotionModalAfterSpineReady(modal: PromotionBuyModal, options: { shouldOpen?: () => boolean } = {}) {
  if (options.shouldOpen && !options.shouldOpen()) return false
  await Promise.race([
    warmHomePromotionModalAssets(modal),
    new Promise<void>(resolve => window.setTimeout(resolve, 1200)),
  ])
  if (options.shouldOpen && !options.shouldOpen()) return false
  setActiveHomePromotionModal(modal)
  if (!showHomePromotionModal.value) showHomePromotionModal.value = true
  return true
}

const {
  cards: checkinCards,
  countdownLabel: checkinCountdownLabel,
  claimDay,
  ctaLabel: checkinCtaLabel,
  extraRewardDays: checkinExtraRewardDays,
  isSubmitting: checkinSubmitting,
  makeUpDay,
  pendingDay: checkinPendingDay,
  progressDay: checkinDay,
  rewards: checkinRewards,
  applySnapshotPatch: applyCheckinSnapshotPatch,
  totalDays: checkinTotalDays,
} = useDailyCheckin({
  adapter: {
    async claim() {
      const activityId = currentCycleSignInActivityId.value
      if (!activityId) {
        throw new Error('Check-in activity is unavailable.')
      }

      const result = await claimCycleSignIn(activityId)
      const claimedCycleSignIn = result.cycleSignIn
        ? mergeCycleSignInWithDetailConfig(result?.cycleSignIn, activityDetailConfig.value)
        : null
      const claimSnapshot = createDailyCheckinSnapshotFromCycleSignIn(claimedCycleSignIn)
      if (claimSnapshot) return claimSnapshot

      const latestActivityInfo = await refreshActivityInfo()
      const latestCycleSignIn = getActivityOrderedCycleSignIn(latestActivityInfo)
        .find(item => item.activityId === activityId)

      return createDailyCheckinSnapshotFromCycleSignIn(
        latestCycleSignIn ? mergeCycleSignInWithDetailConfig(latestCycleSignIn, activityDetailConfig.value) : null,
      ) ?? undefined
    },
  },
})
const searchTerm = useState<string>('home-search-term', () => '')

const { gameConfig, refreshGameConfig } = useGameConfig()
const { favoriteGameIds, syncFavoriteGamesFromStorage } = useFavoriteGames()
const { gameHistoryIds, syncGameHistoryFromStorage } = useGameHistory()
const gameConfigIsLoading = computed(() => !hasMounted.value || (gameConfig.value.loading && gameConfig.value.games.length === 0))
const topGames = computed(() => hasMounted.value
  ? gameConfig.value.games
      .filter(game => Number(game.rank) > 0)
      .sort((left, right) => Number(left.rank) - Number(right.rank))
  : [])
const HOT_WIN_TAG_ID = 'HOT_WIN'
const gameTagIconMap: Record<string, string> = {
  ALL: '/icons/tab-all.svg',
  FAVORITE: '/icons/tab-favorite.svg',
  FISH: '/icons/tab-fish.svg',
  HISTORY: '/icons/tab-history.svg',
  HOT_WIN: '/icons/tab-hot_win.svg',
  INOUT: '/icons/icon-table_games.svg',
  LIVE: '/icons/tab-live.svg',
  MINIGAME: '/icons/tab-mini_game.svg',
  NewGame: '/icons/tab-new_game.svg',
  SLOT: '/icons/tab-slots.svg',
}
const gameTags = computed(() => hasMounted.value && gameConfig.value.tags.length
  ? gameConfig.value.tags
  : [{ gameCount: gameConfig.value.games.length, id: 'ALL', label: 'All', order: 0 }])
const activeTagId = ref('ALL')
const activeMobileProviderId = ref('ALL')
const hasManuallySelectedHomeTab = ref(false)
const dealsPanelBreakpoint = 1280
const showDealsPanel = computed(() => !hasMounted.value || viewportWidth.value >= dealsPanelBreakpoint)
const topAsideStyle = computed(() => {
  if (!showDealsPanel.value || !bannerFrameHeight.value) return undefined
  return {
    height: `${bannerFrameHeight.value}px`,
  }
})

function isHotWinTag(tagId: string) {
  return normalizeGameCategoryTag(tagId).toUpperCase() === HOT_WIN_TAG_ID
}

function isNewGameTag(tagId: string) {
  return tagId.trim().replace(/[\s_&-]/g, '').toLowerCase() === 'newgame'
}

const gameSections = computed(() => {
  if (!hasMounted.value) return []

  const gameMap = new Map(gameConfig.value.games.map(game => [game.id, game]))
  const favoriteGames = favoriteGameIds.value.map(id => gameMap.get(id)).filter((game): game is Game => Boolean(game))
  const historyGames = gameHistoryIds.value.map(id => gameMap.get(id)).filter((game): game is Game => Boolean(game))
  const sections = gameTags.value.map(tag => {
    const games = getFilteredSortedGames(tag.id)

    return {
      ...tag,
      games,
      previewGames: games.slice(0, DESKTOP_GAME_PAGE_SIZE),
    }
  }).filter(section => section.games.length > 0)

  const allIndex = sections.findIndex(section => section.id === 'ALL')
  const normalizedSearchTerm = searchTerm.value.trim().toLowerCase()
  const filterLocalSectionGames = (games: Game[]) => {
    if (!normalizedSearchTerm) return games
    return games.filter(game => game.name.toLowerCase().includes(normalizedSearchTerm) || game.provider.toLowerCase().includes(normalizedSearchTerm))
  }
  const favoriteSectionGames = filterLocalSectionGames(favoriteGames)
  const historySectionGames = filterLocalSectionGames(historyGames)
  const hotWinSection = sections.find(section => isHotWinTag(section.id)) ?? null
  const favoriteSection = favoriteSectionGames.length
    ? {
        gameCount: favoriteSectionGames.length,
        games: favoriteSectionGames,
        id: 'FAVORITE',
        label: 'Favorite',
        order: -2,
        previewGames: favoriteSectionGames.slice(0, DESKTOP_GAME_PAGE_SIZE),
      }
    : null
  const historySection = historySectionGames.length
    ? {
        gameCount: historySectionGames.length,
        games: historySectionGames,
        id: 'HISTORY',
        label: 'History',
        order: -1,
        previewGames: historySectionGames.slice(0, DESKTOP_GAME_PAGE_SIZE),
      }
    : null

  const allSection = allIndex >= 0 ? sections[allIndex] : null

  if (!allSection) {
    return [
      ...(hotWinSection ? [hotWinSection] : []),
      ...(favoriteSection ? [favoriteSection] : []),
      ...(historySection ? [historySection] : []),
      ...sections.filter(section => !isHotWinTag(section.id)),
    ]
  }

  const sectionsBeforeAll = sections.slice(0, allIndex).filter(section => section.id !== 'FAVORITE' && section.id !== 'HISTORY' && !isHotWinTag(section.id))
  const sectionsAfterAll = sections.slice(allIndex + 1).filter(section => section.id !== 'FAVORITE' && section.id !== 'HISTORY' && !isHotWinTag(section.id))

  const orderedSections = [
    ...sectionsBeforeAll,
    ...(hotWinSection ? [hotWinSection] : []),
    ...(favoriteSection ? [favoriteSection] : []),
    allSection,
    ...sectionsAfterAll,
  ]
  const orderedAllIndex = orderedSections.findIndex(section => section.id === 'ALL')
  const newGameIndex = orderedSections.findIndex(section => isNewGameTag(section.id))

  if (orderedAllIndex >= 0 && newGameIndex >= 0) {
    const allGameSection = orderedSections[orderedAllIndex]!
    orderedSections[orderedAllIndex] = orderedSections[newGameIndex]!
    orderedSections[newGameIndex] = allGameSection
  }

  if (historySection) {
    const updatedAllIndex = orderedSections.findIndex(section => section.id === 'ALL')
    if (updatedAllIndex >= 0) orderedSections.splice(updatedAllIndex, 0, historySection)
  }

  return orderedSections
})

type HomeGameSection = typeof gameSections.value[number]
type HomeGameItem = Game
type HomeContentSection = { id: string; kind: 'game'; section: HomeGameSection }

const homeContentSections = computed<HomeContentSection[]>(() => {
  return gameSections.value.map(section => ({
    id: `game-${section.id}`,
    kind: 'game',
    section,
  }))
})

function getFilteredSortedGames(tagId: string) {
  const query = searchTerm.value.trim().toLowerCase()
  const taggedGames = filterGamesByTag(gameConfig.value.games, tagId)
  if (!query) return taggedGames

  return taggedGames.filter(game => {
    return game.name.toLowerCase().includes(query) || game.provider.toLowerCase().includes(query)
  })
}

function getGameTagIcon(tagId: string) {
  const normalizedTagId = tagId.trim().replace(/[\s_&-]/g, '').toLowerCase()
  const normalizedIconMap: Record<string, string> = {
    all: '/icons/tab-all.svg',
    favorite: '/icons/tab-favorite.svg',
    fish: '/icons/tab-fish.svg',
    history: '/icons/tab-history.svg',
    hotwin: '/icons/tab-hot_win.svg',
    inout: '/icons/icon-table_games.svg',
    live: '/icons/tab-live.svg',
    minigame: '/icons/tab-mini_game.svg',
    newgame: '/icons/tab-new_game.svg',
    slot: '/icons/tab-slots.svg',
  }

  return gameTagIconMap[tagId] || normalizedIconMap[normalizedTagId] || '/icons/icon-game.svg'
}

function getGameHeadingColor(tagId: string) {
  const colors: Record<string, string> = { hotwin: '#ff641e', favorite: '#f94bb1', history: '#16bceb', all: '#49f5bf', slot: '#d849f4', slots: '#d849f4', minigame: '#00e781' }
  return colors[tagId.replace(/[\s_&-]/g, '').toLowerCase()] || '#a69bdd'
}

function getGameHeadingLabel(tagId: string, fallback: string) {
  const labels: Record<string, string> = { hotwin: 'Hot & Win', favorite: 'Favorite', history: 'History', all: 'All', slot: 'Slots', slots: 'Slots', minigame: 'Mini Game' }
  return labels[tagId.replace(/[\s_&-]/g, '').toLowerCase()] || fallback
}

function getGameTagRoute(tagId: string) {
  if (tagId === 'FAVORITE') return '/games/FAVORITE'
  if (tagId === 'HISTORY') return '/games/HISTORY'
  if (isHotWinTag(tagId)) return '/games/HOT_WIN'
  if (normalizeGameCategoryTag(tagId).toUpperCase() === 'ALL') return '/games?category=ALL'
  return getGameTagPagePath(tagId)
}

function getMobileGameCardImageLoading(sectionId: string, columnIndex: number) {
  return sectionId === 'ALL' && columnIndex === 0 ? 'eager' : 'lazy'
}

function getMobileGameCardImageFetchPriority(): 'auto' {
  return 'auto'
}

function getDesktopSectionPage(sectionId: string) {
  return Math.max(1, desktopGameSectionPages.value[sectionId] ?? 1)
}

function getDesktopSectionVisibleGames(section: HomeGameSection) {
  return section.games.slice(0, getDesktopSectionPage(section.id) * DESKTOP_GAME_PAGE_SIZE)
}

function scheduleGameSectionPageLoad(sectionId: string, pendingLoads: Set<string>, load: () => void) {
  if (pendingLoads.has(sectionId)) return
  pendingLoads.add(sectionId)

  const run = () => {
    pendingLoads.delete(sectionId)
    load()
  }

  if (import.meta.client && 'requestIdleCallback' in window) {
    window.requestIdleCallback(run, { timeout: 220 })
    return
  }

  window.setTimeout(run, 80)
}

function hasMoreDesktopSectionGames(section: HomeGameSection) {
  const visibleGameCount = Math.min(section.games.length, getDesktopSectionPage(section.id) * DESKTOP_GAME_PAGE_SIZE)
  return visibleGameCount < section.games.length
}

function loadMoreDesktopSectionGames(section: HomeGameSection) {
  if (!hasMoreDesktopSectionGames(section)) return

  scheduleGameSectionPageLoad(section.id, pendingDesktopGameSectionLoads, () => {
    if (!hasMoreDesktopSectionGames(section)) return

    desktopGameSectionPages.value = {
      ...desktopGameSectionPages.value,
      [section.id]: getDesktopSectionPage(section.id) + 1,
    }
  })
}

async function scrollToGameSection(tagId: string, options: { manual?: boolean } = {}) {
  if (options.manual) hasManuallySelectedHomeTab.value = true
  const isMobile = viewportWidth.value < 1001
  if (isMobile) {
    activeMobileProviderId.value = 'ALL'
  }
  activeTagId.value = tagId
  if (isMobile) {
    revealMobileGameSection(tagId)
  } else {
    revealDesktopGameSection(tagId)
  }
  await nextTick()

  if (!import.meta.client) return
  if (isMobile) {
    scrollMobileTabIntoView(tagId)
    mobileGameSectionRefs.value[tagId]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    return
  }

  const target = desktopGameSectionRefs.value[tagId]
  if (!target) return

  const headerOffset = 104
  const top = target.getBoundingClientRect().top + window.scrollY - headerOffset
  window.scrollTo({ behavior: 'smooth', top: Math.max(0, top) })
}

function scrollMobileTabIntoView(tagId: string) {
  if (!import.meta.client) return

  const scroller = mobileTabsScrollerRef.value
  const tab = mobileTabButtonRefs.value[tagId]
  if (!scroller || !tab) return

  const scrollerRect = scroller.getBoundingClientRect()
  const tabRect = tab.getBoundingClientRect()
  const nextLeft = scroller.scrollLeft
    + tabRect.left
    - scrollerRect.left
    - (scroller.clientWidth - tab.offsetWidth) / 2

  scroller.scrollTo({
    behavior: 'smooth',
    left: Math.max(0, nextLeft),
  })
}

function updateMobileTabsScrollState() {
  if (!import.meta.client) return

  const scroller = mobileTabsScrollerRef.value
  canMobileTabsScrollNext.value = Boolean(
    scroller && scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 2,
  )
}

function playMobileTabsHint() {
  if (!import.meta.client || hasPlayedMobileTabsHint.value || viewportWidth.value >= 1001) return

  updateMobileTabsScrollState()
  if (!canMobileTabsScrollNext.value) return

  hasPlayedMobileTabsHint.value = true
  showMobileTabsHint.value = true

  if (mobileTabsHintTimer) clearTimeout(mobileTabsHintTimer)
  mobileTabsHintTimer = setTimeout(() => {
    showMobileTabsHint.value = false
    mobileTabsHintTimer = null
  }, 1100)
}

const providers = computed(() => hasMounted.value ? gameConfig.value.providers : [])

async function openProviderGames(provider: GameProviderItem) {
  const target = getGameProviderPagePath(provider)
  if (!import.meta.client) {
    await navigateTo(target)
    return
  }

  const html = document.documentElement
  const previousScrollBehavior = html.style.scrollBehavior
  html.style.scrollBehavior = 'auto'

  try {
    await navigateTo(target)
    window.scrollTo({ behavior: 'auto', left: 0, top: 0 })
  } finally {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        html.style.scrollBehavior = previousScrollBehavior
      })
    })
  }
}

function normalizeMobileProviderPart(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '')
}

function getMobileGameProviderKey(game: Game) {
  const providerName = game.providerName || game.provider
  const providerId = game.providerId || normalizeMobileProviderPart(providerName)
  return `${providerId}:${normalizeMobileProviderPart(providerName)}`
}

const activeMobileGameSection = computed<HomeGameSection | null>(() => (
  gameSections.value.find(section => section.id === activeTagId.value)
  ?? gameSections.value[0]
  ?? null
))

const availableMobileProviders = computed<GameProviderItem[]>(() => {
  const providerGameCounts = new Map<string, number>()
  for (const game of activeMobileGameSection.value?.games ?? []) {
    const providerKey = getMobileGameProviderKey(game)
    providerGameCounts.set(providerKey, (providerGameCounts.get(providerKey) ?? 0) + 1)
  }

  return providers.value
    .filter(provider => providerGameCounts.has(provider.id))
    .map(provider => ({
      ...provider,
      gameCount: providerGameCounts.get(provider.id) ?? 0,
    }))
})

const filteredMobileGameSection = computed<HomeGameSection | null>(() => {
  const section = activeMobileGameSection.value
  if (!section || activeMobileProviderId.value === 'ALL') return section

  const games = section.games.filter(game => getMobileGameProviderKey(game) === activeMobileProviderId.value)
  return {
    ...section,
    gameCount: games.length,
    games,
    previewGames: games.slice(0, DESKTOP_GAME_PAGE_SIZE),
  }
})

const mobileGamePages = computed(() => {
  const section = filteredMobileGameSection.value
  if (!section) return []

  return Array.from(
    { length: Math.ceil(section.games.length / MOBILE_GAME_PAGE_SIZE) },
    (_, pageIndex) => ({
      games: section.games.slice(
        pageIndex * MOBILE_GAME_PAGE_SIZE,
        (pageIndex + 1) * MOBILE_GAME_PAGE_SIZE,
      ),
      id: `${section.id}-${activeMobileProviderId.value}-${pageIndex}`,
      pageIndex,
    }),
  )
})

const isMobileGameSectionSingleRow = computed(() => (
  (filteredMobileGameSection.value?.games.length ?? 0) > 0
  && (filteredMobileGameSection.value?.games.length ?? 0) <= MOBILE_GAME_PAGE_COLUMN_COUNT
))
const mobileGameSectionRowCount = computed(() => {
  const gameCount = filteredMobileGameSection.value?.games.length ?? 0
  if (!gameCount) return 1
  return Math.max(1, Math.min(MOBILE_GAME_PAGE_ROW_COUNT, Math.ceil(gameCount / MOBILE_GAME_PAGE_COLUMN_COUNT)))
})

const mobileGameVirtualViewportWidth = ref(350)
const mobileGameVirtualPageWidth = computed(() => (
  (mobileGameVirtualViewportWidth.value || Math.max(1, viewportWidth.value - 40))
  * MOBILE_GAME_PAGE_COLUMN_COUNT
  / MOBILE_GAME_VISIBLE_COLUMN_COUNT
))
const mobileGameVirtualList = useVirtualList(mobileGamePages, {
  itemWidth: () => mobileGameVirtualPageWidth.value,
  overscan: 1,
})
const { width: measuredMobileGameVirtualViewportWidth } = useElementSize(mobileGameVirtualList.containerProps.ref)

watch(measuredMobileGameVirtualViewportWidth, (width) => {
  if (width > 0) mobileGameVirtualViewportWidth.value = width
})

function updateMobileGameGridScrollState() {
  if (!import.meta.client) return

  const scroller = mobileGameVirtualList.containerProps.ref.value
  canMobileGameGridScrollPrev.value = Boolean(scroller && scroller.scrollLeft > 2)
  canMobileGameGridScrollNext.value = Boolean(
    scroller && scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 2,
  )
}

function setMobileGameVirtualViewportRef(element: any) {
  mobileGameVirtualList.containerProps.ref.value = element as HTMLElement | null
  nextTick(updateMobileGameGridScrollState)
}

function handleMobileGameGridScroll() {
  const scroller = mobileGameVirtualList.containerProps.ref.value
  if (!scroller) return

  const maxScrollLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth)
  const scrollLeft = scroller.scrollLeft
  const isRubberBanding = scrollLeft < 0 || scrollLeft > maxScrollLeft
  const isAtBoundary = scrollLeft <= 2 || scrollLeft >= maxScrollLeft - 2

  // Safari can report out-of-range scrollLeft values during edge rubber-banding.
  // Keep the neighboring virtual page mounted until the gesture settles.
  if (!isRubberBanding && !isAtBoundary) {
    mobileGameVirtualList.containerProps.onScroll()
  }
  updateMobileGameGridScrollState()
}

function selectMobileProvider(providerId: string) {
  if (activeMobileProviderId.value === providerId) return
  activeMobileProviderId.value = providerId
}

const hasFirstPurchase = computed(() => {
  const purchaseCount = user.value?.purchaseCount ?? 0
  if (purchaseCount > 0) return true
  const firstPurchaseAt = user.value?.firstPurchaseAt?.trim()
  return Boolean(firstPurchaseAt && firstPurchaseAt !== '0')
})
const homeGameTabs = computed(() => gameSections.value.map(section => ({
  gameCount: section.games.length,
  id: section.id,
  label: section.label,
  order: section.order,
})))
const mobileHomeTabs = computed(() => homeGameTabs.value)
function syncActivityCountdownTargets(nextActivityInfo = activityInfo.value) {
  if (!isLoggedIn.value || !nextActivityInfo) {
    checkinCountdownTargetAt.value = 0
    newPlayerGiftCountdownTargetAt.value = 0
    fortuneCountdownTargetAt.value = 0
    return
  }

  const cycleSignIn = nextActivityInfo.cycleSignIn.find(item => item.activityId === CYCLE_SIGN_IN_ACTIVITY_ID && item.open)
  if (cycleSignIn && cycleSignIn.nextSeconds <= 0) {
    checkinCountdownTargetAt.value = 0
  } else if (cycleSignIn?.nextSeconds) {
    const nextTargetAt = cycleSignIn.nextAt
    const targetDiff = Math.abs(nextTargetAt - checkinCountdownTargetAt.value)
    if (!checkinCountdownTargetAt.value || targetDiff > 2500) {
      checkinCountdownTargetAt.value = nextTargetAt
    }
  }

  const chooseOne = nextActivityInfo.chooseOneFromThree.find(item => item.activityId === 1001 && item.open)
  if (chooseOne?.endAt) {
    newPlayerGiftCountdownTargetAt.value = chooseOne.endAt * 1000
  } else if (newPlayerGiftCountdownTargetAt.value <= activityCountdownNow.value) {
    newPlayerGiftCountdownTargetAt.value = 0
  }

  const fortuneModal = getPromotionBuyModalBySlug('fortune-day-by-day')
  const fortuneActivityId = typeof fortuneModal?.id === 'number' ? fortuneModal.id : undefined
  const fortune = fortuneActivityId
    ? nextActivityInfo.dailyFortune.find(item => item.activityId === fortuneActivityId)
    : nextActivityInfo.dailyFortune.find(item => item.open)
  if (!fortune) {
    fortuneCountdownTargetAt.value = 0
    return
  }

  const loginDays = Math.max(0, Math.trunc(fortune.loginDays || 0))
  const canClaim = fortune.claimedBasicDay < loginDays
    || (fortune.premiumOpened && fortune.claimedPremiumDay < loginDays)
    || (fortune.ultimateOpened && fortune.claimedUltimateDay < loginDays)

  if (canClaim) {
    fortuneCountdownTargetAt.value = 0
  } else if (fortune.nextLoginSeconds > 0) {
    const nextTargetAt = Date.now() + fortune.nextLoginSeconds * 1000
    const targetDiff = Math.abs(nextTargetAt - fortuneCountdownTargetAt.value)
    if (!fortuneCountdownTargetAt.value || targetDiff > 2500) {
      fortuneCountdownTargetAt.value = nextTargetAt
    }
  } else if (fortuneCountdownTargetAt.value <= activityCountdownNow.value) {
    fortuneCountdownTargetAt.value = 0
  }
}

function syncHomePlayerGameLists() {
  void syncFavoriteGamesFromStorage().catch(() => undefined)
  void syncGameHistoryFromStorage().catch(() => undefined)
}

type HomeActivityCountdownRefreshTarget = {
  key: string
  targetAt: number
}

function getHomeActivityCountdownRefreshTargets() {
  const nextActivityInfo = activityInfo.value
  if (!nextActivityInfo) return []

  const targets: HomeActivityCountdownRefreshTarget[] = []
  const addTarget = (kind: string, id: number | string, targetAt: number, phase = 'end') => {
    if (!Number.isFinite(targetAt) || targetAt <= 0) return
    targets.push({
      key: `${kind}:${id}:${phase}:${Math.trunc(targetAt / 1000)}`,
      targetAt,
    })
  }
  const addEndOrRemainingTarget = (
    kind: string,
    id: number | string,
    endAt: number,
    remainingSeconds: number,
  ) => {
    const normalizedEndAt = getActivityDisplayTimeMs(endAt)
    const targetAt = normalizedEndAt > 0
      ? normalizedEndAt
      : remainingSeconds > 0
        ? activityInfoSyncedAt.value + remainingSeconds * 1000
        : 0
    addTarget(kind, id, targetAt)
  }
  const addRemainingTarget = (kind: string, id: number | string, remainingSeconds: number, phase: string) => {
    if (remainingSeconds <= 0) return
    addTarget(kind, id, activityInfoSyncedAt.value + remainingSeconds * 1000, phase)
  }

  nextActivityInfo.chooseOneFromThree.filter(item => item.open).forEach(item => {
    addEndOrRemainingTarget('choose-one', item.activityId, item.endAt, item.remainingSeconds)
  })
  nextActivityInfo.rechargeRebate.filter(item => item.open).forEach(item => {
    addEndOrRemainingTarget('recharge-rebate', item.activityId, item.endAt, item.remainingSeconds)
  })
  nextActivityInfo.dailyFortune.filter(item => item.open).forEach(item => {
    addEndOrRemainingTarget('daily-fortune', item.activityId, item.endAt, item.remainingSeconds)
    addRemainingTarget('daily-fortune', item.activityId, item.nextLoginSeconds, 'next-login')
  })
  nextActivityInfo.bonusLadder.filter(item => item.open).forEach(item => {
    addEndOrRemainingTarget('bonus-ladder', item.activityId, item.endAt, item.remainingSeconds)
  })
  nextActivityInfo.carnival.filter(item => item.open).forEach(item => {
    addEndOrRemainingTarget('carnival', item.activityId, item.endAt, item.remainingSeconds)
  })
  nextActivityInfo.cycleSignIn.filter(item => item.open).forEach(item => {
    if (item.nextSeconds > 0) {
      addTarget('cycle-sign-in', item.activityId, item.nextAt, 'next-claim')
    }
  })
  nextActivityInfo.piggy.filter(item => item.open).forEach(item => {
    addRemainingTarget('piggy', item.activityId, item.nextSeconds, 'next-cycle')
  })
  activityDisplayConfig.value.forEach(config => {
    addTarget('display-config', config.id, getActivityDisplayTimeMs(config.endTime))
  })

  return targets
}

function updateOpenHomeActivityAfterCountdown(nextActivityInfo: ActivityInfo) {
  if (activeHomeCheckin.value && showCheckin.value) {
    const cycleSignIn = getConfiguredCycleSignIn(nextActivityInfo)
    const checkinSnapshot = createDailyCheckinSnapshotFromCycleSignIn(
      cycleSignIn ? mergeCycleSignInWithDetailConfig(cycleSignIn, activityDetailConfig.value) : null,
    )
    if (checkinSnapshot) applyCheckinSnapshotPatch(checkinSnapshot)
  }

  const currentModal = activeHomePromotionModal.value
  if (!currentModal || !showHomePromotionModal.value) return
  const activityId = typeof currentModal.id === 'number' ? currentModal.id : undefined
  if (!isPromotionRuntimeOpen(currentModal, {
    activityId,
    activityInfoState: nextActivityInfo,
    displayConfigs: activityDisplayConfig.value,
  })) return

  const rebuiltModal = buildPromotionBuyModal(currentModal, {
    activityInfoState: nextActivityInfo,
    detailConfigs: activityDetailConfig.value,
    displayConfigs: activityDisplayConfig.value,
  })
  if (rebuiltModal?.kind === currentModal.kind) setActiveHomePromotionModal(rebuiltModal)
}

async function refreshHomeActivityAfterCountdown(dueTargets: HomeActivityCountdownRefreshTarget[]) {
  if (homeActivityCountdownRefreshPending || !isLoggedIn.value || !dueTargets.length) return
  homeActivityCountdownRefreshPending = true

  try {
    const nextActivityInfo = await refreshActivityInfo({ dedupeWindowMs: 1500, force: true, replace: true })
    dueTargets.forEach(target => refreshedHomeActivityCountdownKeys.add(target.key))
    homeActivityCountdownRefreshRetryAt = 0
    updateOpenHomeActivityAfterCountdown(nextActivityInfo)
  } catch {
    homeActivityCountdownRefreshRetryAt = Date.now() + 5000
  } finally {
    homeActivityCountdownRefreshPending = false
  }
}

const mainBannerIndex = ref(0)
const mainBannerDirection = ref<'next' | 'prev'>('next')
let mainAutoplay: ReturnType<typeof setInterval> | null = null
const mobilePromoPageIndex = ref(0)
let mobilePromoAutoplay: ReturnType<typeof setInterval> | null = null
let mobilePromoScrollFrame: number | null = null
let mobilePromoScrollSettleTimer: number | null = null
let mobilePromoSnapRestoreFrame: number | null = null
let mobilePromoTouchActive = false
let mobilePromoGesture: { x: number; y: number; left: number; lastX: number; time: number; velocity: number; axis: '' | 'x' | 'y' } | null = null
let mobilePromoSuppressClickUntil = 0
let activityCountdownTimer: ReturnType<typeof setInterval> | null = null
let bannerGestureStartX: number | null = null
let bannerGestureStartY: number | null = null
let bannerClickSuppressed = false

type MainBanner = {
  action?: 'signup'
  background: string
  badge: string
  desktopImage: string
  hideCopy?: boolean
  id: string
  mobileImage: string
  objectPosition: string
  path?: string
  title: string
}

const mainBanners: MainBanner[] = [
  {
    id: 'banner-unlogin',
    action: 'signup',
    badge: '',
    title: `Join ${brand.name}`,
    background: 'linear-gradient(120deg, #2A143F 0%, #151920 100%)',
    desktopImage: '/images/banner/unlogin.webp',
    mobileImage: '/images/banner/mobile/unlogin.webp',
    objectPosition: 'center center',
    hideCopy: true,
  },
  {
    id: 'banner-promos',
    badge: '',
    title: 'Promotions',
    background: 'linear-gradient(120deg, #2A143F 0%, #151920 100%)',
    desktopImage: '/images/banner/promos.webp',
    mobileImage: '/images/banner/mobile/promos.webp',
    objectPosition: 'center center',
    path: '/promotions',
    hideCopy: true,
  },
  {
    id: 'banner-buy',
    badge: '',
    title: 'Buy Coins',
    background: 'linear-gradient(120deg, #2A143F 0%, #151920 100%)',
    desktopImage: '/images/banner/buy.webp',
    mobileImage: '/images/banner/mobile/buy.webp',
    objectPosition: 'center center',
    path: '/recharge',
    hideCopy: true,
  },
  {
    id: 'banner-slots',
    badge: '',
    title: 'Slots',
    background: 'linear-gradient(120deg, #2A143F 0%, #151920 100%)',
    desktopImage: '/images/banner/slots.webp',
    mobileImage: '/images/banner/mobile/slots.webp',
    objectPosition: 'center center',
    path: getGameTagPagePath('SLOT'),
    hideCopy: true,
  },
]

const hasFeaturedPurchaseOffers = computed(() => (
  (shopInfo.value?.offers ?? []).some(offer => offer.kind === 'featured')
))
const visibleMainBanners = computed(() => mainBanners.filter((banner) => {
  if (banner.action === 'signup') return !isLoggedIn.value
  if (banner.id === 'banner-buy') return hasFeaturedPurchaseOffers.value
  return true
}))
const currentMainBanner = computed(() => visibleMainBanners.value[mainBannerIndex.value] ?? visibleMainBanners.value[0])
const isCurrentMainBannerInteractive = computed(() => {
  const banner = currentMainBanner.value
  if (!banner) return false
  if (banner.action === 'signup') return !isLoggedIn.value
  return Boolean(banner.path)
})
const mainBannerTransitionName = computed(() => mainBannerDirection.value === 'next' ? 'slide-next' : 'slide-prev')

const featuredDealBackgrounds = ['/images/deals-2.webp', '/images/deals-1.webp'] as const
const commonDealBackground = '/images/deals-common.webp'

function getDealNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    return Number.isFinite(parsed) ? parsed : null
  }

  return null
}

function formatDealCompactAmount(value: unknown) {
  const parsed = getDealNumber(value)

  if (parsed === null) return typeof value === 'string' ? value : '0'
  if (Math.abs(parsed) < 1000) {
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(parsed)
  }
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(parsed / 1000)}K`
}

function formatDealFullAmount(value: unknown) {
  const parsed = getDealNumber(value)

  if (parsed === null) return typeof value === 'string' ? value : '0'
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(parsed)
}

function getDealRewardTotal(rewards: { num?: number | string; type?: number | string }[] | undefined, type: number) {
  let total = 0
  let hasMatchedReward = false

  for (const reward of rewards ?? []) {
    if (getDealNumber(reward.type) !== type) continue

    const amount = getDealNumber(reward.num)
    if (amount === null) continue

    total += amount
    hasMatchedReward = true
  }

  return hasMatchedReward ? total : null
}

function getDealProductRewardTotal(
  product: NonNullable<typeof shopInfo.value>['products'][number] | undefined,
  type: number,
  fallback: string,
) {
  if (!product) return fallback

  const baseAmount = getDealRewardTotal(product.rewards, type)
  const extraAmount = product.extra_reward_available === true
    ? getDealRewardTotal(product.extra_rewards, type)
    : null

  return baseAmount !== null || extraAmount !== null
    ? (baseAmount ?? 0) + (extraAmount ?? 0)
    : fallback
}

function formatDealDiscountPercent(value: number) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: value >= 100 ? 0 : 1,
  }).format(value)
}

function getDealDiscountLabel(product: NonNullable<typeof shopInfo.value>['products'][number] | undefined) {
  if (!product || product.extra_reward_available !== true) return ''

  const price = getDealNumber(product.price)
  const scTotal = getDealNumber(getDealProductRewardTotal(product, REWARD_TYPE.SC, ''))
  if (!price || price <= 0 || scTotal === null || scTotal <= price) return ''

  const discountPercent = ((scTotal - price) / price) * 100
  return Number.isFinite(discountPercent) && discountPercent > 0
    ? `${formatDealDiscountPercent(discountPercent)}% off`
    : ''
}

const dealTickets = computed(() => {
  const offers = shopInfo.value?.offers ?? []
  const productsById = new Map(
    (shopInfo.value?.products ?? [])
      .map(product => [getDealNumber(product.id), product] as const)
      .filter((item): item is readonly [number, NonNullable<typeof shopInfo.value>['products'][number]] => item[0] !== null),
  )
  const sortedOffers = [
    ...offers.filter(offer => offer.kind === 'featured'),
    ...offers.filter(offer => offer.kind !== 'featured'),
  ]
  let featuredIndex = 0

  return sortedOffers.map((offer) => {
    const active = offer.kind === 'featured'
    const background = active
      ? featuredDealBackgrounds[Math.min(featuredIndex++, featuredDealBackgrounds.length - 1)]
      : commonDealBackground
    const product = offer.sourceOrderId ? productsById.get(offer.sourceOrderId) : undefined
    return {
      id: offer.id,
      active,
      background,
      gcAmount: formatDealCompactAmount(getDealProductRewardTotal(product, REWARD_TYPE.GC, offer.gcAmount)),
      price: offer.price,
      scAmount: formatDealCompactAmount(getDealProductRewardTotal(product, REWARD_TYPE.SC, offer.scAmount)),
      sourceOrderId: offer.sourceOrderId,
      title: active
        ? [
            offer.featuredBadge || offer.promoLabel || 'BEST DEAL',
            getDealDiscountLabel(product),
      ].filter(Boolean).join(' · ')
        : '',
      vipLabel: offer.title,
      vipTag: active ? 'ONLY ONCE' : '',
    }
  })
})
const dealsPanelTitle = computed(() => dealTickets.value.some(deal => deal.active) ? 'BEST DEALS TODAY' : 'COIN STORE')

const quickBuyOffers = computed(() => {
  const offers = shopInfo.value?.offers ?? []
  return [
    ...offers.filter(offer => offer.kind === 'featured'),
    ...offers.filter(offer => offer.kind !== 'featured'),
  ]
})
const quickBuyOfferPrices = computed(() => quickBuyOffers.value
  .map(offer => getQuickBuyPriceNumber(offer.rawPrice ?? offer.price))
  .filter((price): price is number => price !== null)
  .sort((a, b) => a - b))

function quickBuyCardClass(offer: { kind?: string; price?: number | string; promoLabel?: string; rawPrice?: number | string }, index: number) {
  if (!hasQuickBuyPromoVisual(offer)) {
    return [
      'quick-buy-card--standard',
      getQuickBuyCoinTier(offer) === 'medium' ? 'quick-buy-card--coin-medium' : '',
      getQuickBuyCoinTier(offer) === 'high' ? 'quick-buy-card--coin-high' : '',
    ].filter(Boolean).join(' ')
  }

  return index === 0
    ? 'quick-buy-card--featured-orange'
    : 'quick-buy-card--featured-purple'
}

function isQuickBuyPercentPromoLabel(label?: string) {
  return Boolean(label?.includes('%'))
}

function getQuickBuyPromoMainLabel(label?: string) {
  if (!label) return ''
  return isQuickBuyPercentPromoLabel(label) ? label.split('%')[0] : label
}

function getQuickBuyProduct(offer: { sourceOrderId?: number }) {
  if (!offer.sourceOrderId) return undefined
  return shopInfo.value?.products.find(product => getDealNumber(product.id) === offer.sourceOrderId)
}

function getQuickBuyGcAmount(offer: { gcAmount: string; sourceOrderId?: number }) {
  return formatDealFullAmount(getDealProductRewardTotal(
    getQuickBuyProduct(offer),
    REWARD_TYPE.GC,
    offer.gcAmount,
  ))
}

function getQuickBuyScAmount(offer: { scAmount: string; sourceOrderId?: number }) {
  return formatDealCompactAmount(getDealProductRewardTotal(
    getQuickBuyProduct(offer),
    REWARD_TYPE.SC,
    offer.scAmount,
  ))
}

function getQuickBuyDiscountLabel(offer: { sourceOrderId?: number }) {
  return getDealDiscountLabel(getQuickBuyProduct(offer))
}

function getQuickBuyDiscountMainLabel(offer: { sourceOrderId?: number }) {
  const label = getQuickBuyDiscountLabel(offer)
  if (!label) return ''

  return label.split('%')[0]?.trim() || label
}

function hasQuickBuyPromoVisual(offer: { kind?: string; promoLabel?: string }) {
  return offer.kind === 'featured' || Boolean(offer.promoLabel)
}

function getQuickBuyHeroImage(offer: { kind?: string; promoLabel?: string }) {
  return hasQuickBuyPromoVisual(offer)
    ? '/images/purchase/card.webp'
    : getQuickBuyCoinImage(offer)
}

function getQuickBuyPriceNumber(value?: number | string) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null

  const parsed = Number(value.replace(/[$,\s]/g, ''))
  return Number.isFinite(parsed) ? parsed : null
}

function getQuickBuyCoinImage(_offer?: unknown) {
  return '/images/purchase/purchase-coin-1.webp'
}

function getQuickBuyCoinTier(offer: { price?: number | string; rawPrice?: number | string }) {
  const price = getQuickBuyPriceNumber(offer.rawPrice ?? offer.price)
  const prices = quickBuyOfferPrices.value
  if (price === null || prices.length <= 1) return 'medium'

  const fallbackPrice = price
  const lowThreshold = prices[Math.floor((prices.length - 1) / 3)] ?? fallbackPrice
  const highThreshold = prices[Math.floor(((prices.length - 1) * 2) / 3)] ?? fallbackPrice

  if (price <= lowThreshold) return 'low'
  if (price <= highThreshold) return 'medium'
  return 'high'
}

function isQuickBuyOfferBuying(sourceOrderId?: number) {
  return isCreatingPaymentOrder(PAYMENT_ORDER_SOURCE.SHOP, sourceOrderId)
}

function getQuickBuyPaymentAmount(sourceOrderId?: number) {
  return quickBuyOffers.value.find(offer => offer.sourceOrderId === sourceOrderId)?.rawPrice
}

async function buyDealTicket(sourceOrderId?: number) {
  await buyQuickBuyOffer(sourceOrderId)
}

async function buyQuickBuyOffer(sourceOrderId?: number) {
  if (isQuickBuyOfferBuying(sourceOrderId)) return

  if (!isLoggedIn.value) {
    openAuthModal('register')
    return
  }

  if (!sourceOrderId) {
    toast('This coin package is unavailable right now.', 'error')
    return
  }

  pendingQuickBuyOrder.value = {
    orderSource: PAYMENT_ORDER_SOURCE.SHOP,
    sourceOrderId,
  }

  void refreshPaymentMethods({ amount: getQuickBuyPaymentAmount(sourceOrderId), currency: 'USD' }).catch(error => {
    toast(error instanceof Error ? error.message : 'Unable to load payment methods.', 'error')
  })
}

function closeQuickBuyPaymentMethodModal() {
  if (isQuickBuyPaymentRedirecting.value) return
  if (paymentMethodsPending.value) return
  if (pendingQuickBuyOrder.value && isQuickBuyOfferBuying(pendingQuickBuyOrder.value.sourceOrderId)) return
  pendingQuickBuyOrder.value = null
}

async function selectQuickBuyPaymentMethod(method: PaymentMethodItem) {
  if (isQuickBuyPaymentRedirecting.value) return
  if (paymentMethodsPending.value) return
  if (!pendingQuickBuyOrder.value) return

  const order = pendingQuickBuyOrder.value
  const paymentTab = openPendingExternalTab({ mobileOnly: true })

  try {
    const paymentLink = await createPaymentOrder({
      order_source: order.orderSource,
      payment_method: method.method,
      source_order_id: order.sourceOrderId,
    })

    pendingQuickBuyOrder.value = null
    isQuickBuyPaymentRedirecting.value = true
    await nextTick()
    if (!redirectPendingExternalTab(paymentTab, paymentLink)) {
      isQuickBuyPaymentRedirecting.value = false
      toast('Payment page was closed before it opened. Please try again.', 'info')
    }
  } catch (error) {
    paymentTab && paymentTab.close()
    isQuickBuyPaymentRedirecting.value = false
    toast(error instanceof Error ? error.message : 'Unable to open payment page.', 'error')
  }
}

type PromoShowcaseItem = {
  id: string
  image: string
  title: string
  subtitle: string
  cta: string
  action: 'checkin' | 'promotion' | 'install' | 'promotions'
  countdown?: string
  countdownTone?: 'ready' | 'ending'
  path?: string
  slug?: string
}

const promoShowcaseItems: PromoShowcaseItem[] = [
  {
    action: 'checkin',
    id: 'promo-daily-check-in',
    image: '/images/activity_banner/check_in.webp',
    title: 'Daily Check-In',
    subtitle: 'Open&Collect Daily',
    cta: 'CHECK IN',
  },
  {
    action: 'promotion',
    id: 'promo-new-player-gift',
    image: '/images/activity_banner/new_player_gift.webp',
    slug: 'new-player-gift',
    title: 'New Player Gift',
    subtitle: 'Pick&Start Strong',
    cta: 'GET GIFT',
  },
  {
    action: 'promotion',
    id: 'promo-savings-safari',
    image: '/images/activity_banner/savings_safari.webp',
    slug: 'savings-safari',
    title: 'Savings Safari',
    subtitle: 'Track&Collect Value',
    cta: 'EXPLORE',
  },
  {
    action: 'promotion',
    id: 'promo-treasure-vault',
    image: '/images/activity_banner/treasure_vault.webp',
    slug: 'treasure-vault',
    title: 'SC Treasure Vault',
    subtitle: 'Open&Unlock Rebates',
    cta: 'OPEN',
  },
  {
    action: 'promotion',
    id: 'promo-fortune-day-by-day',
    image: '/images/activity_banner/fortune_day_by_day.webp',
    slug: 'fortune-day-by-day',
    title: 'Fortune Day By Day',
    subtitle: 'Login&Collect Daily',
    cta: 'OPEN',
  },
  {
    action: 'promotion',
    id: 'promo-bonus-ladder',
    image: '/images/activity_banner/bonus_ladder.webp',
    slug: 'bonus-ladder',
    title: 'Bonus Ladder',
    subtitle: 'Claim & Climb',
    cta: 'OPEN',
  },
  {
    action: 'promotion',
    id: 'promo-carnival-of-rewards',
    image: '/images/activity_banner/carnival_of_rewards.webp',
    slug: 'carnival-of-rewards',
    title: 'Carnival of Rewards',
    subtitle: 'Progress, Spin & Win',
    cta: 'SPIN',
  },
  {
    action: 'install',
    id: 'promo-install',
    image: '/images/activity_banner/install_banner.webp',
    title: 'Install Rewards',
    subtitle: 'Download To Get Free SC',
    cta: 'INSTALL',
  },
  {
    action: 'promotions',
    id: 'promo-all-promos',
    image: '/images/activity_banner/all_promos_banner.webp',
    title: 'More Promotions\nFor You',
    subtitle: '',
    cta: 'SEE ALL',
    path: '/promotions',
  },
]


const promoShowcaseMobileIcons: Record<string, string> = {
  'promo-daily-check-in': '/images/activity_banner/mobile/check_in.webp',
  'promo-new-player-gift': '/images/activity_banner/mobile/new_player_gift.webp',
  'promo-savings-safari': '/images/activity_banner/mobile/savings_safari.webp',
  'promo-treasure-vault': '/images/activity_banner/mobile/treasure_vault.webp',
  'promo-fortune-day-by-day': '/images/activity_banner/mobile/fortune_day_by_day.webp',
  'promo-bonus-ladder': '/images/activity_banner/mobile/bonus_ladder.webp',
  'promo-carnival-of-rewards': '/images/activity_banner/mobile/carnival_of_rewards.webp',
  'promo-install': '/images/activity_banner/mobile/download.webp',
  'promo-all-promos': '/images/activity_banner/mobile/more_promotions.webp',
}


function getPromoShowcaseMobileIcon(item: PromoShowcaseItem) {
  return promoShowcaseMobileIcons[item.id] || item.image
}

function getPromoShowcaseMobileStatus(item: PromoShowcaseItem) {
  if (item.countdown) return item.countdown
  if (item.id === 'promo-install') return 'install'
  if (item.id === 'promo-all-promos') return 'view all'
  return 'join now'
}
const ACTIVITY_READY_LABEL = 'ready'

const savingsBannerProgress = computed(() => {
  const source = getPromotionBuyModalBySlug('savings-safari')
  if (!source || !isLoggedIn.value || !activityInfo.value) return null
  const modal = buildHomePromotionModalFromState(source)
  return modal?.kind === 'savings-safari'
    ? { text: modal.progressText, percent: modal.progressPercent, canBuy: modal.canBuy === true }
    : null
})

const carnivalBannerProgress = computed(() => {
  const source = getPromotionBuyModalBySlug('carnival-of-rewards')
  const activity = isLoggedIn.value
    ? activityInfo.value?.carnival.find(item => item.open && (source?.id ? item.activityId === source.id : true))
    : undefined
  const nodes = activity?.nodes.slice().sort((a, b) => a.processId - b.processId) ?? []
  let previousTotal = 0
  return Array.from({ length: 7 }, (_, index) => {
    const node = nodes[index]
    if (!activity || !node) return 0
    const target = Math.max(0, node.rawProcess)
    const progress = Math.max(0, activity.rawProgress) - previousTotal
    previousTotal += target
    return target > 0 ? Math.min(100, Math.max(0, progress / target * 100)) : progress > 0 ? 100 : 0
  })
})

function getBannerActionLabel(item: PromoShowcaseItem): string {
  if (item.action === 'promotions') return 'View All'
  if (item.action === 'install') return isPwaInstalled.value ? '' : 'Get App'
  if (!isLoggedIn.value || !activityInfo.value) return ''
  if (item.slug === 'savings-safari') return savingsBannerProgress.value?.canBuy ? 'Unlock' : ''
  if (item.slug === 'new-player-gift') {
    const source = getPromotionBuyModalBySlug(item.slug)
    const activity = activityInfo.value.chooseOneFromThree.find(activity => activity.activityId === source?.id && activity.open)
    return activity && !activity.purchasedProductId && activity.products.length ? 'Pick a Gift' : ''
  }
  if (item.countdownTone !== 'ready') return ''
  if (item.action === 'checkin') return 'Check In'
  if (item.slug === 'carnival-of-rewards') {
    const source = getPromotionBuyModalBySlug(item.slug)
    const activity = activityInfo.value.carnival.find(activity => activity.open && activity.activityId === source?.id)
    return activity && (activity.normalSpinRemaining > 0 || activity.premiumSpins.length > 0) ? 'Spin Now' : 'Claim'
  }
  return 'Claim'
}

function formatActivityCountdown(targetTime: number) {
  if (!Number.isFinite(targetTime) || targetTime <= activityCountdownNow.value) return ''

  const totalSeconds = Math.ceil((targetTime - activityCountdownNow.value) / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const padTime = (value: number) => String(value).padStart(2, '0')

  const parts = [`${padTime(seconds)}S`]
  if (minutes > 0 || hours > 0 || days > 0) parts.unshift(`${padTime(minutes)}M`)
  if (hours > 0 || days > 0) parts.unshift(`${padTime(hours)}H`)
  if (days > 0) parts.unshift(`${padTime(days)}D`)
  return parts.join(':')
}

function getNextCheckinCountdownLabel() {
  if (!isLoggedIn.value) return ''
  if (!checkinCountdownTargetAt.value) return ACTIVITY_READY_LABEL
  return formatActivityCountdown(checkinCountdownTargetAt.value)
}

function getNewPlayerGiftCountdownLabel() {
  if (!isLoggedIn.value) return ''
  return formatActivityCountdown(newPlayerGiftCountdownTargetAt.value)
}

function getTreasureVaultClaimableLabel() {
  if (!isLoggedIn.value) return ''

  const modal = getPromotionBuyModalBySlug('treasure-vault')
  const activityId = typeof modal?.id === 'number' ? modal.id : undefined
  const rechargeRebates = activityInfo.value?.rechargeRebate.filter(item => item.open) ?? []
  const treasureVault = activityId
    ? rechargeRebates.find(item => item.activityId === activityId)
    : rechargeRebates.find(item => item.claimableRebate > 0)
  const claimableRebate = treasureVault?.claimableRebate ?? 0

  if (!Number.isFinite(claimableRebate) || claimableRebate <= 0) return ''
  return ACTIVITY_READY_LABEL
}

function getFortuneDayByDayStatusLabel() {
  if (!isLoggedIn.value) return ''

  const modal = getPromotionBuyModalBySlug('fortune-day-by-day')
  const activityId = typeof modal?.id === 'number' ? modal.id : undefined
  const dailyFortunes = activityInfo.value?.dailyFortune.filter(item => item.open) ?? []
  const fortune = activityId
    ? dailyFortunes.find(item => item.activityId === activityId)
    : dailyFortunes[0]
  if (!fortune) return ''

  const loginDays = Math.max(0, Math.trunc(fortune.loginDays || 0))
  const canClaim = fortune.claimedBasicDay < loginDays
    || (fortune.premiumOpened && fortune.claimedPremiumDay < loginDays)
    || (fortune.ultimateOpened && fortune.claimedUltimateDay < loginDays)

  if (canClaim) return ACTIVITY_READY_LABEL
  if (fortuneCountdownTargetAt.value > 0) return formatActivityCountdown(fortuneCountdownTargetAt.value)
  return ''
}

function getBonusLadderStatusLabel() {
  if (!isLoggedIn.value) return ''

  const modal = getPromotionBuyModalBySlug('bonus-ladder')
  const activityId = typeof modal?.id === 'number' ? modal.id : undefined
  const ladders = activityInfo.value?.bonusLadder.filter(item => item.open) ?? []
  const ladder = activityId
    ? ladders.find(item => item.activityId === activityId)
    : ladders[0]
  if (!ladder) return ''

  if (ladder.nodes.some(node => node.claimable && !node.claimed)) return ACTIVITY_READY_LABEL

  const targetAt = ladder.endAt > 0
    ? ladder.endAt * 1000
    : activityInfoSyncedAt.value + Math.max(0, ladder.remainingSeconds) * 1000
  return formatActivityCountdown(targetAt)
}

function getCarnivalStatusLabel() {
  if (!isLoggedIn.value) return ''

  const modal = getPromotionBuyModalBySlug('carnival-of-rewards')
  const activityId = typeof modal?.id === 'number' ? modal.id : undefined
  const carnival = activityId
    ? activityInfo.value?.carnival.find(item => item.activityId === activityId && item.open)
    : activityInfo.value?.carnival.find(item => item.open)
  if (!carnival) return ''

  const hasReadyReward = carnival.normalSpinRemaining > 0
    || carnival.premiumSpins.length > 0
    || carnival.nodes.some(node => node.claimable && !node.claimed)
  if (hasReadyReward) return ACTIVITY_READY_LABEL

  const targetAt = carnival.endAt > 0
    ? carnival.endAt * 1000
    : activityInfoSyncedAt.value + Math.max(0, carnival.remainingSeconds) * 1000
  return formatActivityCountdown(targetAt)
}

const promoShowcaseItemsWithCountdown = computed<PromoShowcaseItem[]>(() => promoShowcaseItems.map(item => {
  if (item.action === 'install' && !hasMounted.value) {
    return item
  }

  if (item.action === 'install' && isPwaInstalled.value) {
    return { ...item, image: '/images/activity_banner/install_banner.webp', subtitle: 'Tap In&Play Faster' }
  }

  if (item.action === 'install' && !hasClaimedInstallReward.value) {
    return { ...item, image: '/images/activity_banner/install_gift_banner.webp' }
  }

  if (item.action === 'checkin') {
    const countdown = getNextCheckinCountdownLabel()
    return {
      ...item,
      countdown,
      countdownTone: countdown === ACTIVITY_READY_LABEL ? 'ready' : 'ending',
    }
  }

  if (item.slug === 'new-player-gift') {
    return { ...item, countdown: getNewPlayerGiftCountdownLabel(), countdownTone: 'ending' }
  }

  if (item.slug === 'treasure-vault') {
    return { ...item, countdown: getTreasureVaultClaimableLabel(), countdownTone: 'ready' }
  }

  if (item.slug === 'fortune-day-by-day') {
    const countdown = getFortuneDayByDayStatusLabel()
    return {
      ...item,
      countdown,
      countdownTone: countdown === ACTIVITY_READY_LABEL ? 'ready' : 'ending',
    }
  }

  if (item.slug === 'bonus-ladder') {
    const countdown = getBonusLadderStatusLabel()
    return { ...item, countdown, countdownTone: countdown === ACTIVITY_READY_LABEL ? 'ready' : 'ending' }
  }

  if (item.slug === 'carnival-of-rewards') {
    const countdown = getCarnivalStatusLabel()
    return { ...item, countdown, countdownTone: countdown === ACTIVITY_READY_LABEL ? 'ready' : 'ending' }
  }

  return item
}))
const visiblePromoShowcaseItems = computed(() => (
  hasMounted.value
    ? promoShowcaseItemsWithCountdown.value.filter(item => isPromotionShowcaseItemVisible(item, activityCountdownNow.value))
    : promoShowcaseItemsWithCountdown.value
))

const desktopPromoShowcaseOrder = [
  'promo-daily-check-in',
  'promo-treasure-vault',
  'promo-new-player-gift',
  'promo-savings-safari',
  'promo-fortune-day-by-day',
  'promo-bonus-ladder',
  'promo-carnival-of-rewards',
  'promo-install',
  'promo-all-promos',
]
const desktopPromoShowcaseItems = computed(() => {
  const order = new Map(desktopPromoShowcaseOrder.map((id, index) => [id, index]))
  return [...visiblePromoShowcaseItems.value].sort((a, b) => (
    (order.get(a.id) ?? desktopPromoShowcaseOrder.length)
    - (order.get(b.id) ?? desktopPromoShowcaseOrder.length)
  ))
})

const hasMobilePromoLoop = computed(() => visiblePromoShowcaseItems.value.length > 2)
const mobilePromoMaxIndex = computed(() => hasMobilePromoLoop.value ? visiblePromoShowcaseItems.value.length - 1 : 0)
const renderedMobilePromoItems = computed(() => {
  const items = visiblePromoShowcaseItems.value
  if (!hasMobilePromoLoop.value) return items

  return [
    ...items,
    ...items,
    ...items,
  ]
})

function getMobilePromoStep() {
  const track = mobilePromoTrackRef.value
  if (!track) return 0

  const firstItem = track.children[0] as HTMLElement | undefined
  const secondItem = track.children[1] as HTMLElement | undefined
  if (firstItem && secondItem) return secondItem.getBoundingClientRect().left - firstItem.getBoundingClientRect().left

  return firstItem?.offsetWidth ?? 0
}

function getMobilePromoPhysicalOffset(index: number) {
  const track = mobilePromoTrackRef.value
  if (!track) return index * getMobilePromoStep()
  const item = track.children[index] as HTMLElement | undefined
  const firstItem = track.children[0] as HTMLElement | undefined
  // scrollLeft is relative to the scroll content, not the card's offsetParent.
  return item && firstItem
    ? item.getBoundingClientRect().left - firstItem.getBoundingClientRect().left
    : index * getMobilePromoStep()
}

function getNearestMobilePromoPhysicalIndex(scrollLeft: number) {
  const track = mobilePromoTrackRef.value
  if (!track?.children.length) return 0

  let nearestIndex = 0
  let nearestDistance = Number.POSITIVE_INFINITY
  const firstLeft = (track.children[0] as HTMLElement).getBoundingClientRect().left
  Array.from(track.children).forEach((element, index) => {
    const distance = Math.abs((element.getBoundingClientRect().left - firstLeft) - scrollLeft)
    if (distance >= nearestDistance) return
    nearestIndex = index
    nearestDistance = distance
  })
  return nearestIndex
}

function getMobilePromoLoopOffset() {
  return hasMobilePromoLoop.value ? visiblePromoShowcaseItems.value.length : 0
}

function scrollMobilePromoPhysicalTo(index: number, behavior: ScrollBehavior = 'smooth') {
  const track = mobilePromoTrackRef.value
  if (!track) return
  const targetLeft = getMobilePromoPhysicalOffset(index)

  if (behavior === 'auto') {
    if (mobilePromoSnapRestoreFrame !== null) {
      window.cancelAnimationFrame(mobilePromoSnapRestoreFrame)
    }
    track.style.scrollSnapType = 'none'
    track.scrollLeft = targetLeft
    mobilePromoSnapRestoreFrame = window.requestAnimationFrame(() => {
      mobilePromoSnapRestoreFrame = null
      if (mobilePromoTrackRef.value === track) track.style.scrollSnapType = ''
    })
    return
  }

  track.scrollTo({ behavior, left: targetLeft })
}

function scrollMobilePromoTo(index: number, behavior: ScrollBehavior = 'smooth') {
  if (!mobilePromoTrackRef.value) return

  const targetIndex = Math.max(0, Math.min(index, mobilePromoMaxIndex.value))
  mobilePromoPageIndex.value = targetIndex
  scrollMobilePromoPhysicalTo(getMobilePromoLoopOffset() + targetIndex, behavior)
}

function normalizeMobilePromoLoopPosition() {
  mobilePromoScrollSettleTimer = null
  const track = mobilePromoTrackRef.value
  const itemCount = visiblePromoShowcaseItems.value.length
  const step = getMobilePromoStep()
  if (!track || !hasMobilePromoLoop.value || itemCount <= 0 || step <= 0) return

  const loopOffset = getMobilePromoLoopOffset()
  const physicalIndex = getNearestMobilePromoPhysicalIndex(track.scrollLeft)
  let normalizedPhysicalIndex = physicalIndex

  if (physicalIndex < loopOffset) {
    normalizedPhysicalIndex = physicalIndex + itemCount
  } else if (physicalIndex >= loopOffset + itemCount) {
    normalizedPhysicalIndex = physicalIndex - itemCount
  }

  if (normalizedPhysicalIndex !== physicalIndex
    || Math.abs(track.scrollLeft - getMobilePromoPhysicalOffset(normalizedPhysicalIndex)) > 0.5) {
    scrollMobilePromoPhysicalTo(normalizedPhysicalIndex, 'auto')
  }
}

function syncMobilePromoScrollIndex() {
  mobilePromoScrollFrame = null
  const track = mobilePromoTrackRef.value
  const step = getMobilePromoStep()
  if (!track || step <= 0) return

  const itemCount = visiblePromoShowcaseItems.value.length
  if (!hasMobilePromoLoop.value || itemCount <= 0) {
    mobilePromoPageIndex.value = 0
    return
  }

  const physicalIndex = getNearestMobilePromoPhysicalIndex(track.scrollLeft)
  mobilePromoPageIndex.value = ((physicalIndex - getMobilePromoLoopOffset()) % itemCount + itemCount) % itemCount
}

function handleMobilePromoScroll() {
  if (mobilePromoScrollFrame === null) {
    mobilePromoScrollFrame = window.requestAnimationFrame(syncMobilePromoScrollIndex)
  }

  if (mobilePromoTouchActive) return
  if (mobilePromoScrollSettleTimer) window.clearTimeout(mobilePromoScrollSettleTimer)
  mobilePromoScrollSettleTimer = window.setTimeout(normalizeMobilePromoLoopPosition, 320)
}

function handleMobilePromoScrollEnd() {
  if (mobilePromoTouchActive) return
  if (mobilePromoScrollSettleTimer) window.clearTimeout(mobilePromoScrollSettleTimer)
  normalizeMobilePromoLoopPosition()
}

function handleMobilePromoTouchStart(event: TouchEvent) {
  const track = mobilePromoTrackRef.value
  if (event.touches.length !== 1 || !track) return
  if (mobilePromoScrollSettleTimer) window.clearTimeout(mobilePromoScrollSettleTimer)
  normalizeMobilePromoLoopPosition()
  track.scrollTo({ left: track.scrollLeft, behavior: 'instant' as ScrollBehavior })
  mobilePromoTouchActive = true
  const touch = event.touches[0]!
  mobilePromoGesture = { x: touch.clientX, y: touch.clientY, left: track.scrollLeft, lastX: touch.clientX, time: performance.now(), velocity: 0, axis: '' }
  if (mobilePromoScrollSettleTimer) {
    window.clearTimeout(mobilePromoScrollSettleTimer)
    mobilePromoScrollSettleTimer = null
  }
  stopMobilePromoAutoplay()
}

function handleMobilePromoTouchMove(event: TouchEvent) {
  const touch = event.touches[0]
  const gesture = mobilePromoGesture
  const track = mobilePromoTrackRef.value
  if (!touch || !gesture || !track) return
  if (event.touches.length !== 1) { handleMobilePromoTouchEnd(event); return }
  const dx = touch.clientX - gesture.x
  const dy = touch.clientY - gesture.y
  if (!gesture.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= 10) {
    gesture.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
  }
  if (gesture.axis !== 'x') return
  if (event.cancelable) event.preventDefault()
  const now = performance.now()
  const elapsed = now - gesture.time
  if (elapsed > 0) gesture.velocity = (gesture.lastX - touch.clientX) / elapsed
  gesture.time = now
  gesture.lastX = touch.clientX
  track.scrollLeft = gesture.left - dx * 0.75
  mobilePromoSuppressClickUntil = Date.now() + 400
}

function handleMobilePromoTouchEnd(event?: TouchEvent) {
  const gesture = mobilePromoGesture
  mobilePromoGesture = null
  mobilePromoTouchActive = false
  const track = mobilePromoTrackRef.value
  if (gesture?.axis === 'x' && track) {
    const velocity = event?.type === 'touchend' && performance.now() - gesture.time < 100 ? gesture.velocity : 0
    const step = getMobilePromoStep()
    const momentum = Math.max(-step, Math.min(step, velocity * 75))
    scrollMobilePromoPhysicalTo(getNearestMobilePromoPhysicalIndex(track.scrollLeft + momentum))
  }
  if (mobilePromoSuppressClickUntil > Date.now()) mobilePromoSuppressClickUntil = Date.now() + 400
  if (mobilePromoScrollSettleTimer) window.clearTimeout(mobilePromoScrollSettleTimer)
  mobilePromoScrollSettleTimer = window.setTimeout(normalizeMobilePromoLoopPosition, 420)
  restartMobilePromoAutoplay()
}

function handleMobilePromoClick(event: MouseEvent, item: PromoShowcaseItem) {
  if (Date.now() < mobilePromoSuppressClickUntil) {
    event.preventDefault()
    return
  }
  void handlePromoShowcaseClick(item)
}

function nextBanner() {
  if (visibleMainBanners.value.length <= 1) return
  mainBannerDirection.value = 'next'
  mainBannerIndex.value = (mainBannerIndex.value + 1) % visibleMainBanners.value.length
}

function prevBanner() {
  if (visibleMainBanners.value.length <= 1) return
  mainBannerDirection.value = 'prev'
  mainBannerIndex.value = (mainBannerIndex.value - 1 + visibleMainBanners.value.length) % visibleMainBanners.value.length
}

function restartMainAutoplay() {
  stopMainAutoplay()
  startMainAutoplay()
}

function nextMobilePromoPage() {
  if (mobilePromoMaxIndex.value <= 0) return
  const isLastPage = mobilePromoPageIndex.value >= mobilePromoMaxIndex.value
  if (isLastPage) {
    mobilePromoPageIndex.value = 0
    scrollMobilePromoPhysicalTo(getMobilePromoLoopOffset() + visiblePromoShowcaseItems.value.length, 'smooth')
    return
  }

  scrollMobilePromoTo(mobilePromoPageIndex.value + 1)
}

function prevMobilePromoPage() {
  if (mobilePromoMaxIndex.value <= 0) return
  const isFirstPage = mobilePromoPageIndex.value <= 0
  if (isFirstPage) {
    mobilePromoPageIndex.value = mobilePromoMaxIndex.value
    scrollMobilePromoPhysicalTo(getMobilePromoLoopOffset() - 1, 'smooth')
    return
  }

  scrollMobilePromoTo(mobilePromoPageIndex.value - 1)
}

function goToMobilePromoPage(index: number) {
  if (index < 0 || index > mobilePromoMaxIndex.value) return
  scrollMobilePromoTo(index, 'auto')
  restartMobilePromoAutoplay()
}

function restartMobilePromoAutoplay() {
  stopMobilePromoAutoplay()
  startMobilePromoAutoplay()
}

function goToMainBanner(index: number) {
  if (index < 0 || index >= visibleMainBanners.value.length) return
  const lastIndex = visibleMainBanners.value.length - 1
  mainBannerDirection.value = (
    (mainBannerIndex.value === lastIndex && index === 0)
    || index > mainBannerIndex.value
  ) ? 'next' : 'prev'
  mainBannerIndex.value = index
  restartMainAutoplay()
}

function setBannerGestureStart(x: number, y: number) {
  bannerGestureStartX = x
  bannerGestureStartY = y
  bannerClickSuppressed = false
}

function finishBannerGesture(x: number, y: number) {
  if (bannerGestureStartX === null || bannerGestureStartY === null) return

  const deltaX = x - bannerGestureStartX
  const deltaY = y - bannerGestureStartY
  bannerGestureStartX = null
  bannerGestureStartY = null

  if (Math.abs(deltaX) < 48 || Math.abs(deltaX) <= Math.abs(deltaY)) return

  bannerClickSuppressed = true

  if (deltaX < 0) {
    nextBanner()
    restartMainAutoplay()
    return
  }

  prevBanner()
  restartMainAutoplay()
}

function handleBannerTouchStart(event: TouchEvent) {
  const touch = event.changedTouches[0]
  if (!touch) return
  setBannerGestureStart(touch.clientX, touch.clientY)
}

function handleBannerTouchEnd(event: TouchEvent) {
  const touch = event.changedTouches[0]
  if (!touch) return
  finishBannerGesture(touch.clientX, touch.clientY)
}

function handleBannerMouseDown(event: MouseEvent) {
  setBannerGestureStart(event.clientX, event.clientY)
}

function handleBannerMouseUp(event: MouseEvent) {
  finishBannerGesture(event.clientX, event.clientY)
}

async function handleMainBannerClick() {
  if (bannerClickSuppressed) {
    bannerClickSuppressed = false
    return
  }

  const banner = currentMainBanner.value
  if (banner?.action === 'signup') {
    if (isLoggedIn.value) return
    openAuthModal('register')
    return
  }

  const path = banner?.path
  if (!path) return

  await navigateTo(path)
}

function startMainAutoplay() {
  if (!shouldRunTopAutoplay() || visibleMainBanners.value.length <= 1) return
  stopMainAutoplay()
  mainAutoplay = setInterval(() => {
    nextBanner()
  }, 5000)
}

function startMobilePromoAutoplay() {
  if (!shouldRunMobilePromoAutoplay() || mobilePromoMaxIndex.value <= 0) return
  stopMobilePromoAutoplay()
  mobilePromoAutoplay = setInterval(() => {
    nextMobilePromoPage()
  }, 4200)
}

function stopMainAutoplay() {
  if (mainAutoplay) {
    clearInterval(mainAutoplay)
    mainAutoplay = null
  }
}

function stopMobilePromoAutoplay() {
  if (mobilePromoAutoplay) {
    clearInterval(mobilePromoAutoplay)
    mobilePromoAutoplay = null
  }
}

function tickActivityCountdown() {
  activityCountdownNow.value = Date.now()
  if (!isLoggedIn.value || activityCountdownNow.value < homeActivityCountdownRefreshRetryAt) return

  const dueTargets = getHomeActivityCountdownRefreshTargets().filter(target => (
    activityCountdownNow.value >= target.targetAt
    && !refreshedHomeActivityCountdownKeys.has(target.key)
  ))
  if (dueTargets.length) void refreshHomeActivityAfterCountdown(dueTargets)
}

function startActivityCountdownTimer() {
  if (activityCountdownTimer || !shouldRunActivityCountdownTimer()) return
  tickActivityCountdown()
  activityCountdownTimer = setInterval(tickActivityCountdown, 1000)
}

function stopActivityCountdownTimer() {
  if (!activityCountdownTimer) return
  clearInterval(activityCountdownTimer)
  activityCountdownTimer = null
}

function shouldRunTopAutoplay() {
  if (!import.meta.client || route.path !== '/' || !isPageVisible.value || isHomePinchZooming.value) return false
  return viewportWidth.value < 1001
    ? isMobileMainBannerVisible.value
    : isDesktopMainBannerVisible.value
}

function shouldRunActivityCountdownTimer() {
  return import.meta.client && route.path === '/' && isPageVisible.value && !document.hidden && !isHomePinchZooming.value
}

function shouldRunMobilePromoAutoplay() {
  return import.meta.client
    && route.path === '/'
    && isPageVisible.value
    && !isHomePinchZooming.value
    && viewportWidth.value < 1001
    && isMobilePromoVisible.value
}

function syncTopAutoplay() {
  if (shouldRunTopAutoplay()) {
    startMainAutoplay()
    return
  }

  stopMainAutoplay()
}

function syncMobilePromoAutoplay() {
  if (shouldRunMobilePromoAutoplay()) {
    startMobilePromoAutoplay()
    return
  }

  stopMobilePromoAutoplay()
}

function handlePageVisibilityChange() {
  if (!import.meta.client) return
  isPageVisible.value = !document.hidden
  if (isPageVisible.value && viewportWidth.value < 1001) {
  }
  syncTopAutoplay()
  syncMobilePromoAutoplay()
  if (shouldRunActivityCountdownTimer()) {
    startActivityCountdownTimer()
  } else {
    stopActivityCountdownTimer()
  }
}

function clearPaymentReturnHomePopupTimers() {
  paymentReturnHomePopupTimers.forEach(timer => window.clearTimeout(timer))
  paymentReturnHomePopupTimers = []
}

function handlePaymentReturnPlayerDataRefresh(event: Event) {
  if (!import.meta.client || document.hidden || route.path !== '/') return
  if (!authReady.value || !isLoggedIn.value) return

  const detail = event instanceof CustomEvent
    ? event.detail as PaymentReturnPlayerDataRefreshDetail | undefined
    : undefined

  if (detail?.userKey && detail.userKey !== authUserKey.value) return

  const delayMs = Math.max(0, detail?.claimablePopupDelayMs ?? 0)
  clearPaymentReturnHomePopupTimers()
  const timer = window.setTimeout(() => {
    paymentReturnHomePopupTimers = paymentReturnHomePopupTimers.filter(item => item !== timer)
    if (document.hidden || route.path !== '/') return
    if (!authReady.value || !isLoggedIn.value) return
    if (detail?.userKey && detail.userKey !== authUserKey.value) return

    void syncLoggedInHomePopups({
      force: true,
      replaceActivityInfo: true,
    })
  }, delayMs)
  paymentReturnHomePopupTimers.push(timer)
}

async function handleCheckinClaim(day: number) {
  const reward = checkinRewards.value[day]
  const rewardFlightOrigins = captureDailyCheckinRewardFlightOrigins(dailyCheckinRef.value, day)
  if (isCheckinFlightPreview.value) {
    applyCheckinSnapshotPatch({
      claimableDay: null,
      claimedDays: [1, 2, 3, 4, 5, 6, day],
      nextCheckinSeconds: 24 * 60 * 60,
      todayDay: day,
    })
    void playDailyCheckinRewardFlights(reward, rewardFlightOrigins, { day, provider: dailyCheckinRef.value })
    return
  }

  const checkedIn = await claimDay(day)
  if (!checkedIn) return

  void playDailyCheckinRewardFlights(reward, rewardFlightOrigins, { day, provider: dailyCheckinRef.value })
  const userKey = authUserKey.value
  void claimRewardBox({ animate: false, force: true, showOriginBase: false, silent: true, userKey }).catch(() => {})
}

async function handleCheckinMakeUp(day: number) {
  await makeUpDay(day)
}

async function goToRecharge() {
  await navigateTo('/recharge')
}

async function openPromoShowcaseCheckin() {
  if (!isLoggedIn.value) {
    openAuthModal('register')
    return
  }

  const requestId = ++promoShowcaseCheckinRequestId
  isHomeCheckinOpening.value = true
  activeHomePopupUserKey.value = authUserKey.value
  const spineReadyPromise = preloadDailyCheckinSpineForOpen().catch(() => false)
  const snapshotPromise = syncDailyCheckinSnapshot()
  let initialOpenPromise: Promise<boolean> | null = null
  if (currentCycleSignInActivityId.value) {
    promoShowcaseCheckinOpenedRequestId = requestId
    initialOpenPromise = openHomeCheckinAfterSpineReady({
      shouldOpen: () => requestId === promoShowcaseCheckinRequestId,
      spineReadyPromise,
    })
  }

  void snapshotPromise.then((result) => {
    if (requestId !== promoShowcaseCheckinRequestId) return

    const activityId = result?.activityId || null
    if (!activityId || !isCycleSignInRuntimeOpen({ activityId, activityInfoState: result?.info, displayConfigs: result?.displayConfigs })) {
      currentCycleSignInActivityId.value = null
      activeHomeCheckin.value = false
      showCheckin.value = false
      toast('Daily check-in is unavailable right now.', 'info')
      return
    }

    currentCycleSignInActivityId.value = activityId
    if (result?.checkinSnapshot) applyCheckinSnapshotPatch(result.checkinSnapshot)
    if (!showCheckin.value && promoShowcaseCheckinOpenedRequestId !== requestId) {
      promoShowcaseCheckinOpenedRequestId = requestId
      void openHomeCheckinAfterSpineReady({
        shouldOpen: () => requestId === promoShowcaseCheckinRequestId,
        spineReadyPromise,
      })
    }
  }).catch(() => {
    if (requestId !== promoShowcaseCheckinRequestId) return
    if (promoShowcaseCheckinOpenedRequestId !== requestId) {
      activeHomeCheckin.value = false
      currentCycleSignInActivityId.value = null
      showCheckin.value = false
    }
    toast('Daily check-in is unavailable right now.', 'info')
  }).finally(() => {
    if (requestId === promoShowcaseCheckinRequestId) isHomeCheckinOpening.value = false
  })

  if (initialOpenPromise) await initialOpenPromise
}

async function openHomePromotionBySlug(slug: string) {
  const modal = getPromotionBuyModalBySlug(slug)

  if (!modal) return false

  if (!isLoggedIn.value) {
    openAuthModal('register')
    return true
  }

  const requestId = ++promoShowcaseModalRequestId
  activeHomePopupUserKey.value = authUserKey.value
  const openedFromState = await tryOpenHomePromotionModalFromState(modal, {
    shouldOpen: () => requestId === promoShowcaseModalRequestId,
  })
  if (openedFromState && showHomePromotionModal.value) {
    promoShowcaseModalOpenedRequestId = requestId
  }

  if (!openedFromState) {
    setActiveHomePromotionModal(null)
    showHomePromotionModal.value = false
  }

  void Promise.all([
    refreshActivityInfo().catch(() => activityInfo.value),
    refreshActivityDisplayConfig().catch(() => ({
      details: activityDetailConfig.value,
      display: activityDisplayConfig.value,
    })),
  ]).then(([nextActivityInfo, nextActivityConfigState]) => {
    if (requestId !== promoShowcaseModalRequestId) return

    const activityId = modal.id
      ? nextActivityConfigState.display.find(config => config.id === modal.id)?.id || modal.id
      : undefined

    if (!isPromotionRuntimeOpen(modal, { activityId, activityInfoState: nextActivityInfo, displayConfigs: nextActivityConfigState.display })) {
      if (promoShowcaseModalOpenedRequestId !== requestId) {
        setActiveHomePromotionModal(null)
        clearCachedHomePromotionModal(modal)
        showHomePromotionModal.value = false
        if (!openedFromState) toast('This promotion is not available right now.', 'info')
      }
      return
    }

    const nextModal = buildPromotionBuyModal(modal, {
      activityInfoState: nextActivityInfo,
      detailConfigs: nextActivityConfigState.details,
      displayConfigs: nextActivityConfigState.display,
    })
    if (nextModal) {
      if (!showHomePromotionModal.value && !openedFromState) {
        promoShowcaseModalOpenedRequestId = requestId
        void openHomePromotionModalAfterSpineReady(nextModal, {
          shouldOpen: () => requestId === promoShowcaseModalRequestId,
        })
      } else {
        setActiveHomePromotionModal(nextModal)
      }
    }
  })

  return true
}

async function handlePromoShowcaseClick(item: PromoShowcaseItem) {
  if (item.action === 'checkin') {
    await openPromoShowcaseCheckin()
    return
  }

  if (item.action === 'promotion' && item.slug) {
    const opened = await openHomePromotionBySlug(item.slug)
    if (opened) {
      return
    }
  }

  if (item.action === 'install') {
    void installApp()
    return
  }

  void navigateTo(item.path || '/promotions')
}


function formatHomePopupQueueItemKey(item: HomePopupQueueItem) {
  if (item.kind === 'promotion') {
    const modal = item.modal
    if (modal.kind === 'savings-safari') {
      return [
        item.kind,
        item.id,
        modal.progressText,
        modal.progressPercent,
        modal.sourceOrderId,
        modal.canBuy,
        modal.nextSeconds,
      ].join('-')
    }

    if (modal.kind === 'new-player-gift') {
      return [
        item.kind,
        item.id,
        modal.offers.map(offer => `${offer.sourceOrderId}:${offer.priceLabel}:${offer.scAmount}:${offer.gcAmount}`).join('|'),
      ].join('-')
    }

    if (modal.kind === 'treasure-vault') {
      return [
        item.kind,
        item.id,
        modal.boxOpened,
        modal.activated,
        modal.poolLabel,
        modal.remainingRebateLabel,
        modal.claimableRebateLabel,
        modal.sourceOrderId,
      ].join('-')
    }

    if (modal.kind === 'fortune-day-by-day') {
      return [
        item.kind,
        item.id,
        modal.loginDays,
        modal.claimedBasicDay,
        modal.claimedPremiumDay,
        modal.claimedUltimateDay,
        modal.premiumOpened,
        modal.ultimateOpened,
        modal.sourceOrderId,
      ].join('-')
    }
  }

  return `${item.kind}-${item.id}`
}

function buildHomePopupQueue() {
  if (!isLoggedIn.value) return []

  if (activityDrivenHomePopupItems.value.length) {
    return buildLimitedHomePopupQueue(activityDrivenHomePopupItems.value)
  }

  return []
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getHomePopupStorageUserKey() {
  return authUserKey.value || 'guest'
}

function getHomePopupActivityKey(item: HomePopupQueueItem) {
  if (item.kind === 'checkin') return `checkin:${item.activityId}`
  return `${item.modal.kind}:${item.modal.id}`
}

function readHomePopupSeenState(): Record<string, Record<string, string>> {
  if (!import.meta.client) return {}

  try {
    const rawValue = window.localStorage.getItem(HOME_POPUP_SEEN_STORAGE_KEY)
    const parsedValue = rawValue ? JSON.parse(rawValue) : {}
    if (!parsedValue || typeof parsedValue !== 'object' || Array.isArray(parsedValue)) return {}

    const state: Record<string, Record<string, string>> = {}
    Object.entries(parsedValue as Record<string, unknown>).forEach(([userKey, activities]) => {
      if (!activities || typeof activities !== 'object' || Array.isArray(activities)) return

      const userState: Record<string, string> = {}
      Object.entries(activities as Record<string, unknown>).forEach(([activityKey, value]) => {
        if (typeof value === 'string') userState[activityKey] = value
      })
      state[userKey] = userState
    })
    return state
  } catch {
    return {}
  }
}

function writeHomePopupSeenState(state: Record<string, Record<string, string>>) {
  if (!import.meta.client) return

  try {
    window.localStorage.setItem(HOME_POPUP_SEEN_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage availability must not block the popup sequence.
  }
}

function hasSeenHomePopupToday(item: HomePopupQueueItem) {
  const seenState = readHomePopupSeenState()
  return seenState[getHomePopupStorageUserKey()]?.[getHomePopupActivityKey(item)] === getLocalDateKey()
}

function markHomePopupSeenToday(item: HomePopupQueueItem) {
  const seenState = readHomePopupSeenState()
  const userKey = getHomePopupStorageUserKey()
  const today = getLocalDateKey()

  Object.entries(seenState).forEach(([storedUserKey, activities]) => {
    const todayActivities = Object.fromEntries(
      Object.entries(activities).filter(([, seenDate]) => seenDate === today),
    )
    if (Object.keys(todayActivities).length) {
      seenState[storedUserKey] = todayActivities
    } else {
      delete seenState[storedUserKey]
    }
  })

  seenState[userKey] = {
    ...(seenState[userKey] ?? {}),
    [getHomePopupActivityKey(item)]: today,
  }
  writeHomePopupSeenState(seenState)
}

function dedupeHomePopupQueueItems(items: HomePopupQueueItem[]) {
  const seenKeys = new Set<string>()
  return items.filter((item) => {
    const key = getHomePopupActivityKey(item)
    if (seenKeys.has(key)) return false
    seenKeys.add(key)
    return true
  })
}

function buildLimitedHomePopupQueue(items: HomePopupQueueItem[]) {
  return dedupeHomePopupQueueItems(items)
    .filter(item => !hasSeenHomePopupToday(item))
    .slice(0, MAX_HOME_AUTO_POPUPS_PER_SEQUENCE)
}

function buildActivityDrivenHomePopupItems(activityInfo: ActivityInfo, activityConfigs: ActivityDisplayConfigItem[] = [], detailConfigs: ActivityDetailConfigMap = {}) {
  const activityConfigPriorityMap = new Map(activityConfigs.map(config => [config.id, config.priority]))
  const activityConfigMap = new Map(activityConfigs.map(config => [config.id, config]))
  const isActivityConfigEnabled = (activityId: number) => isActivityDisplayConfigInWindow(activityConfigMap.get(activityId))
  const getQueuePriority = (item: HomePopupQueueItem) => {
    const activityId = item.kind === 'checkin' ? item.activityId : item.modal.id
    return typeof activityId === 'number' ? activityConfigPriorityMap.get(activityId) ?? null : null
  }
  const queueItems: HomePopupQueueItem[] = []

  const cycleSignIn = getActivityOrderedCycleSignIn(activityInfo).find(item => item.activityId === CYCLE_SIGN_IN_ACTIVITY_ID)
  // 当天已签到时 nextSeconds 会大于 0；这里只跳过自动弹窗，手动入口仍可打开查看倒计时。
  if (cycleSignIn && cycleSignIn.nextSeconds <= 0 && isActivityConfigEnabled(cycleSignIn.activityId || CYCLE_SIGN_IN_ACTIVITY_ID)) {
    const mergedCycleSignIn = mergeCycleSignInWithDetailConfig(cycleSignIn, detailConfigs)
    queueItems.push({
      activityId: mergedCycleSignIn.activityId || CYCLE_SIGN_IN_ACTIVITY_ID,
      id: mergedCycleSignIn.activityId || CYCLE_SIGN_IN_ACTIVITY_ID,
      kind: 'checkin',
    })
  }

  for (const chooseOne of getActivityOrderedChooseOneFromThree(activityInfo)) {
    if (!isActivityConfigEnabled(chooseOne.activityId)) continue
    const modal = getPromotionBuyModalByActivityId(chooseOne.activityId)
    if (!isPromotionRuntimeOpen(modal, { activityId: chooseOne.activityId, activityInfoState: activityInfo, displayConfigs: activityConfigs })) continue

    const runtimeModal = modal
      ? buildPromotionBuyModal(modal, {
          activityInfoState: activityInfo,
          detailConfigs,
          displayConfigs: activityConfigs,
        })
      : null

    if (runtimeModal) {
      queueItems.push({ id: chooseOne.activityId, kind: 'promotion', modal: runtimeModal })
    }
  }

  for (const piggy of activityInfo.piggy.filter(item => item.open)) {
    if (!isActivityConfigEnabled(piggy.activityId)) continue
    const modal = getPromotionBuyModalByActivityId(piggy.activityId)
    if (!isPromotionRuntimeOpen(modal, { activityId: piggy.activityId, activityInfoState: activityInfo, displayConfigs: activityConfigs })) continue

    const runtimeModal = modal
      ? buildPromotionBuyModal(modal, {
          activityInfoState: activityInfo,
          detailConfigs,
          displayConfigs: activityConfigs,
        })
      : null

    if (runtimeModal) {
      queueItems.push({ id: piggy.activityId, kind: 'promotion', modal: runtimeModal })
    }
  }

  for (const rechargeRebate of getActivityOrderedRechargeRebate(activityInfo)) {
    if (!isActivityConfigEnabled(rechargeRebate.activityId)) continue
    const modal = getPromotionBuyModalByActivityId(rechargeRebate.activityId)
    if (!isPromotionRuntimeOpen(modal, { activityId: rechargeRebate.activityId, activityInfoState: activityInfo, displayConfigs: activityConfigs })) continue

    const runtimeModal = modal
      ? buildPromotionBuyModal(modal, {
          activityInfoState: activityInfo,
          detailConfigs,
          displayConfigs: activityConfigs,
        })
      : null

    if (runtimeModal) {
      queueItems.push({ id: rechargeRebate.activityId, kind: 'promotion', modal: runtimeModal })
    }
  }

  for (const dailyFortune of getActivityOrderedDailyFortune(activityInfo)) {
    if (!isActivityConfigEnabled(dailyFortune.activityId)) continue
    const modal = getPromotionBuyModalByActivityId(dailyFortune.activityId)
    if (!isPromotionRuntimeOpen(modal, { activityId: dailyFortune.activityId, activityInfoState: activityInfo, displayConfigs: activityConfigs })) continue

    const runtimeModal = modal
      ? buildPromotionBuyModal(modal, {
          activityInfoState: activityInfo,
          detailConfigs,
          displayConfigs: activityConfigs,
        })
      : null

    if (runtimeModal) {
      queueItems.push({ id: dailyFortune.activityId, kind: 'promotion', modal: runtimeModal })
    }
  }

  for (const bonusLadder of getActivityOrderedBonusLadder(activityInfo)) {
    if (!isActivityConfigEnabled(bonusLadder.activityId)) continue
    const modal = getPromotionBuyModalByActivityId(bonusLadder.activityId)
    if (!isPromotionRuntimeOpen(modal, { activityId: bonusLadder.activityId, activityInfoState: activityInfo, displayConfigs: activityConfigs })) continue

    const runtimeModal = modal
      ? buildPromotionBuyModal(modal, {
          activityInfoState: activityInfo,
          detailConfigs,
          displayConfigs: activityConfigs,
        })
      : null

    if (runtimeModal) {
      queueItems.push({ id: bonusLadder.activityId, kind: 'promotion', modal: runtimeModal })
    }
  }

  for (const carnival of getActivityOrderedCarnival(activityInfo)) {
    if (!isActivityConfigEnabled(carnival.activityId)) continue
    const modal = getPromotionBuyModalByActivityId(carnival.activityId)
    if (!isPromotionRuntimeOpen(modal, { activityId: carnival.activityId, activityInfoState: activityInfo, displayConfigs: activityConfigs })) continue

    const runtimeModal = modal
      ? buildPromotionBuyModal(modal, {
          activityInfoState: activityInfo,
          detailConfigs,
          displayConfigs: activityConfigs,
        })
      : null

    if (runtimeModal) {
      queueItems.push({ id: carnival.activityId, kind: 'promotion', modal: runtimeModal })
    }
  }

  return queueItems
    .sort((left, right) => {
      const leftPriority = getQueuePriority(left)
      const rightPriority = getQueuePriority(right)
      if (leftPriority === null) return rightPriority === null ? String(left.id).localeCompare(String(right.id)) : 1
      if (rightPriority === null) return -1
      const priorityDiff = rightPriority - leftPriority
      return priorityDiff || String(left.id).localeCompare(String(right.id))
    })
}

async function openHomePopupItem(item: HomePopupQueueItem) {
  if (isPreloadingHomePopup.value) return

  isPreloadingHomePopup.value = true
  const openingUserKey = authUserKey.value
  activeHomePopupUserKey.value = openingUserKey

  try {
    if (item.kind === 'checkin') {
      currentCycleSignInActivityId.value = item.activityId
      if (openingUserKey !== authUserKey.value || activeHomeCheckin.value || activeHomePromotionModal.value) return false
      const opened = await openHomeCheckinAfterSpineReady({
        shouldOpen: () => openingUserKey === authUserKey.value && !activeHomeCheckin.value && !activeHomePromotionModal.value,
      })
      if (opened) markHomePopupSeenToday(item)
      return opened
    }

    if (openingUserKey !== authUserKey.value || activeHomeCheckin.value || activeHomePromotionModal.value) return false
    const opened = await openHomePromotionModalAfterSpineReady(item.modal, {
      shouldOpen: () => openingUserKey === authUserKey.value && !activeHomeCheckin.value && !activeHomePromotionModal.value,
    })
    if (!opened) return false
    markHomePopupSeenToday(item)
    return true
  } finally {
    isPreloadingHomePopup.value = false
  }
}

function maybeOpenNextHomePopup() {
  if (isNotificationPermissionOpen.value) return
  if (isDailyPwaPromptGatePending.value || isDailyPwaPromptOpen.value || isInstallGuideOpen.value || isInstallGuideLeaving.value) {
    return
  }
  if (isNewUserOnboardingActive.value) return
  if (!authReady.value || !PROMOTION_HOME_POPUP_CONFIG.enabled || isSyncingHomePopups.value || isPreloadingHomePopup.value || activeHomeCheckin.value || activeHomePromotionModal.value) return
  const nextItem = pendingHomePopupItems.value.shift()
  if (nextItem) {
    void openHomePopupItem(nextItem)
    return
  }

  if (hasStartedHomePromotionSequence.value) {
    return
  }

  pendingHomePopupItems.value = buildHomePopupQueue()
  hasStartedHomePromotionSequence.value = true

  const firstItem = pendingHomePopupItems.value.shift()
  if (!firstItem) {
    hasStartedHomePromotionSequence.value = false
    return
  }

  void openHomePopupItem(firstItem)
}

function closeHomePromotionModal() {
  showHomePromotionModal.value = false
}

function handleHomePromotionActivityUpdated(payload: { activityId: number; kind: PromotionBuyModal['kind'] }) {
  const nextActivityInfo = activityInfo.value
  if (!nextActivityInfo || payload.kind !== 'treasure-vault') return

  const nextItems = buildActivityDrivenHomePopupItems(
    nextActivityInfo,
    activityDisplayConfig.value,
    activityDetailConfig.value,
  )
  activityDrivenHomePopupItems.value = nextItems

  const isUpdatedTreasureVaultItem = (item: HomePopupQueueItem) => item.kind === 'promotion'
    && item.modal.kind === 'treasure-vault'
    && item.modal.id === payload.activityId
  const replacement = nextItems.find(isUpdatedTreasureVaultItem)
  pendingHomePopupItems.value = pendingHomePopupItems.value.flatMap((item) => {
    if (!isUpdatedTreasureVaultItem(item)) return [item]
    return replacement ? [replacement] : []
  })

  const currentModal = activeHomePromotionModal.value
  if (currentModal?.kind !== 'treasure-vault' || currentModal.id !== payload.activityId) return
  const hasCurrentRuntime = nextActivityInfo.rechargeRebate.some(item => item.activityId === payload.activityId)
  if (!hasCurrentRuntime) return
  const rebuiltModal = buildHomePromotionModalFromState(currentModal)
  if (rebuiltModal?.kind === 'treasure-vault') setActiveHomePromotionModal(rebuiltModal)
}

async function handleHomePromotionPaymentStarted(payload: { activityId?: number; kind: string }) {
  const currentModal = activeHomePromotionModal.value
  closeHomePromotionModal()
  activeHomePromotionModal.value = null
  activeHomePopupUserKey.value = ''

  if (payload.kind !== 'new-player-gift') return

  const nextActivityInfo = await refreshActivityInfo({ replace: true }).catch(() => activityInfo.value)
  if (!currentModal) return

  const activityId = payload.activityId || currentModal.id
  if (!isPromotionRuntimeOpen(currentModal, { activityId, activityInfoState: nextActivityInfo, displayConfigs: activityDisplayConfig.value })) {
    setActiveHomePromotionModal(null)
    clearCachedHomePromotionModal(currentModal)
  }
}

async function afterHomePromotionModalLeave() {
  const leavingModal = activeHomePromotionModal.value
  setActiveHomePromotionModal(null)
  clearCachedHomePromotionModal(leavingModal)
  if (!activeHomeCheckin.value) activeHomePopupUserKey.value = ''
  await nextTick()
  await waitForSpineTeardownToSettle()
  maybeOpenNextHomePopup()
}

function closeHomeCheckin() {
  promoShowcaseCheckinRequestId += 1
  promoShowcaseCheckinOpenedRequestId = 0
  isHomeCheckinOpening.value = false
  showCheckin.value = false
}

function openCheckinFlightPreview() {
  if (!import.meta.dev) return

  applyCheckinSnapshotPatch({
    claimableDay: 7,
    claimedDays: [1, 2, 3, 4, 5, 6],
    extraRewardDays: [7, 14, 21, 28],
    nextCheckinSeconds: 0,
    rewards: {
      1: { baseTypes: [REWARD_TYPE.GC], icon: '/icons/icon-gc.webp', label: '1,000 GC', types: [REWARD_TYPE.GC] },
      2: { baseTypes: [REWARD_TYPE.GC], icon: '/icons/icon-gc.webp', label: '1,000 GC', types: [REWARD_TYPE.GC] },
      3: { baseTypes: [REWARD_TYPE.GC], icon: '/icons/icon-gc.webp', label: '1,000 GC', types: [REWARD_TYPE.GC] },
      4: { baseTypes: [REWARD_TYPE.GC], icon: '/icons/icon-gc.webp', label: '1,000 GC', types: [REWARD_TYPE.GC] },
      5: { baseTypes: [REWARD_TYPE.GC], icon: '/icons/icon-gc.webp', label: '1,000 GC', types: [REWARD_TYPE.GC] },
      6: { baseTypes: [REWARD_TYPE.GC], icon: '/icons/icon-gc.webp', label: '1,000 GC', types: [REWARD_TYPE.GC] },
      7: {
        baseTypes: [REWARD_TYPE.GC],
        extraIcon: '/icons/icon-sc.webp',
        extraLabel: '+ 0.5 SC',
        extraTypes: [REWARD_TYPE.SC],
        icon: '/icons/icon-gc.webp',
        label: '10,000 GC',
        types: [REWARD_TYPE.GC, REWARD_TYPE.SC],
      },
      14: {
        baseTypes: [REWARD_TYPE.GC],
        extraIcon: '/icons/icon-sc.webp',
        extraLabel: '+ 1 SC',
        extraTypes: [REWARD_TYPE.SC],
        icon: '/icons/icon-gc.webp',
        label: '20,000 GC',
        types: [REWARD_TYPE.GC, REWARD_TYPE.SC],
      },
      21: {
        baseTypes: [REWARD_TYPE.GC],
        extraIcon: '/icons/icon-sc.webp',
        extraLabel: '+ 1.5 SC',
        extraTypes: [REWARD_TYPE.SC],
        icon: '/icons/icon-gc.webp',
        label: '30,000 GC',
        types: [REWARD_TYPE.GC, REWARD_TYPE.SC],
      },
      28: {
        baseTypes: [REWARD_TYPE.GC],
        extraIcon: '/icons/icon-sc.webp',
        extraLabel: '+ 2 SC',
        extraTypes: [REWARD_TYPE.SC],
        icon: '/icons/icon-gc.webp',
        label: '40,000 GC',
        types: [REWARD_TYPE.GC, REWARD_TYPE.SC],
      },
    },
    todayDay: 7,
    totalDays: 28,
  })
  currentCycleSignInActivityId.value = CYCLE_SIGN_IN_ACTIVITY_ID
  activeHomePopupUserKey.value = authUserKey.value
  activeHomeCheckin.value = true
  showCheckin.value = true
}

async function afterHomeCheckinLeave() {
  activeHomeCheckin.value = false
  if (!activeHomePromotionModal.value) activeHomePopupUserKey.value = ''
  if (isCheckinFlightPreview.value) return
  await nextTick()
  await waitForSpineTeardownToSettle()
  if (!isSyncingHomePopups.value) maybeOpenNextHomePopup()
}

function shouldForceHomePlayerSync() {
  return !hasLoadedHomePlayerData.value || lastHomeSyncUserKey.value !== authUserKey.value
}

async function refreshHomePlayerState(options: { force?: boolean } = {}) {
  if (!options.force && !shouldRefreshPlayerData({ consume: false, scope: 'home-enter-hall' })) return

  try {
    await enterHall({ silent: true, userKey: authUserKey.value })
    if (!options.force) consumePlayerDataRefresh('home-enter-hall')
  } catch {
    // 大厅信息失败不阻塞本地 mock 签到弹窗，避免首页弹窗因为接口变化整体不可用。
  }
}

async function refreshHomeShopState(options: { force?: boolean } = {}) {
  if (!options.force && !shouldRefreshPlayerData({ consume: false, scope: 'home-shop' })) return

  try {
    await refreshShopInfo()
    if (!options.force) consumePlayerDataRefresh('home-shop')
  } catch {
    // 右侧 Best Deals 和充值页同源；接口失败时不展示本地假商品。
  }
}

async function refreshHomeActivityState(options: { force?: boolean; replaceActivityInfo?: boolean } = {}) {
  if (!isLoggedIn.value) return
  if (!options.force && !shouldRefreshPlayerData({ consume: false, scope: 'home-activity' })) return

  try {
    const activityConfigPromise = refreshActivityDisplayConfig().catch(() => ({
      details: activityDetailConfig.value,
      display: activityDisplayConfig.value,
    }))
    const nextActivityInfo = await (options.replaceActivityInfo ? refreshActivityInfo({ replace: true }) : refreshActivityInfo())
    const nextActivityConfigState = await activityConfigPromise
    const nextActivityConfigs = nextActivityConfigState.display
    const nextActivityDetailConfigs = nextActivityConfigState.details
    const cycleSignIn = getConfiguredCycleSignIn(nextActivityInfo)
    currentCycleSignInActivityId.value = cycleSignIn?.activityId || null
    const checkinSnapshot = createDailyCheckinSnapshotFromCycleSignIn(
      cycleSignIn ? mergeCycleSignInWithDetailConfig(cycleSignIn, nextActivityDetailConfigs) : null,
    )

    if (checkinSnapshot) {
      applyCheckinSnapshotPatch(checkinSnapshot)
    }

    const nextActivityItems = buildActivityDrivenHomePopupItems(nextActivityInfo, nextActivityConfigs, nextActivityDetailConfigs)
    const nextActivityKey = nextActivityItems.map(formatHomePopupQueueItemKey).join('|')
    const currentActivityKey = activityDrivenHomePopupItems.value.map(formatHomePopupQueueItemKey).join('|')
    const activityItemsChanged = nextActivityKey !== currentActivityKey
    activityDrivenHomePopupItems.value = nextActivityItems

    if (activityItemsChanged) {
      hasStartedHomePromotionSequence.value = false
      pendingHomePopupItems.value = []
    }

    if (!activeHomeCheckin.value && !activeHomePromotionModal.value && !isSyncingHomePopups.value) {
      maybeOpenNextHomePopup()
    }
    if (!options.force) consumePlayerDataRefresh('home-activity')
  } catch {
    currentCycleSignInActivityId.value = null
    if (activityDrivenHomePopupItems.value.length) {
      activityDrivenHomePopupItems.value = []
      hasStartedHomePromotionSequence.value = false
      pendingHomePopupItems.value = []
    }
    // 活动接口失败时清空接口活动队列，避免展示过期或本地兜底弹窗。
  }
}

async function syncLoggedInHomePopups(options: { force?: boolean; replaceActivityInfo?: boolean } = {}) {
  const syncId = ++homePopupSyncId
  const syncUserKey = authUserKey.value
  const shouldPreserveActivePopup = Boolean(activeHomeCheckin.value || activeHomePromotionModal.value)
    && activeHomePopupUserKey.value === syncUserKey
  let shouldOpenNextPopup = false
  isSyncingHomePopups.value = true

  if (!shouldPreserveActivePopup) {
    showCheckin.value = false
    activeHomeCheckin.value = false
    showHomePromotionModal.value = false
    setActiveHomePromotionModal(null)
    clearCachedHomePromotionModal()
    activeHomePopupUserKey.value = ''
  }

  try {
    const forcePlayerSync = options.force || shouldForceHomePlayerSync()
    await Promise.all([
      refreshHomePlayerState({ force: forcePlayerSync }),
      refreshHomeActivityState({
        force: forcePlayerSync,
        replaceActivityInfo: options.replaceActivityInfo,
      }),
      refreshHomeShopState({ force: forcePlayerSync }),
    ])
    if (syncId === homePopupSyncId && isLoggedIn.value) {
      hasLoadedHomePlayerData.value = true
      lastHomeSyncUserKey.value = syncUserKey
    }
    if (syncId !== homePopupSyncId || !isLoggedIn.value) return
    if (shouldPreserveActivePopup && (activeHomeCheckin.value || activeHomePromotionModal.value)) return

    shouldOpenNextPopup = true
  } finally {
    if (syncId === homePopupSyncId) {
      isSyncingHomePopups.value = false
      if (shouldOpenNextPopup) maybeOpenNextHomePopup()
    }
  }
}

watch(() => route.path, () => {
  syncTopAutoplay()
  syncMobilePromoAutoplay()
})

watch([isDesktopMainBannerVisible, isMobileMainBannerVisible, isMobilePromoVisible], () => {
  syncTopAutoplay()
  syncMobilePromoAutoplay()
})

watch(viewportWidth, async () => {
  scheduleHomePinchZoomStateSync()
  syncTopAutoplay()
  syncMobilePromoAutoplay()
  await nextTick()
  scrollMobilePromoTo(mobilePromoPageIndex.value, 'auto')
})

watch(() => visiblePromoShowcaseItems.value.map(item => item.id).join('|'), async () => {
  mobilePromoPageIndex.value = 0
  await nextTick()
  scrollMobilePromoTo(0, 'auto')
  syncMobilePromoAutoplay()
})

watch(
  () => visibleMainBanners.value.map(banner => banner.id),
  (nextIds, previousIds) => {
    const previousActiveId = previousIds?.[mainBannerIndex.value]
    const preservedIndex = previousActiveId ? nextIds.indexOf(previousActiveId) : -1
    mainBannerIndex.value = preservedIndex >= 0
      ? preservedIndex
      : Math.max(0, Math.min(mainBannerIndex.value, nextIds.length - 1))
    syncTopAutoplay()
  },
  { flush: 'post' },
)

watch(mobilePromoTrackRef, async track => {
  if (!track) return
  await nextTick()
  scrollMobilePromoTo(mobilePromoPageIndex.value, 'auto')
}, { flush: 'post' })

watch([searchTerm, () => gameConfig.value.loadedAt], () => {
  pendingDesktopGameSectionLoads.clear()
  desktopGameSectionPages.value = {}
  resetDesktopDeferredVisibility()
  resetMobileDeferredVisibility()
})

watch(mobileGamePages, async () => {
  await nextTick()
  mobileGameVirtualList.scrollTo(0)
  await nextTick()
  updateMobileGameGridScrollState()
}, { flush: 'post' })

watch(homeGameTabs, tabs => {
  const firstTabId = tabs[0]?.id ?? 'ALL'
  if (!hasManuallySelectedHomeTab.value) {
    activeTagId.value = firstTabId
    return
  }

  if (tabs.some(tab => tab.id === activeTagId.value)) return
  activeTagId.value = firstTabId
}, { flush: 'post' })

watch(
  () => `${activeTagId.value}:${availableMobileProviders.value.map(provider => provider.id).join('|')}`,
  () => {
    if (activeMobileProviderId.value === 'ALL') return
    if (availableMobileProviders.value.some(provider => provider.id === activeMobileProviderId.value)) return
    activeMobileProviderId.value = 'ALL'
  },
  { flush: 'post' },
)

watch(homeContentSections, () => {
  seedInitialDesktopContentVisibility()
  seedInitialMobileContentVisibility()
}, { flush: 'post' })

watch(activityInfo, (nextActivityInfo) => {
  if (!nextActivityInfo) return
  activityInfoSyncedAt.value = Date.now()
  syncActivityCountdownTargets(nextActivityInfo)

  if (activeHomePromotionModal.value && !showHomePromotionModal.value) {
    const modal = activeHomePromotionModal.value
    if (!isPromotionRuntimeOpen(modal, { activityId: modal.id, activityInfoState: nextActivityInfo, displayConfigs: activityDisplayConfig.value })) {
      showHomePromotionModal.value = false
      setActiveHomePromotionModal(null)
      clearCachedHomePromotionModal(modal)
    }
  }
})

watch([mobileHomeTabs, viewportWidth], async () => {
  await nextTick()
  updateMobileTabsScrollState()
  playMobileTabsHint()
}, { flush: 'post' })

watch([quickBuyOffers, viewportWidth], async () => {
  await nextTick()
  scheduleQuickBuyScrollStateUpdate()
}, { flush: 'post' })

watch([dealTickets, viewportWidth, showDealsPanel], async () => {
  await nextTick()
  scheduleDealTicketsScrollStateUpdate()
}, { flush: 'post' })

watch(quickBuyTrackRef, async (element, previousElement) => {
  if (!import.meta.client) return

  if (quickBuyResizeObserver && previousElement) {
    quickBuyResizeObserver.unobserve(previousElement)
  }

  if (!element) {
    hasQuickBuyOverflow.value = false
    canQuickBuyScrollPrev.value = false
    canQuickBuyScrollNext.value = false
    return
  }

  quickBuyResizeObserver ||= new ResizeObserver(scheduleQuickBuyScrollStateUpdate)
  quickBuyResizeObserver.observe(element)

  await nextTick()
  scheduleQuickBuyScrollStateUpdate()
}, { flush: 'post' })

watch(isLoggedIn, loggedIn => {
  if (!authReady.value) return
  if (isCheckinFlightPreview.value) {
    openCheckinFlightPreview()
    return
  }
  if (!loggedIn) {
    showCheckin.value = false
    activeHomeCheckin.value = false
    showHomePromotionModal.value = false
    setActiveHomePromotionModal(null)
    clearCachedHomePromotionModal()
    pendingHomePopupItems.value = []
    activityDrivenHomePopupItems.value = []
    currentCycleSignInActivityId.value = null
    hasStartedHomePromotionSequence.value = false
    syncActivityCountdownTargets(null)
    syncHomePlayerGameLists()
    return
  }

  syncActivityCountdownTargets()
  syncHomePlayerGameLists()
  runAfterPwaColdStart(() => {
    void refreshPromotionVisibilityState()
    void syncLoggedInHomePopups()
  })
}, { immediate: true })

watch(isCheckinFlightPreview, enabled => {
  if (!enabled) return
  openCheckinFlightPreview()
}, { immediate: true })

watch(isNotificationPermissionOpen, open => { if (!open) maybeOpenNextHomePopup() })

watch([isDailyPwaPromptGatePending, isDailyPwaPromptOpen, isInstallGuideOpen, isInstallGuideLeaving], ([gatePending, promptOpen, guideOpen, guideLeaving]) => {
  if (gatePending || promptOpen || guideOpen || guideLeaving) return
  maybeOpenNextHomePopup()
})

watch(isNewUserOnboardingActive, (active, wasActive) => {
  if (active || !wasActive || route.path !== '/') return
  maybeOpenNextHomePopup()
})

watch(authReady, ready => {
  if (!ready) return
  if (isCheckinFlightPreview.value) return

  if (isLoggedIn.value) {
    runAfterPwaColdStart(() => {
      void syncLoggedInHomePopups()
    })
  }
})

onBeforeRouteLeave(() => {
  stopMainAutoplay()
  stopMobilePromoAutoplay()
  stopActivityCountdownTimer()
})

onMounted(() => {
  runAfterPwaColdStart(() => {
    void refreshPromotionVisibilityState()
  }, 800)
  hasMounted.value = true
  syncHomePlayerGameLists()
  seedInitialDesktopContentVisibility()
  seedInitialMobileContentVisibility()

  if (import.meta.client) {
    isPageVisible.value = !document.hidden
    document.addEventListener('visibilitychange', handlePageVisibilityChange)
    window.addEventListener(PAYMENT_RETURN_PLAYER_DATA_REFRESH_EVENT, handlePaymentReturnPlayerDataRefresh)
    startHomePinchZoomTracking()
    startActivityCountdownTimer()
  }

  syncTopAutoplay()
  syncMobilePromoAutoplay()
  void refreshGameConfig().catch(() => {
    // 插件已经负责首次刷新；返回首页时直接复用当前配置，失败则保留缓存数据。
  })
  void refreshHomeShopState({ force: true })
  if (isCheckinFlightPreview.value) openCheckinFlightPreview()

  void nextTick(() => {
    scrollMobilePromoTo(0, 'auto')
    updateMobileTabsScrollState()
    scheduleQuickBuyScrollStateUpdate()
    scheduleDealTicketsScrollStateUpdate()
    playMobileTabsHint()
  })
})

onUnmounted(() => {
  stopDesktopDragInertia()
  quickBuyResizeObserver?.disconnect()
  quickBuyResizeObserver = null

  if (quickBuyScrollStateFrame !== null) {
    window.cancelAnimationFrame(quickBuyScrollStateFrame)
    quickBuyScrollStateFrame = null
  }

  if (dealTicketsScrollStateFrame !== null) {
    window.cancelAnimationFrame(dealTicketsScrollStateFrame)
    dealTicketsScrollStateFrame = null
  }

  if (mobilePromoScrollFrame !== null) {
    window.cancelAnimationFrame(mobilePromoScrollFrame)
    mobilePromoScrollFrame = null
  }

  if (mobilePromoScrollSettleTimer) {
    window.clearTimeout(mobilePromoScrollSettleTimer)
    mobilePromoScrollSettleTimer = null
  }

  clearPaymentReturnHomePopupTimers()
  stopHomePinchZoomTracking()
  desktopDeferredObserver?.disconnect()
  desktopDeferredObserver = null
  desktopDeferredTargets.clear()
  mobileDeferredObserver?.disconnect()
  mobileDeferredObserver = null
  mobileDeferredTargets.clear()

  if (import.meta.client) {
    document.removeEventListener('visibilitychange', handlePageVisibilityChange)
    window.removeEventListener(PAYMENT_RETURN_PLAYER_DATA_REFRESH_EVENT, handlePaymentReturnPlayerDataRefresh)
  }

  stopActivityCountdownTimer()

  if (mobileTabsHintTimer) {
    clearTimeout(mobileTabsHintTimer)
    mobileTabsHintTimer = null
  }

  stopMainAutoplay()
  stopMobilePromoAutoplay()
})
</script>

<template>
  <div
    class="home-page pb-0"
    :class="{ 'home-page--pinch-zooming': isHomePinchZooming }"
  >
    <ClientOnly>
      <NotificationPermissionModal v-if="NOTIFICATION_PROMPT_ENABLED" :blocked="shouldPauseHomeAmbientAnimations || isPreloadingHomePopup || isSyncingHomePopups" />
    </ClientOnly>
    <section v-if="shouldRenderMobileHome" class="nova-mobile-home w-full px-[14px] pb-3 pt-2 min-[1001px]:hidden max-[360px]:px-3">
      <div
        ref="mobileMainBannerRef"
        class="nova-main-banner nova-main-banner--mobile group/banner relative overflow-hidden"
        :class="isCurrentMainBannerInteractive ? 'cursor-pointer' : ''"
        @mousedown="handleBannerMouseDown"
        @mouseup="handleBannerMouseUp"
        @click="handleMainBannerClick"
        @mouseleave="bannerGestureStartX = null; bannerGestureStartY = null"
        @touchstart.passive="handleBannerTouchStart"
        @touchend.passive="handleBannerTouchEnd"
      >
        <div class="relative h-full overflow-hidden">
          <Transition :name="mainBannerTransitionName">
            <div :key="`mobile-main-${mainBannerIndex}`" class="absolute inset-0 overflow-hidden">
              <img
                :src="currentMainBanner?.mobileImage"
                :alt="currentMainBanner?.title"
                class="absolute inset-0 h-full w-full object-cover"
                :style="{ objectPosition: currentMainBanner?.objectPosition || 'center center' }"
                loading="eager"
                decoding="async"
                fetchpriority="high"
                draggable="false"
              />
              <div v-if="!currentMainBanner?.hideCopy" class="absolute inset-0 bg-[linear-gradient(90deg,rgba(245,25,125,0.82)_0%,rgba(27,29,36,0.28)_55%,rgba(12,12,16,0.08)_100%)]"></div>
              <div v-if="!currentMainBanner?.hideCopy" class="relative z-10 flex h-full flex-col justify-between p-4">
                <div class="inline-flex w-fit items-center rounded-[6px] bg-white px-2 py-1 text-[10px] font-black uppercase leading-none tracking-[0.02em] text-[#D226F6] shadow-[0_8px_18px_rgba(0,0,0,0.18)]">
                  {{ currentMainBanner?.badge }}
                </div>
                <h1 class="max-w-[210px] whitespace-pre-line text-[26px] font-black leading-[0.92] tracking-[-0.05em] text-white">
                  {{ currentMainBanner?.title }}
                </h1>
              </div>
            </div>
          </Transition>
        </div>

        <div v-if="visibleMainBanners.length > 1" class="mobile-main-banner__indicators" aria-label="Choose featured banner">
          <button
            v-for="(banner, index) in visibleMainBanners"
            :key="`mobile-${banner.id}`"
            :aria-current="mainBannerIndex === index ? 'true' : undefined"
            type="button"
            class="nova-main-banner__indicator"
            :class="{ 'nova-main-banner__indicator--active': mainBannerIndex === index }"
            :aria-label="`Go to banner ${index + 1}`"
            @click.stop="goToMainBanner(index)"
          ></button>
        </div>
      </div>

      <div
        class="nova-mobile-benefits"
      >
        <div class="mobile-design-promo-controls"><button type="button" aria-label="Previous promotions" @click="prevMobilePromoPage"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 4.5v15L7 12z" /></svg></button><button type="button" aria-label="Next promotions" @click="nextMobilePromoPage"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4.5v15L17 12z" /></svg></button></div>
        <div
          ref="mobilePromoTrackRef"
          class="mobile-promo-track scrollbar-hide"
          @scroll.passive="handleMobilePromoScroll"
          @scrollend.passive="handleMobilePromoScrollEnd"
          @touchstart.passive="handleMobilePromoTouchStart"
          @touchmove="handleMobilePromoTouchMove"
          @touchend.passive="handleMobilePromoTouchEnd"
          @touchcancel.passive="handleMobilePromoTouchEnd"
        >
          <button
            v-for="(item, index) in renderedMobilePromoItems"
            :key="`${item.id}-${index}`"
            type="button"
            class="mobile-promo-tile"
            :class="{ 'mobile-promo-tile--actionable': Boolean(getBannerActionLabel(item)) }"
            :aria-label="item.title"
            :data-promo-id="item.id"
            @click="handleMobilePromoClick($event, item)"
            @focus="blurCardFocus"
            @mouseup="blurAfterPointerActivation"
            @touchend="blurAfterPointerActivation"
          >
            <span class="mobile-promo-tile__art" aria-hidden="true">
              <img :src="item.image" alt="" decoding="async" draggable="false">
            </span>
            <span v-if="item.countdown && item.countdownTone !== 'ready'" class="mobile-design-countdown" :aria-label="item.countdown">{{ formatMobileActivityCountdown(item.countdown) }}</span>
            <span v-if="item.id === 'promo-savings-safari'" class="mobile-design-savings">{{ savingsBannerProgress ? `${savingsBannerProgress.text} SC` : 'Collect SC as you play' }}</span>
            <span v-if="item.id === 'promo-carnival-of-rewards'" class="mobile-design-progress"><i v-for="(percent, step) in carnivalBannerProgress" :key="step"><b :style="{ width: `${percent}%` }"></b></i></span>
            <span v-if="getBannerActionLabel(item) && !['promo-install', 'promo-all-promos'].includes(item.id)" class="mobile-promo-tile__status">{{ getBannerActionLabel(item) }}</span>
          </button>
        </div>

        <div
          v-if="visiblePromoShowcaseItems.length > 1"
          class="mobile-promo-indicators"
          aria-label="Choose promotion"
        >
          <button
            v-for="(item, index) in visiblePromoShowcaseItems"
            :key="`mobile-promo-indicator-${item.id}`"
            type="button"
            class="mobile-promo-indicator"
            :class="{ 'mobile-promo-indicator--active': mobilePromoPageIndex === index }"
            :aria-label="`Go to ${item.title}`"
            :aria-current="mobilePromoPageIndex === index ? 'true' : undefined"
            @click="goToMobilePromoPage(index)"
          ></button>
        </div>

      </div>

      <TopGamesRail v-if="ENABLE_TOP_GAMES_RENDERING && topGames.length" class="mobile-design-top" :games="topGames" :paused="shouldPauseHomeAmbientAnimations" />

      <button type="button" class="mobile-home-search-field" aria-label="Search games" @click="openGameSearchModal"><img src="/icons/icon-search.webp" alt=""><span>Search Game</span></button>

      <div class="nova-mobile-tabs mt-1 h-11">
        <div class="mobile-tabs-row flex h-full items-center">
          <div
            class="mobile-tabs-shell"
            :class="{
              'mobile-tabs-shell--can-scroll': canMobileTabsScrollNext,
              'mobile-tabs-shell--hint': showMobileTabsHint,
            }"
          >
            <div
              ref="mobileTabsScrollerRef"
              class="scrollbar-hide mobile-tabs-scroller flex h-full min-w-0 flex-1 items-center gap-2 overflow-x-auto p-[2px]"
              @scroll.passive="updateMobileTabsScrollState"
            >
              <button
                v-for="tab in mobileHomeTabs"
                :key="tab.id"
                :ref="getMobileTabButtonRef(tab.id)"
                type="button"
                class="flex h-9 w-auto shrink-0 items-center justify-center gap-1.5 rounded-[14px] px-2.5 transition"
                :class="activeTagId === tab.id ? 'nova-game-tab--active text-white' : 'nova-game-tab--idle text-white/82'"
                @click="scrollToGameSection(tab.id, { manual: true })"
              >
                <img :src="getGameTagIcon(tab.id)" :alt="tab.label" class="h-[15px] w-[15px] shrink-0 opacity-90" />
                <span class="whitespace-nowrap text-[13px] font-medium">{{ tab.label }}</span>
              </button>
            </div>
          </div>

        </div>
      </div>
      <div class="mobile-design-sections">
        <section v-for="section in gameSections" :key="section.id" :ref="getMobileGameSectionRef(section.id)" class="mobile-design-section">
          <header class="mobile-design-section__header">
            <div class="game-section-heading" :style="{ '--heading-color': getGameHeadingColor(section.id) }"><img :src="getGameTagIcon(section.id)" alt=""><div class="game-section-heading__text"><h2>{{ getGameHeadingLabel(section.id, section.label) }}</h2></div></div>
            <div class="mobile-design-actions">
              <NuxtLink :to="getGameTagPagePath(section.id)">View All</NuxtLink>
              <button type="button" aria-label="Previous games" :disabled="!carouselRefs[section.id]?.canScrollPrev" @click="carouselRefs[section.id]?.scrollPrev()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 4.5v15L7 12z" /></svg></button>
              <button type="button" aria-label="Next games" :disabled="!carouselRefs[section.id]?.canScrollNext" @click="carouselRefs[section.id]?.scrollNext()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4.5v15L17 12z" /></svg></button>
            </div>
          </header>
          <GameCarousel :ref="getCarouselRef(section.id)" :items="getDesktopSectionVisibleGames(section)" :loop-clones="false" @reach-end="loadMoreDesktopSectionGames(section)">
            <template #default="{ item }"><div class="mobile-design-game-card"><GameCard :game="item" image-loading="lazy" show-favorite-button /></div></template>
          </GameCarousel>
        </section>
      </div>

    </section>

    <section v-if="shouldRenderDesktopHome" class="nova-desktop-home-top app-content-shell hidden min-[1001px]:block px-4 pt-3 lg:px-6 lg:pt-8">
      <div>
        <div ref="bannerFrameRef" class="nova-main-banner nova-main-banner--desktop group/banner relative overflow-hidden select-none" :class="isCurrentMainBannerInteractive ? 'cursor-pointer' : ''" @mousedown="handleBannerMouseDown" @mouseup="handleBannerMouseUp" @click="handleMainBannerClick" @mouseleave="bannerGestureStartX = null; bannerGestureStartY = null" @touchstart.passive="handleBannerTouchStart" @touchend.passive="handleBannerTouchEnd">
          <Transition :name="mainBannerTransitionName">
            <div
              :key="mainBannerIndex"
              class="absolute inset-0 overflow-hidden"
              :style="currentMainBanner?.desktopImage ? undefined : { background: currentMainBanner?.background }"
            >
              <img
                v-if="currentMainBanner?.desktopImage"
                :src="currentMainBanner.desktopImage"
                :alt="currentMainBanner.title"
                class="absolute inset-0 h-full w-full object-cover"
                :style="{ objectPosition: currentMainBanner.objectPosition || 'center center' }"
                :loading="hasMounted && viewportWidth >= 1001 ? 'eager' : 'lazy'"
                decoding="async"
              >

              <div class="absolute inset-0 opacity-40" style="background: radial-gradient(circle at 72% 22%, rgba(255,255,255,0.52), transparent 18%), radial-gradient(circle at 18% 78%, rgba(255,255,255,0.12), transparent 24%);"></div>
              <div v-if="!currentMainBanner?.desktopImage" class="absolute right-[8%] top-[10%] h-[148px] w-[148px] rounded-full border border-white/16 bg-white/8 sm:right-[11%] sm:h-[208px] sm:w-[208px]"></div>
              <div v-if="!currentMainBanner?.desktopImage" class="absolute right-[16%] bottom-[-10%] h-[120px] w-[120px] rounded-full border border-white/10 bg-white/6 sm:right-[18%] sm:h-[170px] sm:w-[170px]"></div>
              <div v-if="!currentMainBanner?.desktopImage" class="absolute left-[52%] top-[18%] h-[36px] w-[36px] rounded-[10px] border border-white/28 bg-white/88 shadow-[0_12px_24px_rgba(0,0,0,0.18)] sm:left-[48%] sm:h-[50px] sm:w-[50px] sm:rounded-[12px]"></div>
              <div v-if="!currentMainBanner?.desktopImage" class="absolute left-[61%] top-[31%] h-[44px] w-[44px] rounded-[12px] border border-white/28 bg-white/90 shadow-[0_14px_28px_rgba(0,0,0,0.22)] sm:left-[58%] sm:h-[60px] sm:w-[60px] sm:rounded-[14px]"></div>
              <div v-if="!currentMainBanner?.desktopImage" class="absolute left-[71%] top-[17%] h-[52px] w-[52px] rounded-[14px] border border-white/22 bg-white/90 shadow-[0_14px_28px_rgba(0,0,0,0.24)] sm:left-[68%] sm:h-[72px] sm:w-[72px] sm:rounded-[16px]"></div>
              <div v-if="!currentMainBanner?.desktopImage" class="absolute left-[63%] top-[48%] h-[44px] w-[44px] rounded-[12px] border border-white/24 bg-white/92 shadow-[0_14px_28px_rgba(0,0,0,0.24)] sm:left-[61%] sm:top-[46%] sm:h-[60px] sm:w-[60px] sm:rounded-[14px]"></div>
              <div v-if="!currentMainBanner?.desktopImage" class="absolute left-[47%] top-[49%] h-[48px] w-[48px] rounded-[14px] border border-white/18 bg-white/88 shadow-[0_14px_28px_rgba(0,0,0,0.24)] sm:left-[45%] sm:top-[47%] sm:h-[68px] sm:w-[68px] sm:rounded-[16px]"></div>

              <div v-if="!currentMainBanner?.hideCopy" class="relative z-10 flex h-full flex-col justify-center px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
                <div class="inline-flex w-fit items-center gap-2 rounded-[10px] bg-white px-3 py-1 text-[11px] font-black uppercase tracking-[0.02em] text-[#EB22E8] shadow-[0_12px_28px_rgba(0,0,0,0.18)] sm:px-3.5 sm:py-1.5 sm:text-[13px]">
                  <span class="text-[#F74CC5]">✧</span>
                  <span>{{ currentMainBanner?.badge }}</span>
                </div>
                <h1 class="mt-3 max-w-[260px] whitespace-pre-line text-[28px] font-black leading-[0.92] tracking-[-0.05em] text-white drop-shadow-[0_14px_26px_rgba(0,0,0,0.26)] sm:mt-4 sm:max-w-[500px] sm:text-[38px] lg:text-[50px]">
                  {{ currentMainBanner?.title }}
                </h1>
              </div>
            </div>
          </Transition>

          <div v-if="visibleMainBanners.length > 1" class="desktop-main-banner__indicators" aria-label="Choose featured banner">
            <button
              v-for="(banner, index) in visibleMainBanners"
              :key="banner.id"
              :aria-current="mainBannerIndex === index ? 'true' : undefined"
              type="button"
              class="nova-main-banner__indicator"
              :class="{ 'nova-main-banner__indicator--active': mainBannerIndex === index }"
              :aria-label="`Go to banner ${index + 1}`"
              @click.stop="goToMainBanner(index)"
            ></button>
          </div>

          <button type="button" aria-label="Previous banner" class="absolute left-4 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white opacity-0 pointer-events-none transition duration-300 hover:bg-black/55 group-hover/banner:opacity-100 group-hover/banner:pointer-events-auto lg:flex" @click.stop="prevBanner(); restartMainAutoplay()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 4.5v15L7 12z" /></svg>
          </button>
          <button type="button" aria-label="Next banner" class="absolute right-4 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white opacity-0 pointer-events-none transition duration-300 hover:bg-black/55 group-hover/banner:opacity-100 group-hover/banner:pointer-events-auto lg:flex" @click.stop="nextBanner(); restartMainAutoplay()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4.5v15L17 12z" /></svg>
          </button>
        </div>

      </div>

      <div class="nova-desktop-benefits mt-5">
        <div class="nova-desktop-section-kicker">
          <h2>Benefits in motion</h2>
          <NuxtLink to="/promotions" class="nova-section-view-all">View all benefits &gt;</NuxtLink>
        </div>
        <div class="relative">
          <GameCarousel
            :items="desktopPromoShowcaseItems"
            auto-play
            :auto-play-interval="5200"
            :auto-play-items-per-step="1"
            :entry-animation="false"
            :loop-clones="false"
          >
            <template #default="{ item }">
              <button
                type="button"
                class="activity-banner-card activity-banner-card--desktop"
                :data-promo-id="item.id"
                @click="handlePromoShowcaseClick(item)"
                @focus="blurCardFocus"
                @mouseup="blurAfterPointerActivation"
              >
                <img :src="item.image" :alt="item.title" class="activity-banner-card__artwork" loading="eager" decoding="async" draggable="false" />
                <span v-if="item.countdown && item.countdownTone !== 'ready'" class="banner-deadline">{{ item.countdown }}</span>
                <div class="activity-banner-card__content">
                  <div v-if="item.slug === 'savings-safari'" class="banner-progress banner-progress--savings">
                    <span v-if="savingsBannerProgress" class="banner-savings-amount">
                      <strong>{{ savingsBannerProgress.text.split('/')[0] }}</strong>
                      <span>/ {{ savingsBannerProgress.text.split('/')[1] }} <small>SC</small></span>
                    </span>
                    <span v-else class="banner-progress__label">Collect SC as you play</span>
                  </div>
                  <div v-else-if="item.slug === 'carnival-of-rewards'" class="banner-progress banner-progress--carnival">
                    <span class="banner-progress__label">Spin Progress</span>
                    <span class="banner-progress__segments" role="progressbar" aria-label="Spin progress, seven stages" :aria-valuenow="isLoggedIn ? carnivalBannerProgress.reduce((sum, value) => sum + value / 100, 0) : undefined" aria-valuemin="0" aria-valuemax="7">
                      <span v-for="(percent, index) in carnivalBannerProgress" :key="index" class="banner-progress__segment"><span :style="{ width: `${percent}%` }"></span></span>
                    </span>
                  </div>
                  <div class="activity-banner-card__copy">
                    <div class="activity-banner-card__heading">

                      <h3 class="activity-banner-card__title">{{ item.title }}</h3>
                    </div>
                    <p v-if="item.subtitle" class="activity-banner-card__subtitle">{{ item.subtitle }}</p>
                  </div>
                  <div v-if="getBannerActionLabel(item)" class="activity-banner-card__actions">
                    <span class="activity-banner-card__button">
                      {{ getBannerActionLabel(item) }}
                    </span>
                  </div>
                </div>
              </button>
            </template>
          </GameCarousel>

        </div>
      </div>

      <TopGamesRail
        v-if="ENABLE_TOP_GAMES_RENDERING && topGames.length > 0"
        class="mt-2"
        :games="topGames"
        :paused="shouldPauseHomeAmbientAnimations"
      />

      <div class="nova-desktop-tabs-heading flex items-center justify-between gap-3">
        <h2>Explore Games</h2>
        <span>Personalized for you</span>
      </div>
      <div class="nova-desktop-tabs mt-2 flex min-w-0 items-center gap-3 overflow-hidden">
        <button type="button" class="nova-desktop-search" aria-label="Search games" @click="openGameSearchModal">
          <img src="/icons/icon-search.webp" alt="" />
          <span>Search Game</span>
        </button>
        <div
          ref="desktopTabsScrollerRef"
          class="scrollbar-hide drag-scroll inline-flex h-12 min-w-0 flex-[1.18] items-center gap-2 overflow-x-auto rounded-[18px] bg-[#22252D] px-1.5 py-1"
          @pointerdown="startDesktopDragScroll"
          @pointermove="moveDesktopDragScroll"
          @pointerup="finishDesktopDragScroll"
          @pointercancel="finishDesktopDragScroll"
          @lostpointercapture="finishDesktopDragScroll"
          @click.capture="blockDesktopDragClick"
        >
          <button
            v-for="tab in homeGameTabs"
            :key="tab.id"
            type="button"
            class="inline-flex h-10 shrink-0 items-center gap-2 rounded-[14px] px-5 text-[16px] font-medium transition"
            :class="activeTagId === tab.id ? 'nova-game-tab--active text-white' : 'nova-game-tab--idle text-white/82'"
            @click="scrollToGameSection(tab.id, { manual: true })"
          >
            <img :src="getGameTagIcon(tab.id)" :alt="tab.label" class="nova-game-tab__icon shrink-0 opacity-90" />
            <span class="nova-game-tab__copy">
              <strong>{{ tab.label }}</strong>
              <small>{{ tab.gameCount }} games</small>
            </span>
          </button>
        </div>

      </div>
    </section>

    <section v-if="shouldRenderDesktopHome" class="nova-desktop-game-sections app-content-shell hidden min-[1001px]:block px-4 pt-6 lg:px-6">
      <section v-if="gameConfigIsLoading" class="scroll-mt-[112px]">
        <div class="mb-2 flex items-center justify-between gap-4">
          <div class="flex min-w-0 items-center gap-3">
            <img src="/icons/icon-games.svg" alt="Games" class="home-section-icon h-[20px] w-[20px] shrink-0 opacity-95" />
            <div class="min-w-0">
              <h2 class="home-section-title truncate text-[18px] font-black tracking-[-0.02em] text-white">Games</h2>
            </div>
          </div>

          <div class="flex items-center gap-2.5">
            <span class="inline-flex h-10 items-center justify-center rounded-full border border-white/6 bg-[linear-gradient(180deg,#292D37_0%,#1E2128_100%)] px-5 text-[13px] font-semibold tracking-[0.02em] text-white/28">
              Loading
            </span>
            <span class="inline-flex h-10 w-10 rounded-full border border-white/6 bg-[linear-gradient(180deg,#292D37_0%,#1E2128_100%)] opacity-35"></span>
            <span class="inline-flex h-10 w-10 rounded-full border border-white/6 bg-[linear-gradient(180deg,#292D37_0%,#1E2128_100%)] opacity-35"></span>
          </div>
        </div>

        <GameListLoading
          :count="9"
          mode="row"
          class="home-game-loading rounded-[20px] border border-white/6 bg-[#16181E] px-4 py-6"
        />
      </section>

      <TransitionGroup v-if="!gameConfigIsLoading" name="home-content-section">
	        <section
	          v-for="(content, index) in homeContentSections"
	          :key="`desktop-home-content-${content.id}`"
	          :ref="getDesktopContentSectionRef(content, index)"
	          class="home-content-section-shell scroll-mt-[112px]"
	          :class="{ 'home-content-section-shell--desktop-placeholder': !shouldRenderDesktopContent(content, index) }"
	        >
        <template v-if="shouldRenderDesktopContent(content, index)">
        <template v-if="content.kind === 'game'">
        <div class="desktop-game-section-header mb-2 flex items-center justify-between gap-4">
          <div class="game-section-heading flex min-w-0 items-center gap-3" :style="{ '--heading-color': getGameHeadingColor(content.section.id) }">
            <span class="game-section-heading__icon"><img :src="getGameTagIcon(content.section.id)" alt="" class="home-section-icon" /></span>
            <div class="game-section-heading__text min-w-0">
              <h2 class="home-section-title truncate text-[18px] font-black tracking-[-0.02em] text-white">{{ getGameHeadingLabel(content.section.id, content.section.label) }}</h2>
            </div>
          </div>

          <div class="nova-section-actions flex items-center gap-2.5">
            <NuxtLink
              :to="getGameTagRoute(content.section.id)"
              class="nova-section-view-all inline-flex h-10 items-center justify-center px-5 text-[13px] font-semibold text-white/78 transition"
            >
              View All
            </NuxtLink>

            <button
              type="button"
              aria-label="Previous games"
              class="nova-section-arrow inline-flex h-10 w-10 items-center justify-center rounded-full text-white/72 transition"
              :class="carouselRefs[content.section.id]?.canScrollPrev
                ? 'hover:-translate-y-[1px] hover:text-white hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_16px_28px_rgba(0,0,0,0.26)]'
                : 'pointer-events-none opacity-35'"
              :disabled="!carouselRefs[content.section.id]?.canScrollPrev"
              @click="carouselRefs[content.section.id]?.scrollPrev()"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" class="h-[18px] w-[18px]">
                <path fill="currentColor" d="M16.5 4.5v15L7 12z" />
              </svg>
            </button>

            <button
              type="button"
              aria-label="Next games"
              class="nova-section-arrow inline-flex h-10 w-10 items-center justify-center rounded-full text-white/72 transition"
              :class="carouselRefs[content.section.id]?.canScrollNext
                ? 'hover:-translate-y-[1px] hover:text-white hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_16px_28px_rgba(0,0,0,0.26)]'
                : 'pointer-events-none opacity-35'"
              :disabled="!carouselRefs[content.section.id]?.canScrollNext"
              @click="carouselRefs[content.section.id]?.scrollNext()"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" class="h-[18px] w-[18px]">
                <path fill="currentColor" d="M7.5 4.5v15L17 12z" />
              </svg>
            </button>
          </div>
        </div>

        <GameCarousel
          :ref="getCarouselRef(content.section.id)"
          :items="getDesktopSectionVisibleGames(content.section)"
          @reach-end="loadMoreDesktopSectionGames(content.section)"
        >
          <template #default="{ item }">
            <div class="desktop-home-game-card shrink-0">
              <GameCard :game="item" show-favorite-button />
            </div>
          </template>
        </GameCarousel>
        </template>

        </template>

        <div v-else class="desktop-home-section-placeholder" aria-hidden="true">
          <div class="desktop-home-section-placeholder__header">
            <span></span>
            <span></span>
          </div>
          <div class="desktop-home-section-placeholder__cards">
            <span v-for="itemIndex in 8" :key="`desktop-placeholder-${content.id}-${itemIndex}`"></span>
          </div>
        </div>
        </section>
      </TransitionGroup>

      <GameListLoading
        v-if="!gameConfigIsLoading && gameSections.length === 0"
        :count="9"
        mode="row"
        class="home-game-loading rounded-[20px] border border-white/6 bg-[#16181E] px-4 py-6"
      />
    </section>

    <section
      v-if="providers.length"
      :ref="getDesktopDeferredSectionRef('providers')"
      class="providers-showcase hidden pt-6 min-[1001px]:block"
      :class="{ 'providers-showcase--placeholder': !shouldRenderDesktopDeferredSection('providers') }"
    >
      <template v-if="shouldRenderDesktopDeferredSection('providers')">
      <div class="providers-showcase__inner app-content-shell px-3 min-[1001px]:px-4 lg:px-[6px]">
        <div class="desktop-game-section-header mb-3 flex items-center justify-between gap-4">
          <div class="game-section-heading flex items-center gap-3" style="--heading-color: #53c8eb">
            <img src="/icons/tab-provider.svg" alt="Providers" class="home-section-icon h-[18px] w-[18px] shrink-0 opacity-95 min-[1001px]:h-[20px] min-[1001px]:w-[20px]" />
            <div class="game-section-heading__text">
              <h2 class="home-section-title text-[15px] font-black tracking-[-0.02em] text-white min-[1001px]:text-[18px]">Providers</h2>
            </div>
          </div>
          <div class="nova-section-actions flex items-center gap-2.5">
            <NuxtLink
              to="/games?category=ALL"
              class="nova-section-view-all inline-flex h-10 items-center justify-center px-5 text-[13px] font-semibold text-white/78 transition"
            >
              View All
            </NuxtLink>

            <button
              type="button"
              aria-label="Previous providers"
              class="nova-section-arrow inline-flex h-10 w-10 items-center justify-center rounded-full text-white/72 transition"
              :class="providersCarouselRef?.canScrollPrev
                ? 'hover:-translate-y-[1px] hover:text-white hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_16px_28px_rgba(0,0,0,0.26)]'
                : 'pointer-events-none opacity-35'"
              :disabled="!providersCarouselRef?.canScrollPrev"
              @click="providersCarouselRef?.scrollPrev()"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" class="h-[18px] w-[18px]">
                <path fill="currentColor" d="M16.5 4.5v15L7 12z" />
              </svg>
            </button>

            <button
              type="button"
              aria-label="Next providers"
              class="nova-section-arrow inline-flex h-10 w-10 items-center justify-center rounded-full text-white/72 transition"
              :class="providersCarouselRef?.canScrollNext
                ? 'hover:-translate-y-[1px] hover:text-white hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_16px_28px_rgba(0,0,0,0.26)]'
                : 'pointer-events-none opacity-35'"
              :disabled="!providersCarouselRef?.canScrollNext"
              @click="providersCarouselRef?.scrollNext()"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" class="h-[18px] w-[18px]">
                <path fill="currentColor" d="M7.5 4.5v15L17 12z" />
              </svg>
            </button>
          </div>
        </div>
        <GameCarousel ref="providersCarouselRef" :items="providers" :loop-clones="false">
          <template #default="{ item: provider }">
            <NuxtLink
              :to="getGameProviderPagePath(provider)"
              class="provider-card provider-card--desktop group relative flex flex-col items-center justify-center overflow-hidden text-center"
              :class="{ 'provider-card--image-only': getProviderImageSrc(provider) }"
              draggable="false"
              @click.prevent="openProviderGames(provider)"
              @focus="blurCardFocus"
              @dragstart.prevent
            >
              <img
                v-if="getProviderImageSrc(provider)"
                :src="getProviderImageSrc(provider)"
                :alt="provider.name"
                class="provider-card__image"
                loading="lazy"
                decoding="async"
                draggable="false"
              />
              <span v-else class="provider-card__name">{{ provider.name }}</span>
            </NuxtLink>
          </template>
        </GameCarousel>
      </div>
      </template>
      <div v-else class="desktop-standalone-placeholder app-content-shell px-4 lg:px-6" aria-hidden="true"></div>
    </section>


  </div>

  <DailyCheckin
    v-if="activeHomeCheckin"
    ref="dailyCheckinRef"
    v-model:open="showCheckin"
    :cards="checkinCards"
    :countdown-label="checkinCountdownLabel"
    :cta-label="checkinCtaLabel"
    :milestones="checkinExtraRewardDays"
    :milestone-rewards="checkinRewards"
    :interaction-locked="isHomeCheckinOpening || activityInfoPending"
    :is-submitting="checkinSubmitting"
    :pending-day="checkinPendingDay"
    :progress-day="checkinDay"
    :total-days="checkinTotalDays"
    @claim="handleCheckinClaim"
    @close="closeHomeCheckin"
    @cta="closeHomeCheckin"
    @after-leave="afterHomeCheckinLeave"
    @make-up="handleCheckinMakeUp"
  />

  <PromotionBuyModalHost
    v-if="renderedHomePromotionModal"
    :modal="renderedHomePromotionModal"
    :open="showHomePromotionModal && Boolean(activeHomePromotionModal)"
    @activity-updated="handleHomePromotionActivityUpdated"
    @after-leave="afterHomePromotionModalLeave"
    @close="closeHomePromotionModal()"
    @payment-started="handleHomePromotionPaymentStarted"
  />

  <PaymentMethodModal
    :error="paymentMethodsError"
    :loading="paymentMethodsPending"
    :methods="paymentMethods"
    :open="isQuickBuyPaymentMethodModalOpen"
    :pending="Boolean(isQuickBuyPaymentRedirecting || (pendingQuickBuyOrder && isQuickBuyOfferBuying(pendingQuickBuyOrder.sourceOrderId)))"
    @close="closeQuickBuyPaymentMethodModal"
    @select="selectQuickBuyPaymentMethod"
  />
  <PaymentRedirectLock :open="isQuickBuyPaymentRedirecting" />


</template>

<style scoped src="~/assets/css/home-page.css"></style>
