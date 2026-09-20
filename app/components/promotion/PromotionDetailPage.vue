<script setup lang="ts">
import type { Promotion } from '~/mock/promotions'
import DailyCheckin from '~/components/daily/DailyCheckin.vue'
import type { BonusLadderModal as BonusLadderBuyModal, CarnivalRewardsModal as CarnivalRewardsBuyModal } from '~/mock/promotion-modals'
import { getPromotionBuyModalBySlug } from '~/mock/promotion-modals'
import { createDailyCheckinSnapshotFromCycleSignIn, getActivityOrderedCycleSignIn } from '~/api/useActivityInfo'
import { useDailyCheckin } from '~/composables/useDailyCheckin'
import { preloadDailyCheckinSpine, preloadDailyCheckinSpineForOpen, preloadPromotionModalSpine, preloadPromotionModalSpineForOpen } from '~/utils/spineWebcomponents'

const props = defineProps<{
  promo: Promotion
}>()

const brand = useBrand()
const route = useRoute()
const { user } = useAuth()
const { openAuthModal } = useAuthModal()
const { toast } = useToast()
const { activityDetailConfig, activityDisplayConfig, activityInfo, activityInfoPending, claimCycleSignIn, refreshActivityDisplayConfig, refreshActivityInfo } = useActivityInfo()
const { claimRewardBox } = useRewardBox()
const { captureDailyCheckinRewardFlightOrigins, playDailyCheckinRewardFlights } = useDailyCheckinRewardFlights()
const { buildPromotionBuyModal, getConfiguredCycleSignIn, isCycleSignInRuntimeOpen, isPromotionRuntimeOpen, mergeCycleSignInWithDetailConfig, syncDailyCheckinSnapshot } = usePromotionRuntime()
const showBuyModal = ref(false)
const showCheckin = ref(false)
const isDailyCheckinOpening = ref(false)
const activeBuyModal = ref<ReturnType<typeof buildPromotionBuyModal> | null>(null)
const currentCycleSignInActivityId = ref<number | null>(null)
const dailyCheckinRef = ref<InstanceType<typeof DailyCheckin> | null>(null)
let dailyCheckinOpenRequestId = 0
let promotionOpenRequestId = 0
const isLoggedIn = computed(() => Boolean(user.value))
const isDailyCheckInPromo = computed(() => props.promo.slug === 'daily-check-in')
const isTreasureVaultPromo = computed(() => props.promo.slug === 'treasure-vault')
const isBonusLadderPreview = computed(() => import.meta.dev && props.promo.slug === 'bonus-ladder' && route.query.bonusLadderPreview === '1')
const isCarnivalPreview = computed(() => import.meta.dev && props.promo.slug === 'carnival-of-rewards' && route.query.carnivalPreview === '1')

