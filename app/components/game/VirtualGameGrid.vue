<script setup lang="ts">
import type { Game } from '~/mock/games'

const props = withDefaults(defineProps<{
  desktopColumns?: number
  dockHover?: boolean
  games: Game[]
  scrollElement?: HTMLElement | null
  scrollMode?: 'element' | 'window'
  variant?: 'page' | 'search' | 'catalog'
}>(), {
  desktopColumns: 0,
  dockHover: false,
  scrollElement: null,
  scrollMode: 'window',
  variant: 'page',
})

const emit = defineEmits<{
  activate: [game: Game]
}>()

const OVERSCAN_ROWS = 3
const gridRef = ref<HTMLElement | null>(null)
const hasMounted = ref(false)
const animatingRowIndexes = ref<Set<number>>(new Set())
const gridWidth = ref(1)
const viewportWidth = ref(1280)
const viewportHeight = ref(800)
const scrollOffset = ref(0)
const gridStartOffset = ref(0)
let resizeObserver: ResizeObserver | null = null
let rowIntersectionObserver: IntersectionObserver | null = null
let boundScrollTarget: Window | HTMLElement | null = null
let updateFrame: number | null = null
const rowElements = new Map<number, HTMLElement>()
const revealedRowIndexes = reactive(new Set<number>())
const rowAnimationTimers = new Map<number, number>()

const gap = computed(() => {
  if (props.variant === 'catalog') return viewportWidth.value <= 1000 ? 8 : 10
  if (props.variant === 'search') return viewportWidth.value <= 1000 ? 8.8 : 12
  if (viewportWidth.value >= 1024) return 8
  if (viewportWidth.value >= 640) return 10
  return 6
})

const columnCount = computed(() => {
  if (props.variant === 'catalog') {
    if (viewportWidth.value <= 1000) return 4
    return Math.max(4, Math.min(10, Math.floor((gridWidth.value + gap.value) / (138 + gap.value))))
  }
  if (props.variant === 'search') {
    if (viewportWidth.value >= 1920) return 12
    if (viewportWidth.value >= 1440) return 10
    if (viewportWidth.value >= 1024) return 9
    if (viewportWidth.value >= 1001) return 4
    if (viewportWidth.value >= 640) return 3
    return 3
  }

  if (props.desktopColumns > 0 && viewportWidth.value >= 1024) {
    return Math.max(1, Math.floor(props.desktopColumns))
  }

  if (viewportWidth.value < 1001) return 4

  const width = Math.max(gridWidth.value, 1)
  const minimumCardWidth = Math.max(124, (width - 80) / 9)
  return Math.max(1, Math.min(9, Math.floor((width + gap.value) / (minimumCardWidth + gap.value))))
})

const rowCount = computed(() => Math.ceil(props.games.length / columnCount.value))
const cardAspectRatio = computed(() => props.variant === 'catalog'
  ? viewportWidth.value <= 1000 ? 4 / 5 : 219 / 259
  : 3 / 4)
const rowHeight = computed(() => {
  const width = Math.max(gridWidth.value, 1)
  const cardWidth = Math.max(1, (width - gap.value * (columnCount.value - 1)) / columnCount.value)
  return cardWidth / cardAspectRatio.value
})
const rowStride = computed(() => rowHeight.value + gap.value)
const totalSize = computed(() => (
  rowCount.value > 0
    ? rowCount.value * rowHeight.value + (rowCount.value - 1) * gap.value
    : 0
))

const visibleRows = computed(() => {
  if (!hasMounted.value || rowCount.value === 0) return []

  const localOffset = Math.max(0, scrollOffset.value - gridStartOffset.value)
  const firstVisibleRow = Math.floor(localOffset / rowStride.value)
  const lastVisibleRow = Math.ceil((localOffset + viewportHeight.value) / rowStride.value)
  const start = Math.max(0, firstVisibleRow - OVERSCAN_ROWS)
  const end = Math.min(rowCount.value - 1, lastVisibleRow + OVERSCAN_ROWS)

  return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index)
})

