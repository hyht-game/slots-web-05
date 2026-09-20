<script setup lang="ts">
import type { HeaderWalletType } from '~/composables/useHeaderWallet'

const props = defineProps<{
  rank: number
}>()

const { user } = useAuth()
const { activeWallet } = useHeaderWallet()

const TICKER_PRESETS = [
  { gc: 86_864_280, sc: 1_286_842.50 },
  { gc: 69_316_820, sc: 913_286.20 },
  { gc: 57_247_580, sc: 769_864.40 },
] as const

const preset = TICKER_PRESETS[Math.min(Math.max(props.rank - 1, 0), TICKER_PRESETS.length - 1)]!
const gcValue = ref<number>(preset.gc)
const scValue = ref<number>(preset.sc)
const displayedValue = ref('')
const displayedInteger = computed(() => displayedValue.value.split('.')[0] || '')
const displayedFraction = computed(() => displayedValue.value.includes('.') ? `.${displayedValue.value.split('.')[1]}` : '')
const tickerRef = ref<HTMLElement | null>(null)
const isTickerInViewport = ref(false)
const gcFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const scFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
})

let tickerTimer: number | null = null
let stopCurrencyWatch: (() => void) | null = null
let stopTickerElementWatch: (() => void) | null = null
let stopValueWatch: (() => void) | null = null
let visibilityObserver: IntersectionObserver | null = null

const formattedGc = computed(() => gcFormatter.format(gcValue.value))
const formattedSc = computed(() => scFormatter.format(scValue.value))
const visibleCurrency = computed<HeaderWalletType | null>(() => {
  if (!user.value) return null
  return activeWallet.value === 'GC' || activeWallet.value === 'SC' ? activeWallet.value : null
})
const visibleIcon = computed(() => visibleCurrency.value ? `/icons/icon-${visibleCurrency.value.toLowerCase()}.webp` : '')
const visibleValue = computed(() => {
  if (visibleCurrency.value === 'GC') return formattedGc.value
  return formattedSc.value
})
function randomDelta(minimum: number, maximum: number) {
  const magnitude = minimum + Math.random() * (maximum - minimum)
  return Math.random() < 0.3 ? -magnitude : magnitude
}

function clearTickerTimer() {
  if (tickerTimer === null) return
  window.clearTimeout(tickerTimer)
  tickerTimer = null
}

function updateDisplayedValueFromRight(targetValue: string) {
  displayedValue.value = targetValue
}

function scheduleUpdate() {
  clearTickerTimer()
  const currency = visibleCurrency.value
  if (!currency || !isTickerInViewport.value) return

  const isMobile = window.matchMedia('(max-width: 1000px)').matches
  const delay = isMobile
    ? currency === 'GC'
      ? 75 + Math.round(Math.random() * 30)
      : 85 + Math.round(Math.random() * 35)
    : currency === 'GC'
      ? 55 + Math.round(Math.random() * 25)
      : 65 + Math.round(Math.random() * 30)

  tickerTimer = window.setTimeout(() => {
    if (!document.hidden && visibleCurrency.value === currency) {
      if (currency === 'GC') {
        const delta = Math.round(randomDelta(6_000, 24_000))
        gcValue.value = Math.max(100_000, gcValue.value + delta)
      }
      else {
        const delta = randomDelta(140, 420)
        scValue.value = Math.max(2_000, Math.round((scValue.value + delta) * 100) / 100)
      }
    }

    scheduleUpdate()
  }, delay)
}

function startVisibilityTracking() {
  visibilityObserver?.disconnect()
  visibilityObserver = null

  const ticker = tickerRef.value
  if (!ticker) {
    isTickerInViewport.value = false
    clearTickerTimer()
    return
  }
  if (!('IntersectionObserver' in window)) {
    isTickerInViewport.value = true
    scheduleUpdate()
    return
  }

  visibilityObserver = new IntersectionObserver(([entry]) => {
    isTickerInViewport.value = entry?.isIntersecting ?? false
    if (isTickerInViewport.value) scheduleUpdate()
    else {
      clearTickerTimer()
    }
  }, { rootMargin: '120px 0px', threshold: 0.01 })
  visibilityObserver.observe(ticker)
}