const detailAssetNameBySlug: Record<string, string> = {
  'bonus-ladder': 'bonus_ladder',
  'carnival-of-rewards': 'carnival_of_rewards',
  'daily-check-in': 'check_in',
  'fortune-day-by-day': 'fortune_day_by_day',
  'new-player-gift': 'new_player_gift',
  'savings-safari': 'savings_safari',
  'treasure-vault': 'treasure_vault',
}
const detailCopyBySlug: Record<string, { heroSubtitle: string; title: string; points: string[] }> = {
  'new-player-gift': {
    heroSubtitle: 'Pick a welcome pack made for your first session.',
    title: 'New Player Gift - Start With More',
    points: [
      'Three starter packs are waiting, each with its own mix of GC and bonus SC for a different kind of first session.',
      'Review the GC amount, bonus SC, and recharge requirement shown on each pack before making your choice.',
      'The New Player Gift is a one-time offer; after you confirm a pack, another pack cannot be selected later.',
      'Complete the matching recharge through the purchase flow and the selected reward will be credited to your account.',
    ],
  },
  'daily-check-in': {
    heroSubtitle: 'A little routine, a reward waiting every day.',
    title: 'Daily Check-In - Keep Your Streak Going',
    points: [
      'Open the activity once each day to reveal the reward assigned to that day.',
      'A successful eligible check-in advances your streak and unlocks the next day in sequence.',
      'If a day is missed, the current run resets to Day 1 and the sequence starts over.',
      'Rewards are available only during the event window, so return regularly to complete the series.',
    ],
  },
  'savings-safari': {
    heroSubtitle: 'Turn everyday SC play into a better recharge.',
    title: 'Savings Safari - Build Your Discount',
    points: [
      'Eligible SC play is counted toward your Savings Safari meter; qualifying activity is shown in the popup.',
      'Open the activity panel at any time to review your current progress and the remaining target.',
      'When the target is reached, a limited recharge discount becomes available for your account.',
      'The discount must be used before its expiry or the activity closes, whichever comes first.',
    ],
  },
  'treasure-vault': {
    heroSubtitle: 'There is SC in the vault. Unlock your share.',
    title: 'SC Treasure Vault - Unlock the Reserve',
    points: [
      'Open the vault to see the SC reserve and the reward conditions currently assigned to your account.',
      'Complete the qualifying recharge shown in the activity to activate the reserve offer.',
      'After activation, eligible future recharges gradually convert part of the remaining reserve into claimable SC.',
      'Return whenever a new amount is ready, review the available balance, and claim it before the timer expires.',
    ],
  },
  'fortune-day-by-day': {
    heroSubtitle: 'Twenty days of small wins and bigger surprises.',
    title: 'Fortune Day By Day - Your Reward Run',
    points: [
      'Sign in each day to open the next reward in the 20-day journey and keep your position in the sequence.',
      'The event offers Free, Premium, and Deluxe tracks, with up to 15 reward days available across the tracks.',
      'The Free track starts automatically for every eligible player; no paid track is required to begin.',
      'Premium and Deluxe unlock additional value on eligible days after the corresponding access is activated.',
    ],
  },
  'bonus-ladder': {
    heroSubtitle: 'Climb one reward at a time.',
    title: 'Bonus Ladder - Reach the Next Prize',
    points: [
      'Begin with the first available stage and claim each reward in order to keep moving upward.',
      'Claiming a completed stage unlocks the next rung, while locked stages remain unavailable until their condition is met.',
      'Free stages can be collected as soon as they open and meet the displayed eligibility rule.',
      'Paid stages unlock only after the matching activity purchase is completed and confirmed.',
    ],
  },
  'carnival-of-rewards': {
    heroSubtitle: 'Play your way toward a spin-filled finish.',
    title: 'Carnival of Rewards - Fill the Meter, Take the Spin',
    points: [
      'Qualifying SC wins add progress to the carnival meter; the activity panel shows the next target.',
      'Reach a milestone to unlock a standard spin, then open it to receive its guaranteed result.',
      'Paid milestones add fixed rewards and may unlock an exclusive VIP spin after payment is confirmed.',
      'Return after payment to collect every unlocked reward and use the available spins before the event closes.',
    ],
  },
}
const defaultPromoPageImage = '/images/promos/new_player_gift/page_image.webp'
const defaultPromoPageImageMobile = '/images/promos/new_player_gift/page_image_mobile.webp'
const detailAssetName = computed(() => detailAssetNameBySlug[props.promo.slug])
const promoPageImage = computed(() => detailAssetName.value
  ? `/images/promos/details/${detailAssetName.value}.webp`
  : props.promo.detailImage || defaultPromoPageImage)
const promoPageImageMobile = computed(() => detailAssetName.value
  ? `/images/promos/details/${detailAssetName.value}-mobile.webp`
  : props.promo.detailImageMobile || defaultPromoPageImageMobile)
const buyModal = computed(() => buildPromotionBuyModal(getPromotionBuyModalBySlug(props.promo.slug)))
const detailCopy = computed(() => detailCopyBySlug[props.promo.slug])
const detailHighlights = computed(() => {
  if (props.promo.slug !== 'treasure-vault' || buyModal.value?.kind !== 'treasure-vault') {
    return props.promo.highlights
  }

  const modal = buyModal.value
  return [
    {
      label: 'Reward rule',
      text: `Receive ${modal.initialRewardLabel} SC immediately after activation. Eligible recharges then return ${modal.rateLabel} as claimable SC until the ${modal.reserveLabel} SC reserve is used.`,
    },
    ...props.promo.highlights,
  ]
})