const virtualGridStyle = computed(() => ({
  '--virtual-game-card-aspect-ratio': cardAspectRatio.value,
  height: `${Math.max(0, totalSize.value)}px`,
  position: 'relative' as const,
  width: '100%',
}))
const layoutKey = computed(() => `${columnCount.value}-${Math.round(gridWidth.value / 24)}`)

function getRowGames(rowIndex: number) {
  const start = rowIndex * columnCount.value
  return props.games.slice(start, start + columnCount.value)
}

function getRowStyle(rowIndex: number) {
  return {
    display: 'grid',
    gap: `${gap.value}px`,
    gridTemplateColumns: `repeat(${columnCount.value}, minmax(0, 1fr))`,
    left: '0',
    position: 'absolute' as const,
    top: '0',
    transform: `translate3d(0, ${rowIndex * rowStride.value}px, 0)`,
    width: '100%',
  }
}

function isRowAnimating(rowIndex: number) {
  return animatingRowIndexes.value.has(rowIndex)
}

function clearRowAnimationTimer(rowIndex: number) {
  const timer = rowAnimationTimers.get(rowIndex)
  if (timer === undefined) return
  window.clearTimeout(timer)
  rowAnimationTimers.delete(rowIndex)
}

function revealRow(rowIndex: number) {
  if (revealedRowIndexes.has(rowIndex)) return
  revealedRowIndexes.add(rowIndex)
  animatingRowIndexes.value = new Set([...animatingRowIndexes.value, rowIndex])
  clearRowAnimationTimer(rowIndex)
  rowAnimationTimers.set(rowIndex, window.setTimeout(() => {
    const nextAnimatingRows = new Set(animatingRowIndexes.value)
    nextAnimatingRows.delete(rowIndex)
    animatingRowIndexes.value = nextAnimatingRows
    rowAnimationTimers.delete(rowIndex)
  }, 680 + Math.max(0, getRowGames(rowIndex).length - 1) * 24 + 50))
}

function createRowIntersectionObserver() {
  rowIntersectionObserver?.disconnect()
  rowIntersectionObserver = null
  if (!import.meta.client || !('IntersectionObserver' in window)) {
    visibleRows.value.forEach(revealRow)
    return
  }

  rowIntersectionObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting || entry.intersectionRatio < 0.08) return
      const rowIndex = Number((entry.target as HTMLElement).dataset.index)
      if (!Number.isInteger(rowIndex)) return
      revealRow(rowIndex)
      rowIntersectionObserver?.unobserve(entry.target)
    })
  }, {
    root: props.scrollMode === 'element' ? props.scrollElement : null,
    rootMargin: '0px 0px -6% 0px',
    threshold: [0.08],
  })

  rowElements.forEach((element, rowIndex) => {
    if (!revealedRowIndexes.has(rowIndex)) rowIntersectionObserver?.observe(element)
  })
}

function setRowRef(rowIndex: number, element: unknown) {
  const previousElement = rowElements.get(rowIndex)
  if (previousElement) rowIntersectionObserver?.unobserve(previousElement)

  if (!(element instanceof HTMLElement)) {
    rowElements.delete(rowIndex)
    return
  }

  rowElements.set(rowIndex, element)
  if (!revealedRowIndexes.has(rowIndex)) {
    if ('IntersectionObserver' in window) rowIntersectionObserver?.observe(element)
    else revealRow(rowIndex)
  }
}

function updateMeasurements() {
  if (!import.meta.client || !gridRef.value) return

  viewportWidth.value = window.innerWidth
  gridWidth.value = Math.max(1, gridRef.value.clientWidth)

  const gridRect = gridRef.value.getBoundingClientRect()
  if (props.scrollMode === 'element' && props.scrollElement) {
    const scrollRect = props.scrollElement.getBoundingClientRect()
    viewportHeight.value = props.scrollElement.clientHeight
    scrollOffset.value = props.scrollElement.scrollTop
    gridStartOffset.value = gridRect.top - scrollRect.top + props.scrollElement.scrollTop
  }
  else {
    viewportHeight.value = window.innerHeight
    scrollOffset.value = window.scrollY
    gridStartOffset.value = gridRect.top + window.scrollY
  }
}