onMounted(() => {
  stopTickerElementWatch = watch(tickerRef, startVisibilityTracking, { flush: 'post', immediate: true })

  stopCurrencyWatch = watch(visibleCurrency, (currency) => {
    displayedValue.value = currency ? visibleValue.value : ''
    scheduleUpdate()
  }, { flush: 'sync', immediate: true })

  stopValueWatch = watch(visibleValue, (nextValue, previousValue) => {
    if (!visibleCurrency.value || nextValue === previousValue) return
    updateDisplayedValueFromRight(nextValue)
  }, { flush: 'sync' })
})

onBeforeUnmount(() => {
  stopTickerElementWatch?.()
  stopTickerElementWatch = null
  visibilityObserver?.disconnect()
  visibilityObserver = null
  stopCurrencyWatch?.()
  stopCurrencyWatch = null
  stopValueWatch?.()
  stopValueWatch = null
  clearTickerTimer()
})
</script>

<template>
  <div
    v-if="visibleCurrency"
    ref="tickerRef"
    class="top-game-ticker"
    :class="`top-game-ticker--${visibleCurrency.toLowerCase()}`"
    aria-hidden="true"
  >
    <span class="top-game-ticker__icon">
      <img :src="visibleIcon" alt="" draggable="false">
    </span>
    <span class="top-game-ticker__viewport">
      <span class="top-game-ticker__integer">{{ displayedInteger }}</span><span v-if="displayedFraction" class="top-game-ticker__fraction">{{ displayedFraction }}</span>
    </span>
  </div>
</template>

<style scoped>
.top-game-ticker {
  --ticker-accent: #e4be70;
  position: absolute;
  bottom: 8px;
  left: 50%;
  z-index: 7;
  display: flex;
  align-items: center;
  gap: 4px;
  width: calc(100% - 20px);
  max-width: 160px;
  height: 19px;
  padding: 0 5px;
  border: 1px solid #50416c;
  border-radius: 6px;
  background: linear-gradient(110deg, #13152d, #1b1232);
  color: #f1eafa;
  font-family: var(--font-body);
  font-size: 9px;
  line-height: 1.25;
  box-shadow: inset 0 1px 0 #ffffff0d, 0 2px 7px #0005;
  transform: translateX(-50%);
  pointer-events: none;
  -webkit-font-smoothing: antialiased;
}
.top-game-ticker::after { content: ''; position: absolute; left: 12%; right: 12%; bottom: -1px; height: 1px; background: linear-gradient(90deg, transparent, var(--ticker-accent), transparent); opacity: .55; }
.top-game-ticker--sc { --ticker-accent: #87d4ac; }
.top-game-ticker__icon { display: grid; place-items: center; width: 13px; height: 13px; flex: 0 0 13px; }
.top-game-ticker__icon img { display: block; width: 100%; height: 100%; object-fit: contain; }
.top-game-ticker__viewport {
  display: flex;
  flex: 1;
  align-items: baseline;
  justify-content: flex-end;
  min-width: 0;
  line-height: 1.2;
  color: #f1eafa;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum" 1;
  letter-spacing: 0;
  white-space: nowrap;
  -webkit-text-stroke: 0;
  text-shadow: 0 1px 2px #0005;
}
.top-game-ticker__integer { font-weight: 650; }
.top-game-ticker__fraction { font-size: 0.82em; font-weight: 500; color: #aaa0be; }
@media (min-width: 1001px) {
  .top-game-ticker { bottom: 10px; height: 24px; gap: 6px; padding: 0 7px; font-size: 12px; }
  .top-game-ticker__icon { width: 17px; height: 17px; flex-basis: 17px; }
}
</style>
