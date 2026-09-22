<script setup lang="ts">
import type { VipTierCard } from '~/config/vip'
import { REWARD_TYPE } from '~/constants/reward-types'

const props = withDefaults(defineProps<{
  tiers: VipTierCard[]
  currentLevel: number
  points: number
  loading?: boolean
}>(), { loading: false })
const selectedLevel = ref(props.currentLevel)
const windowStart = ref(0)
const orderedTiers = computed(() => [...props.tiers].sort((a, b) => a.level - b.level))
const currentTier = computed(() => orderedTiers.value.find(tier => tier.level === props.currentLevel) ?? orderedTiers.value[0])
const isViewingCurrentTier = computed(() => selectedLevel.value === props.currentLevel)
const selectedTier = computed(() => orderedTiers.value.find(tier => tier.level === selectedLevel.value) ?? currentTier.value)
const currentIndex = computed(() => orderedTiers.value.findIndex(tier => tier.level === currentTier.value?.level))
const hasNextTier = computed(() => currentIndex.value < orderedTiers.value.length - 1)
const progressMax = computed(() => currentTier.value?.nextExp ?? 0)
const progressValue = computed(() => Math.max(0, Math.min(props.points, progressMax.value)))
const progress = computed(() => !hasNextTier.value ? 100 : progressMax.value > 0 ? progressValue.value / progressMax.value * 100 : 0)
const visibleTiers = computed(() => orderedTiers.value.slice(windowStart.value, windowStart.value + 5))
const maxStart = computed(() => Math.max(0, orderedTiers.value.length - 5))
function connectorProgress(level: number) {
  if (level < (currentTier.value?.level ?? 0)) return 100
  return level === currentTier.value?.level && !props.loading ? progress.value : 0
}

