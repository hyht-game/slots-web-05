<script lang="ts">
const GAME_TITLE_FIT_CACHE_LIMIT = 800
const gameTitleFitCache = new Map<string, string | null>()
</script>

<script setup lang="ts">
import type { Game } from '~/mock/games'

const props = withDefaults(defineProps<{
  game: Game
  imageFetchPriority?: 'auto' | 'high' | 'low'
  imageLoading?: 'eager' | 'lazy'
  launchOnActivate?: boolean
  showFavoriteButton?: boolean
}>(), {
  launchOnActivate: true,
})

const emit = defineEmits<{
  activate: [game: Game]
}>()

const { openGame } = useGameLauncher()
const { user } = useAuth()
const { isGameFavorited, toggleFavoriteGame } = useFavoriteGames()
const imageLoadFailed = ref(false)
const imageLoaded = ref(false)
const imageRef = ref<HTMLImageElement | null>(null)
const hasMounted = ref(false)
const titleRef = ref<HTMLElement | null>(null)
const isFavorited = computed(() => isGameFavorited(props.game.id))
const shouldShowFavoriteButton = computed(() => Boolean(hasMounted.value && props.showFavoriteButton && user.value))

let titleFitFrame: number | null = null

onMounted(() => {
  hasMounted.value = true
  nextTick(scheduleTitleFit)
  // 图片可能在 hydration 之前就已经加载完，load 事件不会再触发。
  if (imageRef.value?.complete && imageRef.value.naturalWidth > 0) imageLoaded.value = true
})

onBeforeUnmount(() => {
  if (titleFitFrame !== null) cancelAnimationFrame(titleFitFrame)
})

watch(() => props.game.thumbnail, () => {
  imageLoadFailed.value = false
  imageLoaded.value = false
})

watch(() => props.game.name, () => {
  nextTick(scheduleTitleFit)
})

function handleImageLoad() {
  imageLoaded.value = true
}

function handleActivate() {
  emit('activate', props.game)
  if (props.launchOnActivate !== false) openGame(props.game)
}

async function handleFavoriteToggle(event: MouseEvent | KeyboardEvent | TouchEvent) {
  event.stopPropagation()
  await toggleFavoriteGame(props.game.id)
  requestAnimationFrame(() => {
    (event.currentTarget as HTMLElement | null)?.blur()
  })
}

function blurAfterPointerActivation(event: MouseEvent | TouchEvent) {
  if (event.detail <= 0) return
  requestAnimationFrame(() => {
    (event.currentTarget as HTMLElement | null)?.blur()
  })
}

function blurCardFocus(event: FocusEvent) {
  ;(event.currentTarget as HTMLElement | null)?.blur()
}

function formatGameName(name: string) {
  return name.replace(/\s+/g, ' ')
}

const formattedGameName = computed(() => formatGameName(props.game.name).trim())
const gameTitleParts = computed(() => (
  formattedGameName.value.split(/(™|\bTM\b)/g).filter(Boolean)
))

function getTitleLineHeight(element: HTMLElement) {
  const style = getComputedStyle(element)
  const lineHeight = Number.parseFloat(style.lineHeight)
  const fontSize = Number.parseFloat(style.fontSize)

  if (Number.isFinite(lineHeight)) return lineHeight
  if (Number.isFinite(fontSize)) return fontSize * 1.08
  return 0
}

function titleFitsInTwoLines(element: HTMLElement, fontSize?: number) {
  const parent = element.parentElement
  const width = element.getBoundingClientRect().width
  if (!parent || width <= 0) return true

  const clone = element.cloneNode(true) as HTMLElement
  clone.setAttribute('aria-hidden', 'true')
  clone.style.position = 'absolute'
  clone.style.left = '0'
  clone.style.top = '0'
  clone.style.zIndex = '-1'
  clone.style.width = `${width}px`
  clone.style.height = 'auto'
  clone.style.maxHeight = 'none'
  clone.style.visibility = 'hidden'
  clone.style.pointerEvents = 'none'
  clone.style.display = 'block'
  clone.style.overflow = 'visible'
  clone.style.setProperty('-webkit-line-clamp', 'unset')
  clone.style.setProperty('-webkit-box-orient', 'unset')
  clone.style.setProperty('line-clamp', 'unset')

  if (Number.isFinite(fontSize)) {
    clone.style.setProperty('font-size', `${fontSize}px`, 'important')
  }
  else {
    clone.style.removeProperty('font-size')
  }

  parent.appendChild(clone)
  const lineHeight = getTitleLineHeight(clone)
  const twoLineTolerance = Math.max(4, lineHeight * 0.22)
  const fits = lineHeight > 0
    ? clone.scrollHeight <= lineHeight * 2 + twoLineTolerance
    : true
  clone.remove()

  return fits
}