function normalizeDetailText(text: string) {
  return text
    .replace(/\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const detailItems = computed(() => {
  if (detailCopy.value) return detailCopy.value.points

  const items = [...props.promo.paragraphs]

  if (props.promo.detailVariant === 'rules') {
    items.push(...detailHighlights.value.map(highlight => `${highlight.label}: ${highlight.text}`))
  }

  return items
    .map(normalizeDetailText)
    .filter(Boolean)
    .slice(0, 5)
})

const detailParagraphs = computed(() => {
  const items = detailItems.value
  return detailAssetName.value
    ? [items.slice(0, 2).join(' '), items.slice(2, 4).join(' '), ...items.slice(4)].filter(Boolean)
    : items
})

const {
  cards: checkinCards,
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
      if (!activityId) throw new Error('Check-in activity is unavailable.')

      const result = await claimCycleSignIn(activityId)
      const claimedCycleSignIn = result.cycleSignIn
        ? mergeCycleSignInWithDetailConfig(result.cycleSignIn, activityDetailConfig.value)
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

async function openDailyCheckin() {
  if (!user.value) {
    openAuthModal('register')
    return
  }

  const requestId = ++dailyCheckinOpenRequestId
  isDailyCheckinOpening.value = true
  const cachedCycleSignIn = getConfiguredCycleSignIn(activityInfo.value)
  if (cachedCycleSignIn) {
    currentCycleSignInActivityId.value = cachedCycleSignIn.activityId
    const cachedSnapshot = createDailyCheckinSnapshotFromCycleSignIn(
      mergeCycleSignInWithDetailConfig(cachedCycleSignIn, activityDetailConfig.value),
    )
    if (cachedSnapshot) applyCheckinSnapshotPatch(cachedSnapshot)
    showCheckin.value = true
  }
  void preloadDailyCheckinSpineForOpen().catch(() => false)
  void preloadDailyCheckinSpine().catch(() => false)

  void syncDailyCheckinSnapshot().then((result) => {
    if (requestId !== dailyCheckinOpenRequestId) return

    const activityId = result?.activityId || null
    if (!activityId || !isCycleSignInRuntimeOpen({ activityId, activityInfoState: result?.info, displayConfigs: result?.displayConfigs })) {
      currentCycleSignInActivityId.value = null
      showCheckin.value = false
      toast('Daily check-in is unavailable right now.', 'info')
      return
    }

    currentCycleSignInActivityId.value = activityId
    if (result?.checkinSnapshot) applyCheckinSnapshotPatch(result.checkinSnapshot)
    showCheckin.value = true
  }).catch(() => {
    if (requestId !== dailyCheckinOpenRequestId) return
    currentCycleSignInActivityId.value = null
    showCheckin.value = false
    toast('Daily check-in is unavailable right now.', 'info')
  }).finally(() => {
    if (requestId === dailyCheckinOpenRequestId) isDailyCheckinOpening.value = false
  })
}

function closeDailyCheckin() {
  dailyCheckinOpenRequestId += 1
  isDailyCheckinOpening.value = false
  showCheckin.value = false
}

async function refreshOpenPromotionModal(
  requestId: number,
  baseModal: ReturnType<typeof getPromotionBuyModalBySlug>,
) {
  const [nextActivityInfo, nextActivityConfigState] = await Promise.all([
    refreshActivityInfo().catch(() => activityInfo.value),
    refreshActivityDisplayConfig().catch(() => ({
      details: activityDetailConfig.value,
      display: [],
    })),
  ])
  if (requestId !== promotionOpenRequestId || !showBuyModal.value) return

  const activityId = baseModal?.id
    ? nextActivityConfigState.display.find(config => config.id === baseModal.id)?.id || baseModal.id
    : undefined

  if (!isPromotionRuntimeOpen(baseModal, { activityId, activityInfoState: nextActivityInfo, displayConfigs: nextActivityConfigState.display })) {
    showBuyModal.value = false
    activeBuyModal.value = null
    toast('This promotion is not available right now.', 'info')
    return
  }

  const refreshedModal = buildPromotionBuyModal(baseModal, {
    activityInfoState: nextActivityInfo,
    detailConfigs: nextActivityConfigState.details,
    displayConfigs: nextActivityConfigState.display,
  })

  if (refreshedModal) activeBuyModal.value = refreshedModal
}

async function handlePrimaryAction() {
  if (openBonusLadderPreview() || openCarnivalPreview()) return

  if (!user.value) {
    openAuthModal('register')
    return
  }

  if (isDailyCheckInPromo.value) {
    await openDailyCheckin()
    return
  }

  const baseModal = getPromotionBuyModalBySlug(props.promo.slug)
  if (baseModal) {
    if (showBuyModal.value) return

    const requestId = ++promotionOpenRequestId
    const initialModal = buildPromotionBuyModal(baseModal, {
      activityInfoState: activityInfo.value,
      detailConfigs: activityDetailConfig.value,
      displayConfigs: activityDisplayConfig.value,
    }) ?? buyModal.value ?? baseModal

    activeBuyModal.value = initialModal
    showBuyModal.value = true
    void preloadPromotionModalSpineForOpen(initialModal.kind).catch(() => false)
    void preloadPromotionModalSpine(initialModal.kind).catch(() => false)
    void refreshOpenPromotionModal(requestId, baseModal)
    return
  }

  await navigateTo(props.promo.ctaPath)
}

useSeoMeta({
  title: `${props.promo.title} | Promotions | ${brand.name}`,
  description: props.promo.subtitle,
})

function refreshPromotionDisplayConfig() {
  if (!isLoggedIn.value) return

  void refreshActivityDisplayConfig().catch(() => {
    // 详情页保留本地展示兜底，活动真实数据失败不阻塞页面浏览。
  })
}

function openBonusLadderPreview() {
  if (!isBonusLadderPreview.value) return false

  activeBuyModal.value = {
    activityId: 1006,
    closeLabel: 'Close Bonus Ladder',
    endAt: Math.floor(Date.now() / 1000) + 123456,
    id: 1006,
    kind: 'bonus-ladder',
    periodId: 'preview',
    remainingSeconds: 123456,
    startAt: Math.floor(Date.now() / 1000) - 3600,
    nodes: [
      { id: 1, cost: 0, condition: 0, rewards: [{ type: 1, num: 3500 }, { type: 2, num: 12 }, { type: 3, num: 1 }], locked: false, paid: false, claimed: false, claimable: true },
      { id: 2, cost: 499, condition: 1, rewards: [{ type: 1, num: 3500 }, { type: 2, num: 12 }, { type: 3, num: 1 }], locked: true, paid: false, claimed: false, claimable: false },
      { id: 3, cost: 0, condition: 2, rewards: [{ type: 1, num: 3500 }, { type: 2, num: 12 }, { type: 3, num: 1 }], locked: true, paid: false, claimed: false, claimable: false },
      { id: 4, cost: 499, condition: 3, rewards: [{ type: 1, num: 3500 }, { type: 2, num: 12 }, { type: 3, num: 1 }], locked: true, paid: false, claimed: false, claimable: false },
      { id: 5, cost: 0, condition: 4, rewards: [{ type: 1, num: 3500 }, { type: 2, num: 12 }, { type: 3, num: 1 }], locked: true, paid: false, claimed: false, claimable: false },
      { id: 6, cost: 499, condition: 5, rewards: [{ type: 1, num: 3500 }, { type: 2, num: 12 }, { type: 3, num: 1 }], locked: true, paid: false, claimed: false, claimable: false },
    ],
  } satisfies BonusLadderBuyModal
  showBuyModal.value = true
  return true
}

function openCarnivalPreview() {
  if (!isCarnivalPreview.value) return false

  const now = Math.floor(Date.now() / 1000)
  activeBuyModal.value = {
    activityId: 1007,
    closeLabel: 'Close Carnival of Rewards',
    id: 1007,
    kind: 'carnival-of-rewards',
    activity: {
      activityId: 1007,
      completed: false,
      endAt: now + 432000,
      nodes: [
        { processId: 1, process: 10, rawProcess: 1000, cost: 0, rawCost: 0, fixedRewards: [], locked: false, paid: false, claimed: false, claimable: false },
        { processId: 2, process: 20, rawProcess: 2000, cost: 0, rawCost: 0, fixedRewards: [], locked: false, paid: false, claimed: false, claimable: false },
        { processId: 3, process: 40, rawProcess: 4000, cost: 0, rawCost: 0, fixedRewards: [], locked: false, paid: false, claimed: false, claimable: false },
        { processId: 4, process: 100, rawProcess: 10000, cost: 19.99, rawCost: 1999, fixedRewards: [{ type: 1, num: 8000 }, { type: 2, num: 20 }], locked: false, paid: true, claimed: false, claimable: true },
        { processId: 5, process: 160, rawProcess: 16000, cost: 34.99, rawCost: 3499, fixedRewards: [{ type: 1, num: 16000 }, { type: 2, num: 35 }], locked: false, paid: false, claimed: false, claimable: false },
        { processId: 6, process: 220, rawProcess: 22000, cost: 45.99, rawCost: 4599, fixedRewards: [{ type: 1, num: 25000 }, { type: 2, num: 46 }], locked: true, paid: false, claimed: false, claimable: false },
        { processId: 7, process: 280, rawProcess: 28000, cost: 59.99, rawCost: 5999, fixedRewards: [{ type: 1, num: 50000 }, { type: 2, num: 60 }], locked: true, paid: false, claimed: false, claimable: false },
      ],
      normalSpinEarned: 4,
      normalSpinRemaining: 2,
      normalSpinUsed: 2,
      open: true,
      periodId: 'preview',
      premiumSpins: [{ processId: 4, spinId: 'preview:4' }],
      progress: 100,
      progressTarget: 280,
      rawProgress: 10000,
      rawProgressTarget: 28000,
      remainingSeconds: 432000,
      startAt: now - 86400,
    },
  } satisfies CarnivalRewardsBuyModal
  showBuyModal.value = true
  return true
}

async function handleCheckinClaim(day: number) {
  const reward = checkinRewards.value[day]
  const rewardFlightOrigins = captureDailyCheckinRewardFlightOrigins(dailyCheckinRef.value, day)
  const checkedIn = await claimDay(day)
  if (!checkedIn) return

  void playDailyCheckinRewardFlights(reward, rewardFlightOrigins, { day, provider: dailyCheckinRef.value })
  void claimRewardBox({ animate: false, force: true, showOriginBase: false, silent: true }).catch(() => {})
}

async function handleCheckinMakeUp(day: number) {
  await makeUpDay(day)
}

async function handlePromotionPaymentStarted(payload: { activityId?: number; kind: string }) {
  showBuyModal.value = false
  activeBuyModal.value = null

  if (payload.kind !== 'new-player-gift') return

  const nextActivityInfo = await refreshActivityInfo({ replace: true }).catch(() => activityInfo.value)
  const baseModal = getPromotionBuyModalBySlug(props.promo.slug)
  const activityId = payload.activityId || baseModal?.id

  if (!isPromotionRuntimeOpen(baseModal, { activityId, activityInfoState: nextActivityInfo, displayConfigs: activityDisplayConfig.value })) {
    await navigateTo('/', { replace: true })
  }
}

watch(isLoggedIn, (loggedIn) => {
  if (loggedIn) refreshPromotionDisplayConfig()
})

watch(() => props.promo.slug, async () => {
  dailyCheckinOpenRequestId += 1
  promotionOpenRequestId += 1
  showBuyModal.value = false
  showCheckin.value = false
  activeBuyModal.value = null
  currentCycleSignInActivityId.value = null

  await nextTick()
  if (openBonusLadderPreview() || openCarnivalPreview()) return
  refreshPromotionDisplayConfig()
})

onMounted(() => {
  if (openBonusLadderPreview()) return
  if (openCarnivalPreview()) return
  refreshPromotionDisplayConfig()
})
</script>

<template>
  <section
    class="promo-detail-page promo-copy-locked"
    :class="{ 'promo-detail-page--artwork': detailAssetName }"
    @copy.prevent
    @cut.prevent
    @contextmenu.prevent
    @dragstart.prevent
  >
    <div class="promo-detail-shell">
      <NuxtLink to="/promotions" class="promo-detail-back" aria-label="Back to promotions">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m15 5-7 7 7 7" />
        </svg>
        <span>BACK</span>
      </NuxtLink>

      <section class="promo-detail-hero promo-detail-stage-in" :class="{ 'promo-detail-hero--artwork': detailAssetName }" aria-labelledby="promotion-detail-title">
        <picture>
          <source :srcset="promoPageImage" media="(min-width: 1001px)" :width="detailAssetName ? 1585 : undefined" :height="detailAssetName ? 305 : undefined" />
          <img
            :src="promoPageImageMobile"
            :width="detailAssetName ? 407 : undefined"
            :height="detailAssetName ? 140 : undefined"
            alt=""
            class="promo-detail-hero__image"
            draggable="false"
          />
        </picture>

        <h1 v-if="detailAssetName" id="promotion-detail-title" class="sr-only">{{ promo.title }}</h1>
        <div v-else class="promo-detail-hero__copy">
          <h1 id="promotion-detail-title" class="promo-detail-hero__title">
            {{ promo.title }}
          </h1>
          <p class="promo-detail-hero__subtitle">
            {{ detailCopy?.heroSubtitle || promo.cardSubtitle || promo.subtitle }}
          </p>
        </div>
      </section>

      <article class="promo-detail-article promo-detail-stage-in">
        <h2 class="promo-detail-article__title promo-detail-copy-in">
          {{ isDailyCheckInPromo ? 'Daily surprise, every day!' : detailCopy?.heroSubtitle || promo.contentTitle }}
        </h2>

        <div v-if="detailAssetName" class="promo-detail-description">
          <p v-for="paragraph in detailParagraphs" :key="paragraph">{{ paragraph }}</p>
        </div>
        <ul v-else class="promo-detail-points">
          <li
            v-for="(item, index) in detailItems"
            :key="`${promo.slug}-detail-${index}`"
            class="promo-detail-point promo-detail-copy-in"
            :style="{ '--promo-detail-copy-delay': `${420 + index * 72}ms` }"
          >
            <span class="promo-detail-point__icon" aria-hidden="true">
              <svg v-if="index % 5 === 0" viewBox="0 0 24 24">
                <path d="m12 3 2.7 5.47 6.03.88-4.36 4.25 1.03 6-5.4-2.84-5.4 2.84 1.03-6-4.36-4.25 6.03-.88L12 3Z" />
              </svg>
              <svg v-else-if="index % 5 === 1" viewBox="0 0 24 24">
                <ellipse cx="12" cy="6" rx="7" ry="3" />
                <path d="M5 6v5c0 1.66 3.13 3 7 3s7-1.34 7-3V6M5 11v5c0 1.66 3.13 3 7 3s7-1.34 7-3v-5" />
              </svg>
              <svg v-else-if="index % 5 === 2" viewBox="0 0 24 24">
                <path d="M14.6 5.4c2.35-2.35 4.86-2.46 5.96-2.43.03 1.1-.08 3.61-2.43 5.96l-5.46 5.46-4.07-4.07 6-4.92Z" />
                <path d="m8.6 10.32-3.37.82-2.19 2.19 4.07 1.1m5.56-.04-1.1 4.07 2.19-2.19.82-3.37M8.1 16.9l-3 3m5-2-2 3" />
                <circle cx="16.1" cy="6.9" r="1.35" />
              </svg>
              <svg v-else-if="index % 5 === 3" viewBox="0 0 24 24">
                <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
                <path d="M7.5 3v5M16.5 3v5M3.5 10h17" />
              </svg>
              <svg v-else viewBox="0 0 24 24">
                <path d="m12 3 7 6-7 12L5 9l7-6Z" />
                <path d="m5 9 7 3 7-3M12 3v9" />
              </svg>
            </span>
            <p>{{ item }}</p>
          </li>
        </ul>

        <div
          v-if="promo.ctaLabel"
          class="promo-detail-cta-in promo-detail-article__action"
        >
          <button
            type="button"
            class="promo-detail-cta"
            @click="handlePrimaryAction()"
          >
            {{ promo.ctaLabel }}
          </button>
        </div>
      </article>
    </div>

    <PromotionBuyModalHost
      v-if="activeBuyModal || buyModal"
      :modal="activeBuyModal || buyModal"
      :open="showBuyModal"
      @close="showBuyModal = false"
      @payment-started="handlePromotionPaymentStarted"
    />

    <DailyCheckin
      v-if="isDailyCheckInPromo"
      ref="dailyCheckinRef"
      v-model:open="showCheckin"
      :cards="checkinCards"
      :cta-label="checkinCtaLabel"
      :milestones="checkinExtraRewardDays"
      :milestone-rewards="checkinRewards"
      :interaction-locked="isDailyCheckinOpening || activityInfoPending"
      :is-submitting="checkinSubmitting"
      :pending-day="checkinPendingDay"
      :progress-day="checkinDay"
      :total-days="checkinTotalDays"
      @claim="handleCheckinClaim"
      @close="closeDailyCheckin"
      @cta="closeDailyCheckin"
      @make-up="handleCheckinMakeUp"
    />
  </section>
</template>

<style scoped>
.promo-detail-page {
  min-height: calc(100vh - 88px);
  min-height: calc(100dvh - 88px);
}

.promo-detail-shell {
  position: relative;
  width: min(var(--app-content-max, 1440px), calc(100% - 32px));
  margin: 0 auto;
  padding: 76px 0 72px;
}

.promo-detail-back {
  position: absolute;
  top: 24px;
  left: 0;
  display: inline-flex;
  height: 36px;
  align-items: center;
  gap: 7px;
  border: 1px solid rgba(48, 222, 255, 0.38);
  border-radius: 11px;
  background: rgba(7, 24, 54, 0.82);
  padding: 0 14px 0 10px;
  color: rgba(224, 240, 255, 0.82);
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
  transition: border-color 180ms ease, color 180ms ease, background 180ms ease;
}

.promo-detail-back svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.2;
}

.promo-detail-back:hover,
.promo-detail-back:focus-visible {
  border-color: rgba(78, 237, 255, 0.78);
  background: rgba(10, 37, 78, 0.94);
  color: #fff;
}

.promo-detail-stage-in {
  animation: promo-detail-stage-rise 780ms cubic-bezier(0.2, 0.72, 0.24, 1) both;
  will-change: opacity, transform, filter;
}

.promo-detail-hero {
  position: relative;
  width: 100%;
  aspect-ratio: 5840 / 1024;
  overflow: hidden;
  border: 2px solid rgba(226, 226, 255, 0.92);
  border-radius: 24px;
  background: #21116f;
  box-shadow:
    0 8px 18px rgba(132, 96, 255, 0.26),
    0 18px 46px rgba(0, 0, 0, 0.28);
  animation-delay: 150ms;
  transform-origin: 50% 62%;
}

.promo-detail-hero picture,
.promo-detail-hero__image {
  display: block;
  width: 100%;
  height: 100%;
}

.promo-detail-hero__image {
  object-fit: cover;
  object-position: center;
}

.promo-detail-hero__copy {
  position: absolute;
  z-index: 3;
  top: 50%;
  left: 5.1%;
  width: 55%;
  transform: translateY(-48%);
  pointer-events: none;
}

.promo-detail-hero__title {
  max-width: 100%;
  background: linear-gradient(180deg, #fff13d 0%, #ffbd1d 46%, #ff8b17 100%);
  background-clip: text;
  color: #ffbd1d;
  font-family: var(--font-display-condensed);
  font-size: 64px;
  font-weight: 400;
  line-height: 1.04;
  text-wrap: balance;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 3px 0 rgba(122, 35, 5, 0.32)) drop-shadow(0 7px 10px rgba(75, 5, 74, 0.34));
  text-shadow: none;
}

.promo-detail-hero__subtitle {
  margin-top: 34px;
  color: rgba(248, 249, 255, 0.92);
  font-size: 27px;
  font-weight: 500;
  line-height: 1.2;
  text-shadow: 0 2px 8px rgba(14, 0, 53, 0.72);
}

.promo-detail-article {
  position: relative;
  min-height: 520px;
  margin-top: 28px;
  border: 2px solid transparent;
  border-radius: 26px;
  background:
    linear-gradient(90deg, rgba(2, 12, 35, 0.98) 0%, rgba(9, 10, 38, 0.97) 52%, rgba(29, 4, 46, 0.96) 100%) padding-box,
    linear-gradient(90deg, #08ddff 0%, #5964ff 48%, #fb16c9 100%) border-box;
  padding: 48px 48px 46px;
  box-shadow:
    0 18px 48px rgba(0, 0, 0, 0.28),
    0 0 24px rgba(65, 73, 255, 0.08);
  animation-delay: 280ms;
  transform-origin: 50% 0;
}

.promo-detail-article__title {
  color: #f7f5ff;
  font-size: 31px;
  font-weight: 800;
  line-height: 1.22;
}

.promo-detail-points {
  display: grid;
  max-width: 1160px;
  gap: 16px;
  margin-top: 28px;
}

.promo-detail-point {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 20px;
  color: rgba(223, 225, 241, 0.92);
  font-size: 19px;
  font-weight: 400;
  line-height: 1.42;
}

.promo-detail-point__icon {
  display: inline-flex;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(0, 224, 255, 0.72);
  border-radius: 11px;
  background: linear-gradient(145deg, rgba(0, 184, 230, 0.2), rgba(19, 65, 116, 0.42));
  color: #15e5ff;
  box-shadow: inset 0 1px 1px rgba(191, 251, 255, 0.1), 0 0 12px rgba(0, 217, 255, 0.08);
}

.promo-detail-point__icon svg {
  width: 24px;
  height: 24px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.promo-detail-article__action {
  margin-top: 34px;
}

.promo-detail-cta {
  display: inline-flex;
  min-width: 190px;
  height: 52px;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 14px;
  background: linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 47.62%, #ff2bd6 95.24%);
  padding: 0 28px;
  color: #fff;
  cursor: pointer;
  font-family: var(--font-heading);
  font-size: 18px;
  font-weight: 800;
  line-height: 1;
  box-shadow: 0 2px 3px rgba(255, 255, 255, 0.22) inset, 2px 2px 8px rgba(255, 5, 173, 0.42);
  transition: filter 180ms ease, box-shadow 180ms ease;
}

.promo-detail-cta:hover {
  filter: brightness(1.1);
  box-shadow: 0 2px 3px rgba(255, 255, 255, 0.3) inset, 0 0 18px rgba(56, 224, 255, 0.24), 3px 3px 11px rgba(255, 5, 173, 0.52);
}

.promo-detail-cta:focus-visible {
  outline: 2px solid rgba(171, 246, 255, 0.94);
  outline-offset: 3px;
}

.promo-detail-copy-in {
  animation: promo-detail-copy-spark 620ms cubic-bezier(0.2, 0.72, 0.24, 1) both;
  animation-delay: var(--promo-detail-copy-delay, 360ms);
  will-change: opacity, transform;
}

.promo-detail-cta-in {
  animation: promo-detail-cta-pop 660ms cubic-bezier(0.2, 0.72, 0.24, 1) 720ms both;
  transform-origin: 0 50%;
  will-change: opacity, transform, filter;
}

@keyframes promo-detail-stage-rise {
  0% {
    opacity: 0;
    filter: saturate(0.78) brightness(0.72);
    transform: translate3d(0, 30px, 0) rotateX(10deg) rotateZ(-0.55deg) scale(0.97);
  }

  100% {
    opacity: 1;
    filter: saturate(1) brightness(1);
    transform: translate3d(0, 0, 0) rotateX(0) rotateZ(0) scale(1);
  }
}

@keyframes promo-detail-copy-spark {
  0% {
    opacity: 0;
    transform: translate3d(-10px, 18px, 0) rotateZ(-0.5deg);
  }

  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0) rotateZ(0);
  }
}

@keyframes promo-detail-cta-pop {
  0% {
    opacity: 0;
    filter: brightness(0.86);
    transform: translate3d(0, 16px, 0) scale(0.88);
  }

  100% {
    opacity: 1;
    filter: brightness(1);
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@media (min-width: 1001px) and (max-width: 1599px) {
  .promo-detail-hero__title {
    font-size: 54px;
  }

  .promo-detail-hero__subtitle {
    margin-top: 26px;
    font-size: 23px;
  }
}

@media (min-width: 1001px) and (max-width: 1199px) {
  .promo-detail-hero__title {
    font-size: 46px;
  }

  .promo-detail-hero__subtitle {
    margin-top: 18px;
    font-size: 20px;
  }
}

@media (max-width: 1000px) {
  .promo-detail-page {
    min-height: 0;
  }

  .promo-detail-shell {
    width: calc(100% - 24px);
    padding: 18px 0 16px;
  }

  .promo-detail-back {
    position: relative;
    top: auto;
    left: auto;
    width: max-content;
    height: 34px;
    margin-bottom: 12px;
    border-radius: 10px;
    padding: 0 12px 0 9px;
    font-size: 11px;
  }

  .promo-detail-hero {
    aspect-ratio: 1724 / 592;
    border-width: 1px;
    border-radius: 14px;
    box-shadow: 0 8px 24px rgba(48, 23, 132, 0.34);
  }

  .promo-detail-hero__copy {
    left: 4.8%;
    width: 54%;
  }

  .promo-detail-hero__title {
    background: linear-gradient(180deg, #fff9a8 0%, #ffd84a 52%, #ff9d22 100%);
    background-clip: text;
    color: transparent;
    font-size: 26px;
    line-height: 1;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    filter: drop-shadow(0 2px 0 rgba(122, 35, 5, 0.34)) drop-shadow(0 4px 8px rgba(75, 5, 74, 0.28));
    text-shadow: none;
  }

  .promo-detail-hero__subtitle {
    margin-top: 10px;
    font-size: 12px;
    line-height: 1.22;
  }

  .promo-detail-article {
    min-height: 0;
    margin-top: 16px;
    border-width: 1px;
    border-radius: 16px;
    padding: 22px 18px 20px;
  }

  .promo-detail-article__title {
    font-size: 21px;
    line-height: 1.25;
  }

  .promo-detail-points {
    gap: 14px;
    margin-top: 20px;
  }

  .promo-detail-point {
    align-items: flex-start;
    gap: 12px;
    font-size: 14px;
    line-height: 1.45;
  }

  .promo-detail-point__icon {
    width: 34px;
    height: 34px;
    flex-basis: 34px;
    border-radius: 9px;
  }

  .promo-detail-point__icon svg {
    width: 20px;
    height: 20px;
  }

  .promo-detail-article__action {
    margin-top: 24px;
  }

  .promo-detail-cta {
    width: 100%;
    min-width: 0;
    height: 52px;
    border-radius: 14px;
    font-size: 17px;
  }
}

.promo-detail-hero--artwork {
  aspect-ratio: auto;
  overflow: visible;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.promo-detail-hero--artwork picture,
.promo-detail-hero--artwork .promo-detail-hero__image {
  height: auto;
}

.promo-detail-hero--artwork .promo-detail-hero__image {
  object-fit: contain;
}

.promo-detail-page--artwork .promo-detail-back { display: none; }
.promo-detail-page--artwork .promo-detail-shell {
  width: min(1180px, calc(100% - 48px));
  padding: 24px 0 72px;
}
.promo-detail-page--artwork .promo-detail-article {
  min-height: 0;
  margin-top: 16px;
  padding: 0 1.3%;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
.promo-detail-page--artwork .promo-detail-article__title { font: 400 28px/1.3 var(--font-body); }
.promo-detail-description { margin-top: 16px; color: #829acb; font: 400 20px/1.6 var(--font-body); }
.promo-detail-description p { margin: 0; }
.promo-detail-description p + p { margin-top: 12px; }
.promo-detail-page--artwork .promo-detail-points { max-width: none; gap: 8px; margin-top: 16px; }
.promo-detail-page--artwork .promo-detail-point { color: #829acb; font: 400 18px/1.5 var(--font-body); }
.promo-detail-page--artwork .promo-detail-point__icon { display: none; }
.promo-detail-page--artwork .promo-detail-article__action { display: flex; justify-content: center; margin-top: 36px; }
.promo-detail-page--artwork .promo-detail-cta {
  width: 280px;
  min-width: 0;
  height: 48px;
  border: 1px solid #c785f0;
  border-radius: 8px;
  background: linear-gradient(180deg, #d743ee, #8525e0 48%, #6419d9);
  box-shadow: inset 0 2px 4px #f0a5ff99, 0 0 12px #a351de66;
  font: 500 24px/1 var(--font-body);
  text-transform: none;
}
@media (max-width: 1000px) {
  .promo-detail-page--artwork .promo-detail-shell { width: calc(100% - 16px); padding: 12px 0 40px; }
  /* The mobile artwork's frame runs from x=9 to x=395 on a 407px canvas.
     Match that frame to the text column; allow glow and decorations outside. */
  .promo-detail-page--artwork .promo-detail-hero { width: calc(100% - 8px); margin-inline: 4px; }
  .promo-detail-page--artwork .promo-detail-hero__image { width: 105.4404145%; max-width: none; margin-left: -2.3316062%; }
  .promo-detail-page--artwork .promo-detail-article { margin-top: 14px; padding-inline: 4px; }
  .promo-detail-page--artwork .promo-detail-article__title { font-size: 21px; }
  .promo-detail-description { margin-top: 14px; font-size: 16px; line-height: 1.6; }
  .promo-detail-page--artwork .promo-detail-point { font-size: 16px; line-height: 1.5; }
  .promo-detail-page--artwork .promo-detail-points { margin-top: 14px; }
  .promo-detail-page--artwork .promo-detail-cta { width: 74%; height: 46px; font-size: 22px; }
  .promo-detail-page--artwork .promo-detail-article__action { margin-top: 28px; }
}

@media (prefers-reduced-motion: reduce) {
  .promo-detail-stage-in,
  .promo-detail-copy-in,
  .promo-detail-cta-in {
    animation: none !important;
  }
}
</style>