function scheduleMeasurementUpdate() {
  if (!import.meta.client || updateFrame !== null) return

  updateFrame = window.requestAnimationFrame(() => {
    updateFrame = null
    updateMeasurements()
  })
}

function handleScroll() {
  scrollOffset.value = props.scrollMode === 'element' && props.scrollElement
    ? props.scrollElement.scrollTop
    : window.scrollY
  scheduleMeasurementUpdate()
}

function bindScrollTarget() {
  boundScrollTarget?.removeEventListener('scroll', handleScroll)
  boundScrollTarget = props.scrollMode === 'element' ? props.scrollElement : window
  boundScrollTarget?.addEventListener('scroll', handleScroll, { passive: true })
}

function observeLayout() {
  resizeObserver?.disconnect()
  if (!gridRef.value || !('ResizeObserver' in window)) return

  resizeObserver = new ResizeObserver(scheduleMeasurementUpdate)
  resizeObserver.observe(gridRef.value)
  if (props.scrollMode === 'element' && props.scrollElement) {
    resizeObserver.observe(props.scrollElement)
  }
}

watch(() => props.scrollElement, async () => {
  if (!hasMounted.value) return
  await nextTick()
  bindScrollTarget()
  observeLayout()
  createRowIntersectionObserver()
  updateMeasurements()
})

watch(() => props.games, async () => {
  if (!hasMounted.value) return
  revealedRowIndexes.clear()
  animatingRowIndexes.value = new Set()
  rowAnimationTimers.forEach(timer => window.clearTimeout(timer))
  rowAnimationTimers.clear()
  await nextTick()
  updateMeasurements()
  createRowIntersectionObserver()
})

onMounted(async () => {
  await nextTick()
  updateMeasurements()
  hasMounted.value = true
  bindScrollTarget()
  observeLayout()
  createRowIntersectionObserver()
  window.addEventListener('resize', scheduleMeasurementUpdate, { passive: true })
})

onBeforeUnmount(() => {
  boundScrollTarget?.removeEventListener('scroll', handleScroll)
  boundScrollTarget = null
  resizeObserver?.disconnect()
  resizeObserver = null
  rowIntersectionObserver?.disconnect()
  rowIntersectionObserver = null
  rowElements.clear()
  rowAnimationTimers.forEach(timer => window.clearTimeout(timer))
  rowAnimationTimers.clear()
  window.removeEventListener('resize', scheduleMeasurementUpdate)
  if (updateFrame !== null) window.cancelAnimationFrame(updateFrame)
  updateFrame = null
})
</script>

<template>
  <div
    ref="gridRef"
    class="virtual-game-grid"
    :class="{ 'virtual-game-grid--dock-hover': props.dockHover, 'virtual-game-grid--catalog': props.variant === 'catalog' }"
    :style="hasMounted ? virtualGridStyle : undefined"
  >
    <div
    v-for="rowIndex in visibleRows"
    :key="`${layoutKey}-${rowIndex}`"
    :ref="element => setRowRef(rowIndex, element)"
      class="virtual-game-grid__row"
      :data-index="rowIndex"
      :style="getRowStyle(rowIndex)"
    >
      <div
        v-for="(game, columnIndex) in getRowGames(rowIndex)"
        :key="game.id"
        class="game-card-entry-shell"
        :class="{
          'game-card-entry-shell--pending': !revealedRowIndexes.has(rowIndex),
          'game-card-entry-shell--enter': isRowAnimating(rowIndex),
        }"
        :style="{ '--game-card-entry-delay': `${columnIndex * 24}ms` }"
      >
        <GameCard
          :game="game"
          show-favorite-button
          :image-loading="rowIndex === 0 ? 'eager' : 'lazy'"
          :image-fetch-priority="rowIndex === 0 && columnIndex === 0 ? 'high' : 'auto'"
          @activate="emit('activate', game)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.virtual-game-grid {
  display: block !important;
  min-width: 0;
  contain: layout style;
}