function shouldMeasureGameTitle(name: string) {
  const normalizedName = name.replace(/™|\bTM\b/g, '').trim()
  const longestWordLength = normalizedName.split(/\s+/).reduce((length, word) => Math.max(length, word.length), 0)
  return normalizedName.length > 18 || longestWordLength > 10
}

function rememberGameTitleFit(key: string, fontSize: string | null) {
  if (!gameTitleFitCache.has(key) && gameTitleFitCache.size >= GAME_TITLE_FIT_CACHE_LIMIT) {
    const oldestKey = gameTitleFitCache.keys().next().value
    if (oldestKey) gameTitleFitCache.delete(oldestKey)
  }
  gameTitleFitCache.set(key, fontSize)
}

function fitGameTitle() {
  const element = titleRef.value
  if (!element) return

  element.style.removeProperty('--game-title-fitted-size')

  const baseFontSize = Number.parseFloat(getComputedStyle(element).fontSize)
  const titleWidth = element.getBoundingClientRect().width
  if (!Number.isFinite(baseFontSize) || titleWidth <= 0) {
    return
  }

  const cacheKey = `${formattedGameName.value}|${Math.round(titleWidth / 8) * 8}|${baseFontSize.toFixed(1)}`
  if (gameTitleFitCache.has(cacheKey)) {
    const cachedFontSize = gameTitleFitCache.get(cacheKey)
    if (cachedFontSize) element.style.setProperty('--game-title-fitted-size', cachedFontSize)
    return
  }

  if (!shouldMeasureGameTitle(formattedGameName.value) || titleFitsInTwoLines(element)) {
    rememberGameTitleFit(cacheKey, null)
    return
  }

  const minimumScale = titleWidth < 112 ? 0.44 : 0.58
  const minimumFontSize = Math.max(7, baseFontSize * minimumScale)
  let largestFit = minimumFontSize
  let lowerBound = minimumFontSize
  let upperBound = baseFontSize

  if (titleFitsInTwoLines(element, minimumFontSize)) {
    for (let index = 0; index < 4; index += 1) {
      const candidate = (lowerBound + upperBound) / 2

      if (titleFitsInTwoLines(element, candidate)) {
        largestFit = candidate
        lowerBound = candidate
      }
      else {
        upperBound = candidate
      }
    }

    const fittedFontSize = `${largestFit.toFixed(2)}px`
    element.style.setProperty('--game-title-fitted-size', fittedFontSize)
    rememberGameTitleFit(cacheKey, fittedFontSize)
    return
  }

  const minimumFontSizeValue = `${minimumFontSize.toFixed(2)}px`
  element.style.setProperty('--game-title-fitted-size', minimumFontSizeValue)
  rememberGameTitleFit(cacheKey, minimumFontSizeValue)
}

function scheduleTitleFit() {
  if (titleFitFrame !== null) cancelAnimationFrame(titleFitFrame)
  titleFitFrame = requestAnimationFrame(() => {
    titleFitFrame = null
    fitGameTitle()
  })
}

function getGameAccentColor(game: Game) {
  return game.accentColor || '#F3A623'
}

function hexToRgb(hex: string) {
  const normalized = hex.replace('#', '')
  const safeHex = normalized.length === 3
    ? normalized.split('').map(char => `${char}${char}`).join('')
    : normalized
  const value = Number.parseInt(safeHex, 16)

  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  }
}

function getImageFallback(game: Game) {
  const { r, g, b } = hexToRgb(getGameAccentColor(game))
  return `linear-gradient(180deg, rgba(${r}, ${g}, ${b}, 0.82) 0%, rgba(15, 16, 22, 1) 100%)`
}

