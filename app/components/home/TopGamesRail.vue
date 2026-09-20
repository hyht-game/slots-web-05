<script setup lang="ts">
import type { Game } from '~/mock/games'
import type { TopGameLocalAssetManifest } from '~/types/top-games'
import type { SpineAssetSource } from '~/utils/spineWebcomponents'

type GameCarouselExpose = {
  canScrollNext: boolean
  canScrollPrev: boolean
  scrollPrev: () => void
  scrollNext: () => void
}

const props = withDefaults(defineProps<{
  games: Game[]
  paused?: boolean
}>(), {
  paused: false,
})
const { openGame } = useGameLauncher()
const { user } = useAuth()
const carouselRef = ref<GameCarouselExpose | null>(null)
const topGameAssets = useAppConfig().topGameAssets as TopGameLocalAssetManifest
const spineAnimationsEnabled = ref(false)
const rankHeaderImages = [
  '/images/home/rank-1.webp',
  '/images/home/rank-2.webp',
  '/images/home/rank-3.webp',
  '/images/home/rank-4.webp',
] as const

onMounted(() => {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  spineAnimationsEnabled.value = !prefersReducedMotion
})

const displayItems = computed(() => props.games.map((game, index) => {
  const localAsset = topGameAssets[game.id]
  const spineAsset: SpineAssetSource | null = localAsset?.atlasUrl && localAsset.skeletonUrl
    ? {
        animation: localAsset.animation,
        atlasUrl: localAsset.atlasUrl,
        skeletonUrl: localAsset.skeletonUrl,
      }
    : null

  return {
    game,
    hasLocalMedia: Boolean(localAsset?.posterUrl || spineAsset),
    id: game.id,
    posterSrc: localAsset?.posterUrl || game.thumbnail,
    posterLoading: index < 4 ? 'eager' as const : 'lazy' as const,
    rank: Number(game.rank) > 0 ? Number(game.rank) : index + 1,
    spineAsset,
  }
}))

function rankTone(rank: number) {
  if (rank === 1) return 'gold'
  if (rank === 2) return 'cyan'
  if (rank === 3) return 'orange'
  return 'purple'
}

function getRankHeaderImage(rank: number) {
  return rankHeaderImages[Math.min(4, Math.max(1, Math.trunc(rank))) - 1]
}

</script>

<template>
  <section v-if="displayItems.length" class="top-games" aria-labelledby="top-games-title">
    <div class="top-games__heading">
      <div class="top-games__title">
        <img src="/icons/tab-top_games.svg" alt="" class="top-games__heading-icon" aria-hidden="true" />
        <h2 id="top-games-title">Top Games</h2>
      </div>

      <div class="top-games__controls">
        <button type="button" aria-label="Previous top games" :disabled="!carouselRef?.canScrollPrev" @click="carouselRef?.scrollPrev()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 4.5v15L7 12z" /></svg>
        </button>
        <button type="button" aria-label="Next top games" :disabled="!carouselRef?.canScrollNext" @click="carouselRef?.scrollNext()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4.5v15L17 12z" /></svg>
        </button>
      </div>
    </div>

    <div
      class="top-games__rail"
      :class="{ 'top-games__rail--can-scroll': carouselRef?.canScrollNext }"
    >
      <GameCarousel ref="carouselRef" :items="displayItems" :loop-clones="false">
        <template #default="{ item }">
          <article
            class="top-games__item"
            :class="[`top-games__item--${rankTone(item.rank)}`, { 'top-games__item--with-ticker': item.rank <= 3 && Boolean(user) }]"
            :data-game-id="item.id"
            :data-top-game-rank="item.rank"
          >
            <TopGameCoinTicker v-if="item.rank <= 3" :rank="item.rank" />
            <div class="top-games__rank-header" :class="{ 'top-games__rank-header--standard': item.rank >= 4 }" aria-hidden="true">
              <img :src="getRankHeaderImage(item.rank)" alt="">
              <span>TOP {{ item.rank }}</span>
            </div>
            <button v-if="item.hasLocalMedia" type="button" class="top-games__card" :aria-label="`Play ${item.game.name}, rank ${item.rank}`" @click="openGame(item.game)">
              <span class="top-games__media">
                <img :src="item.posterSrc" :alt="item.game.name" class="top-games__poster" :loading="item.posterLoading" decoding="async" draggable="false">
                <TopGameSpineVisual v-if="item.spineAsset && spineAnimationsEnabled" :asset="item.spineAsset" :paused="paused" />
              </span>
            </button>
            <div v-else class="top-games__card top-games__card--fallback">
              <span class="top-games__media">
                <GameCard :game="item.game" :show-favorite-button="false" />
              </span>
            </div>
          </article>
        </template>
      </GameCarousel>
    </div>
  </section>