.virtual-game-grid__row {
  min-width: 0;
}

.virtual-game-grid--catalog :deep(.game-card-media) {
  aspect-ratio: var(--virtual-game-card-aspect-ratio);
}

.game-card-entry-shell--pending {
  opacity: 0;
  pointer-events: none;
}

.game-card-entry-shell--enter {
  animation: virtual-game-card-enter 680ms cubic-bezier(0.18, 0.9, 0.24, 1) both;
  animation-delay: var(--game-card-entry-delay, 0ms);
  transform-origin: 50% 62%;
}

@keyframes virtual-game-card-enter {
  0% {
    opacity: 0;
    transform: translate3d(0, 18px, 0) scale(0.965);
  }

  62% {
    opacity: 1;
    transform: translate3d(0, -2px, 0) scale(1.004);
  }

  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@media (min-width: 1001px) {
  .virtual-game-grid--dock-hover .game-card-entry-shell {
    position: relative;
    z-index: 1;
    transition: transform 520ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell :deep(.group\/game-card) {
    transform-origin: center bottom;
    backface-visibility: hidden;
    transition: transform 520ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .virtual-game-grid--dock-hover .virtual-game-grid__row:hover .game-card-entry-shell :deep(.group\/game-card) {
    will-change: transform;
  }

  .virtual-game-grid--dock-hover .virtual-game-grid__row:hover .game-card-entry-shell {
    will-change: transform;
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:hover {
    z-index: 4;
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:hover :deep(.group\/game-card) {
    transform: translate3d(0, -14px, 0) scale(1.12);
    transition-duration: 540ms;
    transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:has(+ .game-card-entry-shell:hover),
  .virtual-game-grid--dock-hover .game-card-entry-shell:hover + .game-card-entry-shell {
    z-index: 3;
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:has(~ .game-card-entry-shell:hover) {
    transform: translate3d(-27px, 0, 0);
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:hover ~ .game-card-entry-shell {
    transform: translate3d(27px, 0, 0);
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:has(+ .game-card-entry-shell:hover) {
    transform: translate3d(-18px, 0, 0);
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:hover + .game-card-entry-shell {
    transform: translate3d(18px, 0, 0);
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:has(+ .game-card-entry-shell:hover) :deep(.group\/game-card),
  .virtual-game-grid--dock-hover .game-card-entry-shell:hover + .game-card-entry-shell :deep(.group\/game-card) {
    transform: translate3d(0, -7px, 0) scale(1.065);
    transition-duration: 520ms;
    transition-delay: 0ms;
    transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:has(+ .game-card-entry-shell + .game-card-entry-shell:hover),
  .virtual-game-grid--dock-hover .game-card-entry-shell:hover + .game-card-entry-shell + .game-card-entry-shell {
    z-index: 2;
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:has(+ .game-card-entry-shell + .game-card-entry-shell:hover) {
    transform: translate3d(-27px, 0, 0);
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:hover + .game-card-entry-shell + .game-card-entry-shell {
    transform: translate3d(27px, 0, 0);
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell:has(+ .game-card-entry-shell + .game-card-entry-shell:hover) :deep(.group\/game-card),
  .virtual-game-grid--dock-hover .game-card-entry-shell:hover + .game-card-entry-shell + .game-card-entry-shell :deep(.group\/game-card) {
    transform: translate3d(0, -3px, 0) scale(1.025);
    transition-duration: 500ms;
    transition-delay: 0ms;
    transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-card-entry-shell--enter {
    animation: none;
    opacity: 1;
    transform: none;
  }

  .virtual-game-grid--dock-hover .game-card-entry-shell,
  .virtual-game-grid--dock-hover .game-card-entry-shell :deep(.group\/game-card) {
    transform: none !important;
    transition: none !important;
  }
}
</style>