function getBottomColorOverlay(game: Game) {
  const { r, g, b } = hexToRgb(getGameAccentColor(game))
  return `linear-gradient(180deg, rgba(${r}, ${g}, ${b}, 0) 0%, rgba(${r}, ${g}, ${b}, 0.04) 16%, rgba(${r}, ${g}, ${b}, 0.16) 36%, rgba(${r}, ${g}, ${b}, 0.42) 62%, rgba(${r}, ${g}, ${b}, 0.66) 82%, rgba(${r}, ${g}, ${b}, 0.78) 100%)`
}

</script>

<template>
  <div
    role="button"
    tabindex="0"
    class="group/game-card relative block w-full cursor-pointer rounded-[18px] bg-transparent text-left outline-none"
    @click="handleActivate"
    @focus="blurCardFocus"
    @mouseup="blurAfterPointerActivation"
    @touchend="blurAfterPointerActivation"
    @keydown.enter.prevent="handleActivate"
    @keydown.space.prevent="handleActivate"
  >
    <div class="game-card-media relative aspect-[3/4] overflow-hidden rounded-[18px]">
      <div
        class="absolute inset-0"
        :style="`background: ${getImageFallback(game)};`"
      ></div>

      <img
        v-if="game.thumbnail && !imageLoadFailed"
        ref="imageRef"
        :src="game.thumbnail"
        :alt="game.name"
        class="game-card-image absolute inset-0 h-full w-full select-none object-cover"
        :class="{ 'game-card-image--loaded': imageLoaded }"
        :loading="props.imageLoading || 'lazy'"
        decoding="async"
        :fetchpriority="props.imageFetchPriority || 'auto'"
        draggable="false"
        @load="handleImageLoad"
        @error="imageLoadFailed = true"
      >

      <div
        class="game-card-color-layer game-card-color-layer--bottom-mobile"
        :style="`background: ${getBottomColorOverlay(game)};`"
        aria-hidden="true"
      ></div>

      <div
        class="game-card-caption absolute inset-x-0 bottom-0 z-20 flex min-h-[34%] flex-col justify-end px-1.5 pb-3 pt-10 text-center sm:px-2 sm:pb-4 sm:pt-12"
        :style="`background: ${getBottomColorOverlay(game)};`"
      >
        <h3
          ref="titleRef"
          class="game-card-title text-white drop-shadow-[0_4px_14px_rgba(0,0,0,0.32)]"
        >
          <template v-for="(part, index) in gameTitleParts" :key="`${part}-${index}`">
            <sup v-if="part === '™' || part === 'TM'" class="game-card-title__trademark">{{ part }}</sup>
            <template v-else>{{ part }}</template>
          </template>
        </h3>
        <p class="game-card-provider mt-1.5 truncate text-[clamp(0.5rem,3vw,0.62rem)] leading-none text-white/72 sm:mt-2 sm:text-[clamp(0.66rem,0.88vw,0.78rem)]">
          {{ game.provider }}
        </p>
      </div>

      <img src="/images/home/game-card-gradient.webp" alt="" class="game-card-figma-gradient" aria-hidden="true" draggable="false">
      <span class="game-card-figma-frame" aria-hidden="true"></span>
    </div>

    <div class="game-card-actions">
      <button
        v-if="shouldShowFavoriteButton"
        type="button"
        class="game-card-favorite"
        :class="{ 'game-card-favorite--active': isFavorited }"
        :aria-label="isFavorited ? 'Remove from favorites' : 'Add to favorites'"
        :aria-pressed="isFavorited"
        @click.stop="handleFavoriteToggle"
        @keydown.enter.prevent.stop="handleFavoriteToggle"
        @keydown.space.prevent.stop="handleFavoriteToggle"
      >
        <img
          :src="isFavorited ? '/icons/icon-like-light.svg' : '/icons/icon-like-dark.svg'"
          alt=""
          draggable="false"
        >
      </button>
    </div>
  </div>
</template>

<style scoped>
.group\/game-card {
  overflow: visible;
  border-radius: 16px !important;
  box-shadow: 0 3px 12px rgba(131, 62, 225, 0.22);
}

.game-card-media {
  clip-path: inset(0 round 16px);
  border: 0 !important;
  border-radius: 16px !important;
  box-shadow: 0 12px 26px rgba(0, 0, 0, 0.2);
  transition: box-shadow 0.34s cubic-bezier(0.18, 0.9, 0.24, 1), border-color 0.34s ease;
}