const formatNumber = (value: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
const levelLabel = (level: number) => Math.max(1, Math.min(10, Math.trunc(level) + 1))
const badge = (level: number) => `/images/vip/level-icon/v${levelLabel(level)}.webp`
const rewardsLabel = computed(() => {
  const rewards = selectedTier.value?.reward ?? []
  return rewards.map(reward => {
    const currency = reward.type === REWARD_TYPE.GC ? 'GC' : reward.type === REWARD_TYPE.SC ? 'SC' : ''
    return currency ? `${formatNumber(reward.num / 100)} ${currency}` : ''
  }).filter(Boolean).join(' + ') || '0 SC'
})
const benefits = computed(() => {
  const tier = selectedTier.value
  return [
    { id: 'convert', icon: 'convert_rate', label: 'Convert rate', value: `${formatNumber((tier?.convertRate ?? 0) / 100)}%` },
    { id: 'reward', icon: 'reward', label: 'Reward', value: rewardsLabel.value },
    { id: 'fixed', icon: 'withdraw_fix_fee', label: 'Withdraw', value: `fix fee: ${formatNumber((tier?.withdrawFixFee ?? 0) / 100)}` },
    { id: 'rate', icon: 'withdraw_fee_rate', label: 'Withdraw', value: `fee rate: ${formatNumber((tier?.withdrawFeeRate ?? 0) / 100)}%` },
    { id: 'minimum', icon: 'mini_withdraw', label: 'Minimum', value: `withdraw: ${formatNumber((tier?.minWithdraw ?? 0) / 100)}` },
    { id: 'upgrade', icon: 'level_up', label: 'Level up', value: tier?.nextExp ? `${formatNumber(tier.nextExp)} points` : 'Max level' },
  ]
})

function selectLevel(level: number) {
  selectedLevel.value = level
  const index = orderedTiers.value.findIndex(tier => tier.level === level)
  if (index < windowStart.value) windowStart.value = index
  if (index >= windowStart.value + 5) windowStart.value = Math.min(maxStart.value, index - 4)
}
function moveSelection(offset: number) {
  const index = orderedTiers.value.findIndex(tier => tier.level === selectedLevel.value)
  const tier = orderedTiers.value[Math.max(0, Math.min(orderedTiers.value.length - 1, index + offset))]
  if (tier) selectLevel(tier.level)
}
watch([() => props.currentLevel, () => orderedTiers.value.length], () => {
  selectedLevel.value = props.currentLevel
  windowStart.value = Math.min(maxStart.value, Math.max(0, currentIndex.value - 2))
}, { immediate: true })
</script>

<template>
  <div class="vip-design" :aria-busy="loading">
    <section class="vip-design__overview" aria-label="Your VIP level and progress">
      <div class="vip-design__current">
        <div class="vip-design__badge"><img :src="badge(currentTier?.level ?? 0)" :alt="`VIP ${levelLabel(currentTier?.level ?? 0)}`"></div>
        <div class="vip-design__progress">
          <h1>VIP{{ levelLabel(currentTier?.level ?? 0) }}</h1>
          <p>{{ loading ? 'Loading VIP points…' : hasNextTier ? `${formatNumber(progressValue)}/${formatNumber(progressMax)} Vip Point` : 'Maximum VIP level' }}</p>
          <div class="vip-design__progress-track" role="progressbar" aria-label="VIP level progress" :aria-valuenow="loading ? undefined : Math.round(progress)" :aria-valuemin="0" :aria-valuemax="100">
            <span :style="{ width: `${loading ? 0 : progress}%` }"></span>
          </div>
        </div>
      </div>

      <div class="vip-design__levels">
        <h2>Vip levels</h2>
        <div class="vip-design__level-nav">
          <button class="vip-design__arrow" type="button" aria-label="Previous VIP levels" :disabled="windowStart === 0" @click="windowStart = Math.max(0, windowStart - 1)"><img src="/icons/icon-chevron-left.svg" alt=""></button>
          <div class="vip-design__level-track" role="group" aria-label="View VIP level benefits" @keydown.left.prevent="moveSelection(-1)" @keydown.right.prevent="moveSelection(1)">
            <button v-for="(tier, index) in visibleTiers" :key="tier.level" type="button" class="vip-design__level" :class="{ 'vip-design__level--selected': tier.level === selectedLevel, 'vip-design__level--reached': tier.level <= currentLevel }" :aria-pressed="tier.level === selectedLevel" :aria-label="`View VIP ${levelLabel(tier.level)} benefits`" @click="selectLevel(tier.level)">
              <span v-if="index < visibleTiers.length - 1" class="vip-design__connector" :class="{ 'vip-design__connector--active': tier.level === currentTier?.level }" aria-hidden="true"><span :style="{ width: `${connectorProgress(tier.level)}%` }"></span></span>
              <img :src="badge(tier.level)" alt="">
              <span class="vip-design__level-label" :class="{ 'vip-design__level-label--current': tier.level === currentLevel }">VIP {{ levelLabel(tier.level) }}</span>
            </button>
          </div>
          <button class="vip-design__arrow vip-design__arrow--next" type="button" aria-label="Next VIP levels" :disabled="windowStart >= maxStart" @click="windowStart = Math.min(maxStart, windowStart + 1)"><img src="/icons/icon-chevron-left.svg" alt=""></button>
        </div>
      </div>
    </section>

    <div class="vip-design__details">
      <section class="vip-design__panel vip-design__panel--benefits" :class="isViewingCurrentTier ? 'vip-design__panel--current' : 'vip-design__panel--preview'" aria-labelledby="vip-benefits-heading">
        <h2 id="vip-benefits-heading" class="vip-design__panel-heading">
          <span class="vip-design__panel-title">VIP Benefits</span>
          <span class="vip-design__panel-meta">
            <button v-if="!isViewingCurrentTier" class="vip-design__panel-back" type="button" @click="selectLevel(currentLevel)">Back to Vip {{ levelLabel(currentLevel) }}</button>
            <span class="vip-design__panel-tag">{{ isViewingCurrentTier ? 'Your benefits' : `VIP ${levelLabel(selectedLevel)} · Preview` }}</span>
          </span>
        </h2>
        <div class="vip-design__benefits" aria-live="polite">
          <div v-for="benefit in benefits" :key="benefit.id" class="vip-design__benefit">
            <img :src="`/images/vip/icon-${benefit.icon}.webp?v=3`" alt="">
            <p>{{ benefit.label }}<span>{{ loading ? '—' : benefit.value }}</span></p>
          </div>
        </div>
      </section>
      <section class="vip-design__panel" aria-labelledby="vip-points-heading">
        <h2 id="vip-points-heading" class="vip-design__panel-heading">How to earn VIP points</h2>
        <div class="vip-design__earn">
          <p>Earn points with every deposit and move up the<br class="vip-design__desktop-break"> VIP ladder</p>
          <strong>Earn 100 VIP Points for every $1 you deposit</strong>
          <p>The higher your VIP tier, the better the perks.<br>Move up to higher tiers for lower redemption fees.<br>Keep earning points with every deposit.</p>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.vip-design { width: 100%; container-type: inline-size; color: #fff; font-family: var(--font-body); }
.vip-design__overview { display: grid; grid-template-columns: 52% 48%; min-height: 23.3cqw; border: 2px solid #654299; border-radius: 16px; background: linear-gradient(112deg, #12112f, #201b5b 68%, #3d1c76); box-shadow: inset 0 1px 4px #8b9ef099, inset 0 0 0 2px #777bb333, 0 0 5px #8158d53d; }
.vip-design__current { display: flex; align-items: center; min-width: 0; position: relative; padding: 1.4cqw 2cqw 1.4cqw 1cqw; gap: .7cqw; }
.vip-design__current::after { content: ''; position: absolute; right: 0; top: 5%; bottom: 5%; width: 1px; background: linear-gradient(transparent, #55498466, transparent); }
.vip-design__badge { position: relative; width: 20cqw; height: 20cqw; flex-shrink: 0; display: grid; place-items: center; }
.vip-design__badge::after { content: ''; position: absolute; width: 10cqw; height: 2cqw; bottom: .3cqw; left: 50%; translate: -50% 0; border-radius: 50%; background: #b2ceff66; filter: blur(10px); }
.vip-design__badge img { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 1; width: 24cqw; height: 24cqw; max-width: none; object-fit: contain; filter: drop-shadow(0 8px 12px #0007); }
.vip-design__progress { min-width: 0; flex: 1; padding-bottom: 1cqw; }
.vip-design__progress h1 { margin: 0 0 .8cqw; transform: translateX(-1.6cqw) scaleX(1.18); font-family: var(--font-display-condensed); font-size: 7.6cqw; line-height: 1.1; font-weight: 400; text-align: center; color: #ba58ff; background: linear-gradient(180deg, #ed7df7 4%, #bd48fb 55%, #7850f3); background-clip: text; -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
.vip-design__progress p { margin: 0 0 .5cqw; color: #8298ce; font-size: 2cqw; line-height: 1.3; white-space: nowrap; font-variant-numeric: tabular-nums; }
.vip-design__progress-track { height: 1.6cqw; overflow: hidden; border-radius: 999px; background: #15113c; }
.vip-design__progress-track > span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #5021cd, #597df7); transition: width 240ms ease; }
.vip-design__levels { display: flex; flex-direction: column; padding: 2cqw .5cqw 2cqw 1.7cqw; min-width: 0; }
.vip-design__levels h2 { margin: 0; font-size: 2cqw; font-weight: 400; }
.vip-design__level-nav { display: flex; align-items: center; flex: 1; gap: .1cqw; }
.vip-design__arrow { display: grid; place-items: center; flex-shrink: 0; width: 1.6cqw; height: 4cqw; padding: 0; margin-top: -2cqw; border: 0; background: transparent; opacity: .7; cursor: pointer; transition: opacity 160ms ease; }
.vip-design__arrow img { width: 1.7cqw; height: 2.5cqw; transition: filter 160ms ease, transform 160ms ease; }
.vip-design__arrow--next img { rotate: 180deg; }
.vip-design__arrow:disabled { opacity: .28; }
.vip-design__level-track { position: relative; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); flex: 1; align-items: start; margin-top: .2cqw; }
.vip-design__connector { position: absolute; top: 3.2cqw; left: calc(50% + 2.3cqw); width: calc(100% - 4.6cqw); height: .5cqw; background: #120f38; border-radius: 999px; pointer-events: none; }
.vip-design__connector > span { display: block; height: 100%; border-radius: inherit; background: #5579f5; transition: width 240ms ease; }
.vip-design__connector--active { height: .8cqw; margin-top: -.15cqw; overflow: hidden; }
.vip-design__connector--active > span { background: linear-gradient(90deg, #5021cd, #597df7); }
.vip-design__level { position: relative; z-index: 1; display: flex; align-items: center; flex-direction: column; gap: .1cqw; padding: 0; color: #8298ce; border: 0; background: transparent; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: color 200ms ease; }
.vip-design__connector:not(.vip-design__connector--active)::after { content: ''; position: absolute; top: 50%; left: 50%; translate: -50% -50%; width: .9cqw; height: .9cqw; border-radius: 50%; background: #131036; }
.vip-design__level--reached .vip-design__connector:not(.vip-design__connector--active)::after { background: #5579f5; }
.vip-design__level > img { width: 6.4cqw; height: 6.4cqw; max-width: none; object-fit: contain; transform-origin: center bottom; transition: transform 220ms cubic-bezier(.22, 1, .36, 1); }
/* 选中项只放大图标本身：用 transform 保证不推挤右侧/下方的文字与连接线；
   徽章本身不加任何亮度/光晕滤镜，保持原始配色。 */
.vip-design__level--selected > img { transform: scale(1.12); }
.vip-design__level > span { font-size: 1.7cqw; line-height: 1.4; }
.vip-design__level--selected { color: #fff; }
.vip-design__level-label { position: relative; padding: 3px 8px; border: 1px solid transparent; border-radius: 7px; transition: border-color 180ms ease, background-color 180ms ease; white-space: nowrap; }
.vip-design__level--selected > .vip-design__level-label { text-shadow: none; background: #372354; border-color: #9870c9; color: #fff; }
.vip-design__level--selected > .vip-design__level-label::after { content: ''; position: absolute; bottom: -7px; left: 30%; right: 30%; height: 2px; border-radius: 2px; background: #c299f0; }
.vip-design__level-label--current::before { content: ''; display: inline-block; width: 4px; height: 4px; margin-right: 4px; border-radius: 50%; background: #cfadff; vertical-align: middle; }
.vip-design__details { display: grid; grid-template-columns: 1fr 1fr; gap: 3.4cqw; margin-top: 3.2cqw; }
.vip-design__panel { min-width: 0; overflow: hidden; border: 2px solid #68409c; border-radius: 15px; background: #0e0d2d; }
.vip-design__panel-heading { display: flex; align-items: center; justify-content: space-between; gap: 1cqw; position: relative; min-height: 4.2cqw; margin: 0; padding: .55cqw 1.1cqw; font-size: 2.3cqw; font-weight: 400; line-height: 1.3; background: linear-gradient(110deg, #11112e, #281967); box-shadow: inset 0 1px 3px #a8b5ff80; }
.vip-design__panel-heading > * { position: relative; z-index: 1; }
.vip-design__panel-heading::after { content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0; background: linear-gradient(110deg, #2a2160e6, #1a1444cc); transition: opacity 220ms ease; }
.vip-design__panel--preview .vip-design__panel-heading::after { opacity: 1; }
.vip-design__panel-meta { display: inline-flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: .7cqw; }
.vip-design__panel-tag { display: inline-flex; align-items: center; gap: .4cqw; padding: .1cqw .62cqw; border: 1px solid transparent; border-radius: 999px; font-size: 1.25cqw; line-height: 1.6; white-space: nowrap; transition: color 220ms ease, border-color 220ms ease, background-color 220ms ease, box-shadow 220ms ease; }
.vip-design__panel-tag::before { content: ''; width: .42cqw; height: .42cqw; border-radius: 50%; background: currentColor; }
.vip-design__panel--current .vip-design__panel-tag { color: #f3e7ff; border-color: #9466bf; background: #40245d; box-shadow: none; }
.vip-design__panel--preview .vip-design__panel-tag { color: #c9bfdd; border-color: #625277; background: #201a35; box-shadow: none; }
.vip-design__panel--current { border-color: #9266bd; }
.vip-design__panel--preview { border-color: #5e4c7b; }
.vip-design__panel-back { display: inline-flex; align-items: center; gap: .34cqw; padding: .08cqw .66cqw; border: 1px solid #6a51b0; border-radius: 999px; color: #cbb6ff; background: transparent; font-size: 1.15cqw; line-height: 1.7; white-space: nowrap; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: color 160ms ease, border-color 160ms ease, background-color 160ms ease, transform 120ms ease; }
.vip-design__panel-back::before { content: ''; width: .38cqw; height: .38cqw; border-left: 1px solid currentColor; border-bottom: 1px solid currentColor; rotate: 45deg; }
.vip-design__panel-back:active { transform: scale(.94); }
.vip-design__benefits { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: repeat(2, 1fr); min-height: 21.2cqw; padding: .5cqw 1cqw .8cqw; border-radius: 12px; transition: box-shadow 220ms ease; }
/* Preview is distinguished by its heading and border; artwork keeps its original colors. */
.vip-design__panel--preview .vip-design__benefits { background: transparent; box-shadow: none; }
.vip-design__benefit { display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 0; padding: 0; border: 0; background: transparent; text-align: center; }
.vip-design__benefit > img { display: block; width: 8.33cqw; height: 6.94cqw; object-fit: contain; }
.vip-design__benefit p { margin: 0; padding: 0 4px; color: #ada3c5; font-size: 1.32cqw; line-height: 1.5; }
.vip-design__benefit p > span { display: block; margin-top: 4px; color: #eee5fa; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.vip-design__benefit:nth-child(n + 4) { border-top: 1px solid #7d629329; padding-top: 8px; }
.vip-design__panel--current .vip-design__benefit p > span { color: #e2bfff; }
.vip-design__earn { display: flex; min-height: 21.2cqw; flex-direction: column; justify-content: space-evenly; gap: 1cqw; padding: 1.3cqw .8cqw 1.7cqw; text-align: center; }
.vip-design__earn p { margin: 0; color: #8298ce; font-size: 1.85cqw; line-height: 1.25; }
.vip-design__earn strong { color: #fff; font-size: 2.15cqw; line-height: 1.35; font-weight: 400; }
.vip-design button:focus-visible { outline: 2px solid #c0a2ff; outline-offset: 3px; border-radius: 5px; }
@media (hover: hover) and (pointer: fine) {
  .vip-design__arrow:not(:disabled):hover { opacity: 1; }
  .vip-design__arrow:not(:disabled):hover img { filter: brightness(1.2); }
  .vip-design__arrow:not(:disabled):active img { filter: brightness(.9); transform: scale(.9); }
  .vip-design__level:hover { color: #dbe4ff; }
  .vip-design__level:hover > img { transform: scale(1.06); }
  .vip-design__level--selected:hover { color: #fff; }
  .vip-design__level--selected:hover > img { transform: scale(1.15); }
  .vip-design__benefit:is(button):hover p { color: #b6caff; }
  .vip-design__panel-back:hover { color: #fff; border-color: #9b7dff; background: #6a3fd433; }
}
/* 按下反馈放在 hover 之后：同一元素同时命中 :hover 与 :active 时，后者优先级相同、靠顺序取胜。 */
.vip-design__level:active > img { transform: scale(1.02); transition-duration: 90ms; }
.vip-design__level--selected:active > img { transform: scale(1.06); }
@media (max-width: 1000px) {
  .vip-design__overview { grid-template-columns: 1fr; }
  .vip-design__current { min-height: 142px; padding: 12px 14px 12px 8px; gap: 8px; }
  .vip-design__current::after { top: auto; bottom: 0; left: 16px; right: 16px; width: auto; height: 1px; background: #55498466; }
  .vip-design__badge { width: 36%; height: 118px; }
  .vip-design__badge img { width: 160px; height: 160px; }
  .vip-design__badge::after { width: 70px; height: 14px; bottom: 6px; }
  .vip-design__progress { padding: 0; }
  .vip-design__progress h1 { font-size: clamp(52px, 14vw, 78px); margin-bottom: 9px; transform: scaleX(1.12); }
  .vip-design__progress p { white-space: normal; font-size: clamp(14px, 3.8vw, 19px); margin-bottom: 4px; }
  .vip-design__progress-track { height: 11px; }
  .vip-design__levels { padding: 8px 4px 14px; }
  .vip-design__levels h2 { font-size: 19px; margin-left: 3px; }
  .vip-design__level-nav { margin-top: 4px; }
  .vip-design__arrow { width: 18px; height: 40px; margin-top: -20px; }
  .vip-design__arrow img { width: 16px; height: 22px; }
  .vip-design__level-track { margin-top: 0; }
  .vip-design__level > img { width: 62px; height: 62px; }
  .vip-design__level > span { font-size: 13px; }
  .vip-design__connector { top: 30px; left: calc(50% + 22px); width: calc(100% - 44px); height: 4px; }
  .vip-design__connector--active { height: 6px; margin-top: -1px; }
  .vip-design__connector:not(.vip-design__connector--active)::after { width: 6px; height: 6px; }
  .vip-design__details { grid-template-columns: 1fr; margin-top: 18px; gap: 18px; }
  .vip-design__panel-heading { min-height: 42px; padding: 10px 12px; font-size: 18px; gap: 8px; flex-wrap: wrap; }
  .vip-design__panel-title { flex-shrink: 0; }
  .vip-design__panel-meta { margin-left: auto; }
  .vip-design__level-label { padding: 3px 5px; }
  .vip-design__panel-meta { gap: 6px; }
  .vip-design__panel-tag { font-size: 12px; padding: 1px 8px; gap: 4px; }
  .vip-design__panel-tag::before { width: 5px; height: 5px; }
  .vip-design__panel-back { font-size: 11px; padding: 1px 8px; gap: 4px; }
  .vip-design__panel-back::before { width: 5px; height: 5px; }
  .vip-design__benefits { min-height: 252px; padding: 6px 2px 14px; row-gap: 10px; }
  .vip-design__benefit > img { width: 96px; height: 81px; max-width: 100%; }
  .vip-design__benefit p { font-size: 12px; line-height: 1.4; }
  .vip-design__benefit p > span { font-size: 13px; }
  .vip-design__earn { min-height: 215px; padding: 16px 12px; gap: 18px; }
  .vip-design__earn p { font-size: 14px; line-height: 1.4; }
  .vip-design__earn strong { font-size: 17px; }
}
@media (prefers-reduced-motion: reduce) { .vip-design__progress-track > span, .vip-design__connector > span, .vip-design__level, .vip-design__level-label, .vip-design__level > img, .vip-design__arrow, .vip-design__arrow img, .vip-design__panel-heading::after, .vip-design__panel-tag, .vip-design__panel-back, .vip-design__benefits, .vip-design__benefit > img { transition: none; } }
</style>
