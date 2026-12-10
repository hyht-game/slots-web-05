<script setup lang="ts">
type CategoryItem = {
  id: string
  label: string
  gameCount: number
  icon: string
  activeIcon: string
}

const props = defineProps<{
  activeId: string
  categories: CategoryItem[]
  compact?: boolean
}>()
const emit = defineEmits<{ select: [id: string] }>()
const railRef = ref<HTMLElement | null>(null)
const canScrollPrev = ref(false)
const canScrollNext = ref(false)
const activeEdge = ref<'left' | 'right' | null>(null)
let resizeObserver: ResizeObserver | null = null

function updateScrollState() {
  const rail = railRef.value
  if (!rail) return
  canScrollPrev.value = rail.scrollLeft > 2
  canScrollNext.value = rail.scrollLeft < rail.scrollWidth - rail.clientWidth - 2

  const active = rail.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (!active) {
    activeEdge.value = null
    return
  }

  const activeLeft = active.offsetLeft - rail.scrollLeft
  const activeRight = activeLeft + active.offsetWidth
  const edgeTolerance = 3
  if (Math.abs(activeLeft) <= edgeTolerance) activeEdge.value = 'left'
  else if (Math.abs(activeRight - rail.clientWidth) <= edgeTolerance) activeEdge.value = 'right'
  else activeEdge.value = null
}

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}

function scrollCategories(direction: number) {
  const rail = railRef.value
  if (rail) rail.scrollBy({ left: direction * rail.clientWidth / 4, behavior: scrollBehavior() })
}

async function revealActiveCategory() {
  await nextTick()
  const rail = railRef.value
  const active = rail?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (rail && active) {
    const left = active.offsetLeft
    const right = left + active.offsetWidth
    if (left < rail.scrollLeft) rail.scrollTo({ left, behavior: scrollBehavior() })
    else if (right > rail.scrollLeft + rail.clientWidth + 1) {
      rail.scrollTo({ left: right - rail.clientWidth, behavior: scrollBehavior() })
    }
  }
  updateScrollState()
}

watch(() => [props.activeId, props.categories], revealActiveCategory, { flush: 'post' })
onMounted(() => {
  if (railRef.value) {
    resizeObserver = new ResizeObserver(updateScrollState)
    resizeObserver.observe(railRef.value)
  }
  void revealActiveCategory()
})
onBeforeUnmount(() => resizeObserver?.disconnect())
</script>

<template>
  <nav class="catalog-categories" :class="{ 'catalog-categories--compact': compact }" aria-label="Game categories">
    <div ref="railRef" class="catalog-category-rail" @scroll.passive="updateScrollState">
      <button
        v-for="category in categories"
        :key="category.id"
        type="button"
        class="catalog-category"
        :class="{
          'catalog-category--active': category.id === activeId,
          'catalog-category--edge-left': category.id === activeId && activeEdge === 'left',
          'catalog-category--edge-right': category.id === activeId && activeEdge === 'right',
        }"
        :aria-pressed="category.id === activeId"
        @click="emit('select', category.id)"
      >
        <span class="catalog-category__icon">
          <img :src="category.id === activeId ? category.activeIcon : category.icon" alt="" draggable="false">
        </span>
        <span class="catalog-category__label">{{ category.label }}</span>
        <span class="catalog-category__count">{{ category.gameCount }}</span>
      </button>
    </div>
    <button type="button" class="catalog-category-arrow catalog-category-arrow--prev" aria-label="Previous categories" :disabled="!canScrollPrev" @click="scrollCategories(-1)">
      <svg viewBox="0 0 24 32" aria-hidden="true"><path d="m17 4-12 12 12 12" /></svg>
    </button>
    <button type="button" class="catalog-category-arrow catalog-category-arrow--next" aria-label="Next categories" :disabled="!canScrollNext" @click="scrollCategories(1)">
      <svg viewBox="0 0 24 32" aria-hidden="true"><path d="m7 4 12 12L7 28" /></svg>
    </button>
  </nav>
</template>