</template>

<style scoped>
.top-games {
  --top-game-width: clamp(112px, 30.5vw, 132px);
  min-width: 0;
}

.top-games__heading {
  display: flex;
  min-height: 32px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 0;
}

.top-games__title {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.top-games__title img {
  width: 1.375rem;
  height: 1.375rem;
  object-fit: contain;
  opacity: 0.96;
  filter: drop-shadow(0 0.25rem 0.625rem rgba(179, 72, 255, 0.2));
}

.top-games__title h2 {
  margin: 0;
  color: #ffcf4f;
  font-family: var(--font-body);
  font-size: 14px;
  font-weight: 400;
  line-height: 1.1;
  letter-spacing: 0;
  text-transform: none;
}

.top-games__heading-icon { width: 26px; height: 26px; object-fit: contain; }

.top-games__controls {
  display: none;
  align-items: center;
  gap: 8px;
}

.top-games__controls button {
  display: inline-flex;
  width: 38px;
  height: 38px;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(68, 126, 182, 0.34);
  border-radius: 50%;
  background: rgba(8, 20, 43, 0.82);
  color: rgba(208, 225, 245, 0.76);
  transition: border-color 160ms ease, color 160ms ease, filter 160ms ease;
}

.top-games__controls button:not(:disabled):hover {
  border-color: rgba(85, 229, 247, 0.62);
  color: #fff;
  filter: brightness(1.12);
}

.top-games__controls button:disabled {
  cursor: default;
  opacity: 0.34;
}

.top-games__controls svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 2.2;
}

.top-games__rail {
  position: relative;
}

.top-games :deep(.game-carousel) {
  margin-top: -12px;
  margin-inline: -20px;
  padding: 12px 0 13px;
}

.top-games :deep(.game-carousel > div) {
  gap: 14px;
  margin-top: -12px;
  padding-inline: 24px;
  padding-top: 18px;
  scroll-padding-inline: 24px;
}

/* Keep raised rank artwork inside the scroll viewport; the combined margin
   and padding leave the cards 16px below the heading's original baseline. */
.top-games :deep(.game-carousel) {
  margin-top: -26px !important;
  padding-top: 0 !important;
  overflow: visible;
}
.top-games :deep(.game-carousel > div) {
  margin-top: 0 !important;
  padding-top: 42px !important;
}
.top-games :deep(.game-carousel::before),
.top-games :deep(.game-carousel::after) {
  display: none !important;
  content: none !important;
}
.top-games__rank-header { top: -23px !important; }
.top-games__rank-header--standard { top: -21px !important; }

@media (min-width: 1001px) {
  /* Tighten the draggable headroom while preserving card and rank positions. */
  .top-games :deep(.game-carousel) { margin-top: -10px !important; }
  .top-games :deep(.game-carousel > div) { padding-top: 26px !important; }
}

.top-games :deep(.game-carousel [data-carousel-item]) {
  width: var(--top-game-width);
  flex-basis: var(--top-game-width);
}

.top-games__item {
  --rank-card-top: 14px;
  position: relative;
  width: var(--top-game-width);
  padding-top: 14px;
  isolation: isolate;
}

.top-games__item::before {
  display: none;
}

.top-games__card {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 1062 / 1485;
  overflow: visible;
  z-index: 1;
  border: 0;
  border-radius: 11%;
  background: #10111c;
  padding: 0;
  box-shadow: none;
  cursor: pointer;
  transition: filter 180ms ease, box-shadow 180ms ease;
}

.top-games__card:hover,
.top-games__card:focus-visible {
  filter: brightness(1.06) saturate(1.03);
  box-shadow: none;
  outline: none;
}

.top-games__poster {
  position: absolute;
  inset: 0;
  z-index: 0;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 10%;
  object-fit: cover;
  transition: transform 260ms cubic-bezier(0.16, 1, 0.3, 1);
}

.top-games__media {
  position: absolute;
  z-index: 1;
  inset: 0;
  display: block;
  overflow: hidden;
  border-radius: 10%;
}

.top-games__frame {
  position: absolute;
  z-index: 4;
  inset: -7%;
  display: block;
  width: 114%;
  height: 114%;
  max-width: none;
  object-fit: fill;
  pointer-events: none;
}

.top-games :deep(.top-game-spine) {
  border-radius: 10%;
}

.top-games__card:hover .top-games__poster {
  transform: scale(1.018);
}

.top-games__card--fallback :deep(.group\/game-card),
.top-games__card--fallback :deep(.game-card-media) {
  width: 100%;
  height: 100%;
  border-radius: 6px !important;
}

.top-games__card--fallback :deep(.game-card-media) {
  aspect-ratio: auto;
  overflow: hidden;
  border: 0 !important;
  box-shadow: none;
}