.game-card-figma-gradient,
.game-card-figma-frame {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  max-width: none;
  object-fit: fill;
  pointer-events: none;
}

.game-card-figma-gradient { z-index: 18; }
.game-card-figma-frame {
  z-index: 26;
  border: 2px solid var(--app-game-border);
  border-radius: 16px;
  box-sizing: border-box;
}

.group\/game-card:hover .game-card-media {
  border-color: rgba(255, 255, 255, 0.16);
  box-shadow: 0 24px 30px -12px rgba(0, 0, 0, 0.38);
}

.group\/game-card:active {
  transform: none;
}

/* 缩略图淡入，避免解码完成那一帧直接“砸”进卡片。 */
.game-card-image {
  opacity: 0;
  transform: scale(1.04);
  transform-origin: center center;
  transition:
    opacity 180ms ease,
    transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.game-card-image--loaded {
  opacity: 1;
  transform: scale(1);
}

.game-card-actions {
  position: absolute;
  inset: 0;
  z-index: 30;
  pointer-events: none;
}

.game-card-favorite {
  position: absolute;
  right: 8px;
  bottom: 8px;
  display: inline-flex;
  height: 30px;
  width: 30px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: rgba(8, 10, 16, 0.5);
  pointer-events: auto;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    0 8px 18px rgba(0, 0, 0, 0.24);
}

.game-card-favorite img {
  height: 16px;
  width: 16px;
  pointer-events: none;
}

.game-card-color-layer--bottom-mobile {
  display: none;
}

.game-card-caption {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

.game-card-title {
  display: -webkit-box;
  font-size: var(--game-title-fitted-size, clamp(0.84rem, 6.85vw, 1.12rem));
  -webkit-text-stroke: 1.5px rgba(0, 0, 0, 0.55);
  paint-order: stroke fill;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-family: var(--font-display-condensed);
  font-weight: 400;
  font-kerning: normal;
  letter-spacing: 0.01em;
  line-height: 1.08;
  line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.game-card-title__trademark {
  font-size: 0.42em;
  line-height: 0;
  vertical-align: super;
}

.game-card-title--compact,
.game-card-title--condensed {
  letter-spacing: 0.015em;
  line-height: 1.1;
  overflow-wrap: anywhere;
}

.game-card-title--compact {
  font-size: clamp(0.71rem, 5.4vw, 0.92rem);
}

.game-card-title--condensed {
  font-size: clamp(0.63rem, 4.65vw, 0.75rem);
}

@media (min-width: 640px) {
  .game-card-title {
    font-size: var(--game-title-fitted-size, clamp(1.52rem, 2.45vw, 2.2rem));
  }

  .game-card-title--compact {
    font-size: clamp(1.23rem, 1.95vw, 1.72rem);
  }

  .game-card-title--condensed {
    font-size: clamp(1rem, 1.55vw, 1.38rem);
  }
}

.game-card-provider {
  font-family: var(--font-body);
  font-size: clamp(calc(0.5rem + 2px), calc(3vw + 2px), calc(0.62rem + 2px)) !important;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

@media (min-width: 640px) {
  .game-card-provider {
    font-size: clamp(calc(0.66rem + 2px), calc(0.88vw + 2px), calc(0.78rem + 2px)) !important;
  }
}

@media (prefers-reduced-motion: reduce) {
  .group\/game-card {
    animation: none;
    transition-duration: 1ms;
  }

  .game-card-image {
    transition-duration: 1ms;
  }

  .group\/game-card:hover,
  .group\/game-card:active {
    animation: none;
    transform: none;
  }
}

@media (hover: none) and (pointer: coarse) {
  .group\/game-card {
    transition: none;
  }

  .group\/game-card:hover {
    box-shadow: none;
  }
}

@media (max-width: 1000px) {
  .game-card-favorite {
    right: 5px;
    bottom: 5px;
    width: 24px;
    height: 24px;
  }

  .game-card-favorite img {
    width: 13px;
    height: 13px;
  }

  .game-card-color-layer--bottom-mobile {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 19;
    display: block;
    height: 38%;
    pointer-events: none;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }

  .game-card-caption {
    background: transparent !important;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }

}
</style>
<style src="~/assets/css/game-card-shared.css"></style>
