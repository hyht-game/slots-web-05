<script setup lang="ts">
import type { LuckyBetEntry } from '~/mock/luckyBets'

interface Props {
  entries: LuckyBetEntry[]
}

const props = defineProps<Props>()
const sectionRef = ref<HTMLElement | null>(null)
const isInViewport = ref(false)
let visibilityObserver: IntersectionObserver | null = null

// 把列表复制一份做无缝滚动，这样动画首尾不会突然跳空。
const duplicatedEntries = computed(() => [...props.entries, ...props.entries])
const scrollDuration = computed(() => `${Math.max(props.entries.length * 2.35, 18)}s`)

function formatAmount(value: number) {
  return value.toFixed(2)
}

function formatMultiplier(value: number) {
  return `${value.toFixed(2)}x`
}

function formatResult(value: number) {
  const normalizedValue = Math.abs(value)
  const prefix = normalizedValue > 0 ? '+' : ''
  return `${prefix}${normalizedValue.toFixed(2)}`
}

onMounted(() => {
  const section = sectionRef.value
  if (!section || !('IntersectionObserver' in window)) {
    isInViewport.value = true
    return
  }

  visibilityObserver = new IntersectionObserver(([entry]) => {
    isInViewport.value = entry?.isIntersecting ?? false
  }, { rootMargin: '160px 0px', threshold: 0.01 })
  visibilityObserver.observe(section)
})

onBeforeUnmount(() => {
  visibilityObserver?.disconnect()
  visibilityObserver = null
})
</script>