.top-games__card--fallback :deep(.group\/game-card:hover .game-card-media) {
  border: 0;
  box-shadow: none;
}

.top-games__rank {
  position: absolute;
  z-index: 8;
  top: var(--rank-card-top);
  right: 0;
  display: block;
  width: 27%;
  height: auto;
  max-width: 52px;
  pointer-events: none;
  transform: translate(4%, -12%);
}

.top-games__rank-header {
  display: none;
}

@media (max-width: 1000px) {
  .top-games {
    --top-game-width: clamp(86px, calc((100vw - 52px) * 0.3), 113px);
  }

  .top-games__controls {
    position: relative;
    z-index: 21;
    display: flex;
    gap: 6px;
  }

  .top-games__heading {
    position: relative;
    z-index: 20;
  }

  .top-games__controls button {
    width: 30px;
    height: 30px;
    border-color: rgba(76, 222, 255, 0.72);
    background: linear-gradient(135deg, rgba(25, 76, 124, 0.96), rgba(73, 36, 124, 0.96));
    color: #fff;
    box-shadow:
      0 0 8px rgba(42, 214, 255, 0.38),
      inset 0 0 5px rgba(255, 255, 255, 0.16);
  }

  .top-games__controls svg {
    width: 14px;
    height: 14px;
  }

  .top-games :deep(.game-carousel) {
    margin-bottom: 0;
    padding-bottom: 3px;
  }

  .top-games :deep(.game-carousel > div) {
    gap: 12px;
    padding-inline: 14px;
    padding-bottom: 14px;
    scroll-padding-inline: 14px;
  }

  .top-games :deep(.game-carousel)::before,
  .top-games :deep(.game-carousel)::after {
    display: none !important;
    content: none !important;
    opacity: 0 !important;
  }

  .top-games__rail::before,
  .top-games__rail::after {
    position: absolute;
    right: -20px;
    z-index: 12;
    pointer-events: none;
    opacity: 0;
    transition: opacity 240ms ease, transform 240ms ease;
  }

  .top-games__rail::before {
    top: 1px;
    bottom: 17px;
    width: 52px;
    content: '';
    background: linear-gradient(90deg, rgba(5, 7, 18, 0) 0%, rgba(5, 7, 18, 0.58) 58%, rgba(5, 7, 18, 0.94) 100%);
  }

  .top-games__rail::after {
    top: calc(50% - 16px);
    right: -8px;
    display: grid;
    width: 24px;
    place-items: center;
    content: '››';
    color: rgba(255, 255, 255, 0.82);
    font-size: 16px;
    font-weight: 900;
    letter-spacing: -0.14em;
    line-height: 1;
    text-shadow: 0 0 10px rgba(76, 222, 255, 0.46);
    transform: translate(-3px, -50%);
  }

  .top-games__rail--can-scroll::before,
  .top-games__rail--can-scroll::after {
    opacity: 1;
  }

  .top-games__rail--can-scroll::after {
    animation: top-games-chevron-pulse 1.2s ease-in-out infinite;
  }

  .top-games__poster {
    transform: scale(1.05);
  }

  .top-games :deep(.top-game-spine) {
    transform: none;
  }

  .top-games__item[data-game-id='11081'] :deep(.top-game-spine) {
    inset: -4%;
    width: auto;
    height: auto;
    transform: translateY(-8px);
  }

  .top-games__item[data-game-id='11079'] :deep(.top-game-spine) {
    inset: -7%;
    width: auto;
    height: auto;
    transform: translateY(-6px);
  }
}

@keyframes top-games-chevron-pulse {
  0%,
  100% {
    opacity: 0.66;
    transform: translate(-3px, -50%);
  }

  50% {
    opacity: 1;
    transform: translate(1px, -50%);
  }
}