<style scoped>
.catalog-categories {
  position: relative;
  min-width: 0;
  overflow: hidden;
  border: 1px solid #6865c9;
  border-radius: 17px;
  background: #201a5e;
  box-shadow: inset 0 0 13px #8082f35e, 0 0 3px #6c54de4d;
}
.catalog-category-rail {
  position: relative;
  display: flex;
  height: 142px;
  overflow-x: auto;
  scrollbar-width: none;
  scroll-snap-type: x mandatory;
  overscroll-behavior-x: contain;
}
.catalog-category-rail::-webkit-scrollbar { display: none; }
.catalog-category {
  position: relative;
  display: flex;
  flex: 0 0 25%;
  min-width: 0;
  height: 100%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 6px 24px;
  border: 0;
  background: transparent;
  color: #939cc9;
  font-family: var(--font-body);
  line-height: 1.1;
  scroll-snap-align: start;
}
.catalog-category::after {
  content: '';
  position: absolute;
  inset: 13px 0 13px auto;
  width: 1px;
  background: #7c7ed06b;
}
.catalog-category--active {
  background: linear-gradient(180deg, #4218bb, #1a126c 30%, #211278 74%, #4522bb);
  color: #fff;
  box-shadow: inset 0 0 0 1px #a96aff, inset 0 0 23px #9226ff75;
}
.catalog-category--active::after { background: #a976fc; inset-block: 0; }
.catalog-category--active.catalog-category--edge-left,
.catalog-category--active.catalog-category--edge-right {
  background: transparent;
  box-shadow: none;
}
.catalog-category--active.catalog-category--edge-left::before,
.catalog-category--active.catalog-category--edge-right::before {
  position: absolute;
  z-index: 0;
  inset: 0;
  content: '';
  background-image: url('/images/games/catalog-active-edge-desktop.webp');
  background-position: center;
  background-repeat: no-repeat;
  background-size: 100% 100%;
}
.catalog-category--active.catalog-category--edge-left::before { transform: rotate(180deg); }
.catalog-category--active.catalog-category--edge-left::after,
.catalog-category--active.catalog-category--edge-right::after { display: none; }
.catalog-category > span { position: relative; z-index: 1; }
.catalog-category__icon { display: grid; place-items: center; width: 84px; height: 78px; }
.catalog-category__icon img { width: 84px; height: 84px; object-fit: contain; }
.catalog-category__label { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 20px; font-weight: 400; }
.catalog-category__count { font-size: 20px; font-variant-numeric: tabular-nums; }
.catalog-category-arrow {
  position: absolute;
  z-index: 2;
  top: 50%;
  display: grid;
  place-items: center;
  width: 28px;
  height: 44px;
  padding: 0;
  transform: translateY(-50%);
  border: 0;
  background: transparent;
  color: #939cc9;
}
.catalog-category-arrow--prev { left: 5px; }
.catalog-category-arrow--next { right: 5px; }
.catalog-category-arrow svg { width: 22px; height: 30px; fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.catalog-category-arrow:disabled { opacity: .55; cursor: default; }
.catalog-category:focus-visible, .catalog-category-arrow:focus-visible { outline: 2px solid #d7c1ff; outline-offset: -4px; }
.catalog-categories--compact { border-radius: 13px; }
.catalog-categories--compact .catalog-category-rail { height: 46px; }
.catalog-categories--compact .catalog-category { flex-direction: row; gap: 6px; padding: 4px 24px; }
.catalog-categories--compact .catalog-category::after { inset-block: 4px; }
.catalog-categories--compact .catalog-category--active::after { inset-block: 0; }
.catalog-categories--compact .catalog-category__icon { width: 36px; height: 36px; flex-shrink: 0; }
.catalog-categories--compact .catalog-category__icon img { width: 36px; height: 36px; }
.catalog-categories--compact .catalog-category__label,
.catalog-categories--compact .catalog-category__count { font-size: 18px; line-height: 1.1; }
@media (hover: hover) {
  .catalog-category:not(.catalog-category--active):hover { color: #e3e6ff; background: #5750a61f; }
  .catalog-category-arrow:not(:disabled):hover { color: #fff; }
}
@media (max-width: 1000px) {
  .catalog-categories { border-width: 2px; border-radius: 27px; }
  .catalog-category-rail { height: clamp(80px, 16vw, 120px); }
  .catalog-category { padding: 3px 12px; }
  .catalog-category::after { inset-block: 4px; }
  .catalog-category--active::after { inset-block: 0; }
  .catalog-category--active.catalog-category--edge-left::before,
  .catalog-category--active.catalog-category--edge-right::before {
    background-image: url('/images/games/catalog-active-edge-mobile.webp');
  }
  .catalog-category__icon { width: 48px; height: 43px; }
  .catalog-category__icon img { width: 48px; height: 48px; }
  .catalog-category__label, .catalog-category__count { font-size: clamp(11px, 2.8vw, 16px); line-height: 1.05; }
  .catalog-category-arrow { width: 22px; }
  .catalog-category-arrow--prev { left: 0; }
  .catalog-category-arrow--next { right: 0; }
  .catalog-category-arrow svg { width: 16px; height: 24px; }
  .catalog-categories--compact { border-width: 1px; border-radius: 13px; }
  .catalog-categories--compact .catalog-category-rail { height: 44px; }
  .catalog-categories--compact .catalog-category { flex: 0 0 50%; gap: 4px; padding: 4px 18px; }
  .catalog-categories--compact .catalog-category__icon,
  .catalog-categories--compact .catalog-category__icon img { width: 28px; height: 28px; }
  .catalog-categories--compact .catalog-category__label,
  .catalog-categories--compact .catalog-category__count { font-size: 13px; }
}
</style>