<template>
  <section ref="sectionRef" class="lucky-bets" :class="{ 'lucky-bets--paused': !isInViewport }">
    <div class="lucky-bets-heading">
      <img src="/icons/tab-lucky_bets.svg" alt="" class="lucky-bets-title-icon" />
      <h3 class="lucky-bets-title">Lucky Bets</h3>
    </div>

    <div class="lucky-bets-table">
      <div class="lucky-bets-header">
        <span>User</span>
        <span>Game</span>
        <span>Amount</span>
        <span>Multiplier</span>
        <span>Result</span>
      </div>

      <div class="lucky-bets-viewport">
        <div class="lucky-bets-track" :style="{ animationDuration: scrollDuration }">
          <div
            v-for="(entry, index) in duplicatedEntries"
            :key="`${entry.id}-${index}`"
            class="lucky-bets-row"
            :class="index % 2 === 0 ? 'lucky-bets-row--odd' : 'lucky-bets-row--even'"
          >
            <div class="lucky-bets-data lucky-bets-data--user">
              <img :src="entry.userLevelIcon" :alt="entry.user" class="lucky-bets-icon" />
              <span class="lucky-bets-cell">{{ entry.user }}</span>
            </div>

            <div class="lucky-bets-data lucky-bets-data--game">
              <img :src="entry.gameIcon" :alt="entry.game" class="lucky-bets-icon" />
              <span class="lucky-bets-cell">{{ entry.game }}</span>
            </div>

            <div class="lucky-bets-data lucky-bets-data--amount">
              <img src="/icons/icon-sc.webp" alt="" class="lucky-bets-icon" />
              <span class="lucky-bets-cell">{{ formatAmount(entry.amount) }}</span>
            </div>

            <div class="lucky-bets-data lucky-bets-data--multiplier">
              <img src="/icons/icon-multiplier.svg" alt="" class="lucky-bets-icon" />
              <span class="lucky-bets-cell">{{ formatMultiplier(entry.multiplier) }}</span>
            </div>

            <div class="lucky-bets-data lucky-bets-data--result" :class="{ 'lucky-bets-data--win': entry.result > 0 }">
              <img src="/icons/icon-sc.webp" alt="" class="lucky-bets-icon" />
              <span class="lucky-bets-cell">{{ formatResult(entry.result) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.lucky-bets {
  padding-bottom: 8px;
}

.lucky-bets-heading {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.lucky-bets-title {
  color: #f5f7ff;
  font-family: var(--font-subheading);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: 0;
  text-transform: uppercase;
}

.lucky-bets-title-icon {
  width: clamp(1.45rem, 1.65vw, 1.8rem);
  height: clamp(1.45rem, 1.65vw, 1.8rem);
  flex: 0 0 auto;
  filter: drop-shadow(0 0 9px rgba(126, 250, 255, 0.28));
}

.lucky-bets-table {
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: 8px;
  background:
    linear-gradient(112deg, rgba(10, 14, 33, 0.84), rgba(6, 8, 19, 0.76)) padding-box,
    linear-gradient(90deg, rgba(0, 240, 255, 0.36), rgba(125, 61, 255, 0.24) 55%, rgba(255, 43, 214, 0.3)) border-box;
  box-shadow: 0 12px 30px rgba(2, 5, 18, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.035);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}

.lucky-bets-header,
.lucky-bets-row {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.35fr) minmax(0, 0.7fr) minmax(0, 0.78fr) minmax(0, 0.72fr);
  column-gap: clamp(20px, 4.2vw, 64px);
  padding-right: 18px;
  padding-left: 18px;
}

.lucky-bets-header {
  min-height: 38px;
  border-bottom: 1px solid rgba(46, 184, 240, 0.16);
  background: rgba(17, 28, 61, 0.58);
  color: rgba(143, 155, 191, 0.92);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
}

.lucky-bets-cell {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lucky-bets-data {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 9px;
  color: rgba(213, 220, 242, 0.82);
  font-size: 13px;
  font-weight: 500;
}

.lucky-bets-data--user {
  color: #f5f7ff;
  font-weight: 600;
}

.lucky-bets-data--game {
  color: rgba(213, 220, 242, 0.76);
}

.lucky-bets-data--amount {
  color: #d5dcf2;
  font-variant-numeric: tabular-nums;
}

.lucky-bets-data--multiplier {
  color: #7efaff;
  font-variant-numeric: tabular-nums;
}

.lucky-bets-data--result {
  color: rgba(213, 220, 242, 0.72);
  font-variant-numeric: tabular-nums;
}

.lucky-bets-data--win {
  color: #7efaff;
  font-weight: 700;
  text-shadow: 0 0 12px rgba(126, 250, 255, 0.18);
}

.lucky-bets-icon {
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
  object-fit: contain;
}

.lucky-bets-viewport {
  position: relative;
  height: 360px;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 4%, #000 96%, transparent 100%);
  mask-image: linear-gradient(to bottom, transparent 0, #000 4%, #000 96%, transparent 100%);
}

.lucky-bets-track {
  display: flex;
  flex-direction: column;
  animation: lucky-bets-scroll linear infinite;
}

.lucky-bets-row {
  min-height: 42px;
  border-bottom: 1px solid rgba(46, 184, 240, 0.08);
  transition: background-color 180ms ease;
}

.lucky-bets-row--odd {
  background: rgba(17, 28, 61, 0.22);
}

.lucky-bets-row--even {
  background: rgba(33, 13, 54, 0.18);
}

.lucky-bets-row:hover {
  background: linear-gradient(90deg, rgba(0, 245, 255, 0.08), rgba(125, 61, 255, 0.1), rgba(255, 43, 214, 0.07));
}

.lucky-bets-table:hover .lucky-bets-track {
  animation-play-state: paused;
}

.lucky-bets--paused .lucky-bets-track {
  animation-play-state: paused;
}

@keyframes lucky-bets-scroll {
  from {
    transform: translateY(0);
  }

  to {
    transform: translateY(-50%);
  }
}

@media (max-width: 1024px) {
  .lucky-bets-header,
  .lucky-bets-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr) minmax(0, 0.68fr) minmax(0, 0.74fr) minmax(0, 0.7fr);
    column-gap: 20px;
  }
}

@media (min-width: 1001px) {
  .lucky-bets-data {
    font-size: 13px;
  }
}

@media (max-width: 1000px) {
  .lucky-bets-header {
    display: none;
  }

  .lucky-bets-viewport {
    height: 300px;
  }

  .lucky-bets-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    row-gap: 8px;
    min-height: 68px;
    padding-top: 10px;
    padding-bottom: 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lucky-bets-track {
    animation-play-state: paused;
  }
}
</style>