@media (min-width: 1001px) {
  .top-games {
    --top-game-width: 192px;
    width: 100%;
    max-width: none;
  }

  .top-games__heading {
    min-height: 40px;
    margin-bottom: 0;
  }

  .top-games__title {
    position: relative;
    width: auto;
    height: 40px;
    gap: 10px;
    padding: 0;
    border-radius: 8px;
    background: none;
    isolation: isolate;
  }

  .top-games__title::before {
    content: '';
    position: absolute;
    z-index: -1;
    left: -8px;
    width: calc(100% + 16px);
    max-width: 220px;
    top: 50%;
    height: 32px;
    transform: translateY(-50%);
    background: radial-gradient(ellipse at 30% 50%, rgba(255, 207, 79, 0.34), transparent 72%);
    filter: blur(5px);
    pointer-events: none;
  }
  .top-games__title::after {
    content: '';
    position: absolute;
    left: 8px;
    top: 62%;
    z-index: -1;
    width: calc(100% - 12px);
    max-width: 180px;
    height: 5px;
    background: linear-gradient(90deg, transparent, rgba(255, 207, 79, 0.3) 28%, transparent);
    filter: blur(4px);
    pointer-events: none;
  }
  .top-games__title .top-games__heading-icon { width: 27px; height: 24px; filter: none; opacity: 1; }

  .top-games__title .top-games__title-mark {
    position: relative;
    z-index: 1;
    display: inline-flex;
    height: 24px;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(255, 207, 79, 0.72);
    border-radius: 5px;
    padding: 0 7px;
    background: rgba(255, 191, 48, 0.1);
    color: #ffcf4f;
    font-size: 10px;
    font-weight: 800;
    line-height: 1;
    box-shadow: 0 0 10px rgba(255, 191, 48, 0.18);
  }

  .top-games__title h2 {
    position: relative;
    z-index: 1;
    color: #ffcf4f;
    font-family: var(--font-body);
    font-size: 22px;
    font-weight: 400;
    line-height: 1;
    letter-spacing: 0;
    text-transform: none;
    text-shadow: none;
  }
  .top-games__controls { display: flex; }

  .top-games :deep(.game-carousel) {
    margin-inline: -5px;
    padding-bottom: 0;
  }

  .top-games :deep(.game-carousel > div) {
    gap: 12px;
    padding: 20px 14px 14px;
    scroll-padding-inline: 14px;
  }

  .top-games__item {
    --rank-card-top: 26px;
    padding-top: 26px;
  }
  .top-games__card {
    aspect-ratio: 219 / 259;
    box-shadow: 0 3px 12px rgba(131, 62, 225, 0.25);
    overflow: visible;
    border: 2px solid #5052ae;
    border-radius: 16px;
    background: transparent;
  }

  .top-games__card:hover,
  .top-games__card:focus-visible {
    box-shadow: 0 3px 16px rgba(131, 62, 225, 0.32);
  }

  .top-games__card--fallback :deep(.group\/game-card) {
    box-shadow: none;
  }

  .top-games__media {
    inset: 0;
    border-radius: 14px;
    overflow: hidden;
  }

  .top-games__poster {
    border-radius: 0;
  }

  .top-games__frame,
  .top-games__rank,
  .top-games__item :deep(.top-game-coin-ticker) {
    display: none;
  }

  .top-games__rank-header {
    display: block;
    position: absolute;
    z-index: 9;
    top: -18px;
    left: -20px;
    width: 215px;
    height: 79px;
    pointer-events: none;
  }

  .top-games__rank-header img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: fill;
  }

  .top-games__rank-header--standard {
    left: -13px;
    width: 208px;
    height: 76px;
  }

  .top-games__rank-header span {
    position: absolute;
    top: 30px;
    right: 15px;
    color: #fff;
    font-size: 20px;
    font-weight: 400;
    line-height: 1;
    text-shadow: 0 2px 5px rgba(0, 0, 0, 0.45);
  }

  .top-games__rank-header--standard span {
    top: 26px;
  }
  .top-games__item[data-game-id='11081'] :deep(.top-game-spine) {
    inset: -3.5%;
    width: auto;
    height: auto;
    transform: translateY(-7px);
  }
  .top-games__item[data-game-id='11079'] :deep(.top-game-spine) {
    inset: -4%;
    width: auto;
    height: auto;
    transform: translateY(-7px);
  }
  .top-games__card--fallback :deep(.group\/game-card),
  .top-games__card--fallback :deep(.game-card-media) {
    border-radius: 0 !important;
    clip-path: none;
  }

  .top-games__card--fallback :deep(.game-card-figma-frame),
  .top-games__card--fallback :deep(.game-card-media::after) {
    display: none !important;
  }
}

@media (prefers-reduced-motion: reduce) {
  .top-games__rail--can-scroll::after { animation: none; }
  .top-games__poster { transition: none; }
  .top-games__card:hover .top-games__poster { transform: none; }
}

.top-games__controls button {
  border: 2px solid #30376d;
  border-radius: 6px;
  background: #101640;
  color: #d5d9f0;
  box-shadow: none;
}

.top-games__controls button:not(:disabled):hover {
  border-color: #68639e;
  background: #101640;
  color: #d5d9f0;
  filter: none;
}

.top-games__controls button:disabled {
  border-color: #1b2147;
  background: #0c102b;
  color: #575e80;
  opacity: 1;
}

.top-games__controls svg {
  fill: currentColor;
  stroke: none;
}

@media (min-width: 1001px) {
  .top-games__controls button {
    width: 40px;
    height: 40px;
  }

  .top-games__controls svg {
    width: 19px;
    height: 19px;
  }
}
</style>
