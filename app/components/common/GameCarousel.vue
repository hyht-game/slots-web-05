<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'

interface Props {
  items: any[]
  autoPlay?: boolean
  autoPlayInterval?: number
  autoPlayItemsPerStep?: number
  dockHover?: boolean
  entryAnimation?: boolean
  loopClones?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  autoPlay: false,
  autoPlayInterval: 4000,
  autoPlayItemsPerStep: 0,
  dockHover: false,
  entryAnimation: true,
  loopClones: true,
})

const emit = defineEmits<{
  reachEnd: []
}>()

const containerRef = ref<HTMLElement | null>(null)
const currentIndex = ref(0)
const isPaused = ref(false)
const isAtStart = ref(true)
const isAtEnd = ref(false)
const loopClonesEnabled = ref(false)
const viewportWidth = ref(0)
const isPointerDragging = ref(false)
const isPointerDragActive = ref(false)
const isPointerInertia = ref(false)
const isDockActive = ref(false)
const hasEmittedReachEnd = ref(false)

let autoplayTimer: ReturnType<typeof setInterval> | null = null
let loopAnimationFrame: number | null = null
let loopAnimationResolve: ((completed: boolean) => void) | null = null
let loopAnimationRestore: (() => void) | null = null
let loopAnimationToken = 0
let dragPointerId: number | null = null
let dragStartX = 0
let dragStartY = 0
let dragLastX = 0
let dragLastTime = 0
let dragVelocity = 0
let hasDraggedPointer = false
let inertiaFrame: number | null = null
let inertiaLastTime = 0
let bounceFrame: number | null = null
let bounceOffset = 0
let loopScrollSettleTimer: ReturnType<typeof setTimeout> | null = null
let dockHoverFrame: number | null = null
let pendingDockContentX: number | null = null
let pendingDockItemIndex: number | null = null
let dockContainerLeft: number | null = null
let dockLayoutDirty = true
let dockRenderedPosition: number | null = null
let dockItemCenters: Array<{ element: HTMLElement, index: number, center: number, left: number, right: number }> = []
let entryAnimationObserver: IntersectionObserver | null = null
const observedEntryAnimationItems = new WeakSet<HTMLElement>()
const POINTER_DRAG_THRESHOLD = 6
const SCROLL_START_THRESHOLD = 12
const LOOP_SCROLL_SETTLE_DELAY = 180

// 获取单个卡片宽度（包含 gap）
function getItemWidth() {
  if (!containerRef.value) return 172
  const first = containerRef.value.querySelector('[data-carousel-item]') as HTMLElement
  if (!first) return 172
  const gap = Number.parseFloat(window.getComputedStyle(containerRef.value).columnGap) || 0
  return first.offsetWidth + gap
}

// 获取可见区域能显示多少个卡片
function getVisibleCount() {
  if (!containerRef.value) return 2
  const width = viewportWidth.value || containerRef.value.offsetWidth
  const gap = Number.parseFloat(window.getComputedStyle(containerRef.value).columnGap) || 0
  // The final visible item has no trailing gap, so include one gap in the
  // available width before dividing by the item stride.
  return Math.max(1, Math.floor(((width + gap) / getItemWidth()) + 0.001))
}

// 计算总页数
const totalPages = computed(() => {
  const visible = getVisibleCount()
  return Math.max(1, Math.ceil(props.items.length / visible))
})

// 循环模式保留前后两组克隆，让自动播放和手动拖动都能双向连续滚动。
const renderedItems = computed(() => (
  loopClonesEnabled.value ? [...props.items, ...props.items, ...props.items] : props.items
))

const canScroll = computed(() => props.items.length > getVisibleCount())
const canScrollPrev = computed(() => canScroll.value && (loopClonesEnabled.value || !isAtStart.value))
const canScrollNext = computed(() => canScroll.value && (loopClonesEnabled.value || !isAtEnd.value))

function getPageWidth() {
  return getItemWidth() * getVisibleCount()
}

function getOriginalMaxScroll() {
  if (!containerRef.value) return 0
  return Math.max(0, getLoopBatchWidth() - containerRef.value.clientWidth)
}

function getLoopBatchWidth() {
  if (!containerRef.value) return 0

  const firstItem = containerRef.value.querySelector('[data-carousel-item]') as HTMLElement | null
  const nextBatchItem = containerRef.value.querySelector(`[data-carousel-index="${props.items.length}"]`) as HTMLElement | null

  if (!firstItem || !nextBatchItem) return props.items.length * getItemWidth()
  return nextBatchItem.offsetLeft - firstItem.offsetLeft
}

function getLoopStartScrollLeft() {
  return loopClonesEnabled.value ? getLoopBatchWidth() : 0
}

function getTrailingBatchStartScrollLeft() {
  return getLoopStartScrollLeft() + getLoopBatchWidth()
}

function getLogicalScrollLeft() {
  if (!containerRef.value) return 0
  if (!loopClonesEnabled.value) return containerRef.value.scrollLeft

  const batchWidth = getLoopBatchWidth()
  if (batchWidth <= 0) return 0
  const offset = containerRef.value.scrollLeft - getLoopStartScrollLeft()
  return ((offset % batchWidth) + batchWidth) % batchWidth
}

function syncLoopClones() {
  loopClonesEnabled.value = props.loopClones && props.autoPlay && props.items.length > getVisibleCount()
}

function updateViewportWidth() {
  viewportWidth.value = containerRef.value?.offsetWidth ?? 0
}

function observeEntryAnimationItems() {
  const container = containerRef.value
  if (!container) return

  if (!props.entryAnimation) {
    entryAnimationObserver?.disconnect()
    entryAnimationObserver = null
    container.querySelectorAll<HTMLElement>('[data-carousel-item].carousel-card-enter')
      .forEach(item => item.classList.remove('carousel-card-enter'))
    return
  }

  const items = container.querySelectorAll<HTMLElement>('[data-carousel-item]:not(.carousel-card-enter)')

  if (!('IntersectionObserver' in window)) {
    items.forEach(item => item.classList.add('carousel-card-enter'))
    return
  }

  if (!entryAnimationObserver) {
    entryAnimationObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return

        const item = entry.target as HTMLElement
        item.classList.add('carousel-card-enter')
        entryAnimationObserver?.unobserve(item)
      })
    }, {
      root: container,
      rootMargin: '0px 160px',
      threshold: 0.01,
    })
  }

  items.forEach((item) => {
    if (observedEntryAnimationItems.has(item)) return
    observedEntryAnimationItems.add(item)
    entryAnimationObserver?.observe(item)
  })
}

// 滚动到指定页
function scrollTo(index: number, behavior: ScrollBehavior = 'smooth', allowLoopClone = false) {
  if (!containerRef.value) return
  const el = containerRef.value
  const targetIndex = Math.max(0, Math.min(index, totalPages.value - 1))

  let targetLeft = Math.min(targetIndex * getPageWidth(), Math.max(0, el.scrollWidth - el.clientWidth))

  if (loopClonesEnabled.value) {
    // 常规页码仍然只在原始列表的滚动范围内计算，避免状态和指示页错乱。
    targetLeft = getLoopStartScrollLeft() + Math.min(targetIndex * getPageWidth(), getOriginalMaxScroll())

    if (allowLoopClone) {
      targetLeft = getTrailingBatchStartScrollLeft()
    }
  }

  if (behavior === 'auto') {
    const previousBehavior = el.style.scrollBehavior
    el.style.scrollBehavior = 'auto'
    el.scrollLeft = targetLeft
    requestAnimationFrame(() => {
      if (containerRef.value === el)
        el.style.scrollBehavior = previousBehavior
    })
    return
  }

  el.scrollTo({
    left: targetLeft,
    behavior,
  })
}

function restartAutoplayAfterManualNavigation() {
  if (!props.autoPlay || isPaused.value) return
  startAutoplay()
}

// 上一页
function scrollPrev(manual = true) {
  if (loopClonesEnabled.value && currentIndex.value <= 0) {
    void runLoopPreviousTransition()
  } else if (loopClonesEnabled.value) {
    void animateLoopPage(currentIndex.value - 1)
  } else {
    scrollTo(currentIndex.value - 1)
  }

  if (manual) restartAutoplayAfterManualNavigation()
}

// 下一页
function scrollNext(manual = true) {
  if (loopClonesEnabled.value && currentIndex.value >= totalPages.value - 1) {
    void runLoopTransition()
  } else if (loopClonesEnabled.value) {
    void animateLoopPage(currentIndex.value + 1)
  } else {
    scrollTo(currentIndex.value + 1)
  }

  if (manual) restartAutoplayAfterManualNavigation()
}

function stopLoopReset() {
  loopAnimationToken += 1

  if (loopAnimationFrame !== null) {
    cancelAnimationFrame(loopAnimationFrame)
    loopAnimationFrame = null
  }

  loopAnimationRestore?.()
  loopAnimationRestore = null

  loopAnimationResolve?.(false)
  loopAnimationResolve = null
}

function easeInOutCubic(progress: number) {
  return progress < 0.5
    ? 4 * progress * progress * progress
    : 1 - Math.pow(-2 * progress + 2, 3) / 2
}

function animateScrollLeft(targetLeft: number, normalizedLeft?: number) {
  const el = containerRef.value
  if (!el) return Promise.resolve(false)

  const startLeft = el.scrollLeft
  const distance = targetLeft - startLeft

  if (Math.abs(distance) < 1) {
    el.scrollLeft = targetLeft
    if (normalizedLeft !== undefined) el.scrollLeft = normalizedLeft
    return Promise.resolve(true)
  }

  const previousBehavior = el.style.scrollBehavior
  const previousSnapType = el.style.scrollSnapType
  const pageWidth = Math.max(getPageWidth(), 1)
  const duration = Math.max(520, Math.min(680, 480 + (Math.abs(distance) / pageWidth) * 120))
  const token = ++loopAnimationToken
  const startTime = performance.now()

  el.style.scrollBehavior = 'auto'
  el.style.scrollSnapType = 'none'
  loopAnimationRestore = () => {
    el.style.scrollBehavior = previousBehavior
    el.style.scrollSnapType = previousSnapType
  }

  return new Promise<boolean>((resolve) => {
    loopAnimationResolve = resolve

    const tick = (now: number) => {
      if (token !== loopAnimationToken || containerRef.value !== el) {
        loopAnimationRestore?.()
        loopAnimationRestore = null
        loopAnimationResolve = null
        resolve(false)
        return
      }

      const progress = Math.min(1, (now - startTime) / duration)
      el.scrollLeft = startLeft + distance * easeInOutCubic(progress)

      if (progress < 1) {
        loopAnimationFrame = requestAnimationFrame(tick)
        return
      }

      el.scrollLeft = targetLeft
      // Clone and original contain the same cards. Remap before the browser
      // paints the completed frame so the loop boundary stays invisible.
      if (normalizedLeft !== undefined) el.scrollLeft = normalizedLeft
      loopAnimationFrame = null
      loopAnimationRestore?.()
      loopAnimationRestore = null
      loopAnimationResolve = null
      resolve(true)
    }

    loopAnimationFrame = requestAnimationFrame(tick)
  })
}

async function animateLoopPage(index: number) {
  if (!containerRef.value || !loopClonesEnabled.value) return

  stopLoopReset()
  const targetIndex = Math.max(0, Math.min(index, totalPages.value - 1))
  const targetLeft = getLoopStartScrollLeft()
    + Math.min(targetIndex * getPageWidth(), getOriginalMaxScroll())
  const completed = await animateScrollLeft(targetLeft)
  if (completed) updateScrollState()
}

async function runLoopTransition() {
  if (!loopClonesEnabled.value) {
    jumpToStart()
    return
  }

  stopLoopReset()
  // 滑到克隆段的同时在同一帧映射回真实首屏，避免恢复 scroll-snap 时出现停顿。
  const completed = await animateScrollLeft(
    getTrailingBatchStartScrollLeft(),
    getLoopStartScrollLeft(),
  )
  if (!completed) return

  currentIndex.value = 0
  isAtStart.value = true
  isAtEnd.value = false
  updateScrollState()
}

async function runLoopPreviousTransition() {
  if (!loopClonesEnabled.value) {
    scrollTo(totalPages.value - 1)
    return
  }

  stopLoopReset()
  // 从真实首屏滑入前置克隆组，并在完成帧映射回中间组的同一位置。
  const previousBatchTarget = getOriginalMaxScroll()
  const completed = await animateScrollLeft(
    previousBatchTarget,
    previousBatchTarget + getLoopBatchWidth(),
  )
  if (!completed) return

  updateScrollState()
}

function jumpToStart() {
  if (!containerRef.value) return
  scrollTo(0, 'auto')
  currentIndex.value = 0
  isAtStart.value = true
  isAtEnd.value = false
}

function normalizeLoopPosition() {
  const el = containerRef.value
  if (!el || !loopClonesEnabled.value || isPointerDragging.value || isPointerInertia.value || loopAnimationFrame !== null) return

  const batchWidth = getLoopBatchWidth()
  if (batchWidth <= 0) return

  const loopStart = getLoopStartScrollLeft()
  const loopEnd = loopStart + batchWidth
  let targetLeft = el.scrollLeft

  if (targetLeft < loopStart) {
    targetLeft += batchWidth
  } else if (targetLeft >= loopEnd) {
    targetLeft -= batchWidth
  }

  if (Math.abs(targetLeft - el.scrollLeft) < 1) return

  const previousBehavior = el.style.scrollBehavior
  el.style.scrollBehavior = 'auto'
  el.scrollLeft = targetLeft
  requestAnimationFrame(() => {
    if (containerRef.value === el) el.style.scrollBehavior = previousBehavior
  })
  updateScrollState()
}

function scheduleLoopNormalization() {
  if (!loopClonesEnabled.value) return
  if (loopScrollSettleTimer) clearTimeout(loopScrollSettleTimer)
  loopScrollSettleTimer = setTimeout(() => {
    loopScrollSettleTimer = null
    normalizeLoopPosition()
  }, LOOP_SCROLL_SETTLE_DELAY)
}

function handleScrollEnd() {
  if (loopScrollSettleTimer) {
    clearTimeout(loopScrollSettleTimer)
    loopScrollSettleTimer = null
  }
  normalizeLoopPosition()
}

// 更新滚动状态
function updateScrollState() {
  if (!containerRef.value) return
  const el = containerRef.value
  // 循环模式下“是否到末尾”只看原始列表的最大可滚动距离，不看克隆段。
  const maxScroll = loopClonesEnabled.value ? getOriginalMaxScroll() : (el.scrollWidth - el.clientWidth)
  const logicalScrollLeft = getLogicalScrollLeft()
  isAtStart.value = logicalScrollLeft <= SCROLL_START_THRESHOLD
  isAtEnd.value = maxScroll <= 1 ? false : Math.abs(logicalScrollLeft - maxScroll) < 2
  const isNearEnd = maxScroll > 1 && maxScroll - logicalScrollLeft <= Math.max(160, el.clientWidth * 1.2)

  // If the first batch exactly fills (or is narrower than) the viewport, there
  // is no scroll event that could request the next batch. Ask the parent for
  // another page until the carousel actually overflows.
  const needsOverflowContent = props.items.length > 0 && maxScroll <= 1
  const hasStartedScrolling = logicalScrollLeft > SCROLL_START_THRESHOLD
  const shouldRequestMore = needsOverflowContent || (hasStartedScrolling && isNearEnd)
  if (shouldRequestMore && !hasEmittedReachEnd.value) {
    hasEmittedReachEnd.value = true
    emit('reachEnd')
  } else if (!shouldRequestMore && hasEmittedReachEnd.value) {
    hasEmittedReachEnd.value = false
  }

  const pageWidth = getPageWidth()
  const index = pageWidth > 0 ? Math.round(logicalScrollLeft / pageWidth) : 0
  currentIndex.value = isAtEnd.value
    ? totalPages.value - 1
    : Math.max(0, Math.min(index, totalPages.value - 1))
}

async function scrollAutoplayItems(itemsPerStep: number) {
  const el = containerRef.value
  if (!el || loopAnimationFrame !== null) return

  const itemStride = getItemWidth()
  if (itemStride <= 0) return

  const step = Math.max(1, Math.floor(itemsPerStep))
  if (!loopClonesEnabled.value) {
    const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth)
    if (maxScrollLeft <= 1) return

    if (el.scrollLeft >= maxScrollLeft - 1) {
      scrollTo(0, 'auto')
      return
    }

    const targetLeft = Math.min(maxScrollLeft, el.scrollLeft + itemStride * step)
    el.scrollTo({ behavior: 'smooth', left: targetLeft })
    return
  }

  const batchWidth = getLoopBatchWidth()
  if (batchWidth <= 0) return

  const loopStart = getLoopStartScrollLeft()
  const loopEnd = loopStart + batchWidth
  const middleBatchLeft = loopStart + getLogicalScrollLeft()

  // Keep autoplay in the middle batch before calculating the next fixed-size
  // step. Remapping equivalent clones does not change the rendered content.
  if (Math.abs(el.scrollLeft - middleBatchLeft) > 1) {
    const previousBehavior = el.style.scrollBehavior
    el.style.scrollBehavior = 'auto'
    el.scrollLeft = middleBatchLeft
    el.style.scrollBehavior = previousBehavior
  }

  const targetLeft = middleBatchLeft + itemStride * step
  const normalizedLeft = targetLeft >= loopEnd
    ? targetLeft - batchWidth
    : undefined
  const completed = await animateScrollLeft(targetLeft, normalizedLeft)
  if (completed) updateScrollState()
}

// 开始自动播放
function startAutoplay() {
  if (!props.autoPlay || isPaused.value) return
  stopAutoplay()
  autoplayTimer = setInterval(() => {
    if (props.autoPlayItemsPerStep > 0) {
      void scrollAutoplayItems(props.autoPlayItemsPerStep)
      return
    }
    scrollNext(false)
  }, props.autoPlayInterval)
}

// 停止自动播放
function stopAutoplay() {
  if (autoplayTimer) {
    clearInterval(autoplayTimer)
    autoplayTimer = null
  }
}

let scrollRafId: number | null = null

async function handleResize() {
  const previousLoopState = loopClonesEnabled.value
  invalidateDockLayout()
  updateViewportWidth()
  syncLoopClones()
  await nextTick()
  if (previousLoopState !== loopClonesEnabled.value) resetToStart()
  updateScrollState()
}

function resetToStart() {
  if (!containerRef.value) return
  jumpToStart()
}

// 节流滚动处理
function handleScroll() {
  if (isPointerDragging.value || isPointerInertia.value) {
    clearDockHover()
  }
  scheduleLoopNormalization()
  if (scrollRafId) return
  scrollRafId = requestAnimationFrame(() => {
    scrollRafId = null
    updateScrollState()
  })
}

function stopInertia() {
  if (inertiaFrame !== null) {
    cancelAnimationFrame(inertiaFrame)
    inertiaFrame = null
  }
  isPointerInertia.value = false
  if (containerRef.value) containerRef.value.style.scrollBehavior = ''
  if (containerRef.value) resetBounce(containerRef.value)
}

function setBounce(el: HTMLElement, offset: number) {
  bounceOffset = Math.max(-12, Math.min(12, offset))
  el.style.transform = `translate3d(${bounceOffset}px, 0, 0)`
}

function stopBounce() {
  if (bounceFrame !== null) {
    cancelAnimationFrame(bounceFrame)
    bounceFrame = null
  }
}

function resetBounce(el: HTMLElement) {
  stopBounce()

  const startOffset = bounceOffset
  if (Math.abs(startOffset) < 0.5) {
    bounceOffset = 0
    el.style.transform = ''
    return
  }

  const startTime = performance.now()
  const duration = 360

  const tick = (now: number) => {
    if (containerRef.value !== el) return

    const progress = Math.min(1, (now - startTime) / duration)
    const eased = 1 - Math.pow(1 - progress, 3)
    setBounce(el, startOffset * (1 - eased))

    if (progress < 1) {
      bounceFrame = requestAnimationFrame(tick)
      return
    }

    bounceFrame = null
    bounceOffset = 0
    el.style.transform = ''
  }

  bounceFrame = requestAnimationFrame(tick)
}

function runInertia(now = performance.now()) {
  if (!containerRef.value || Math.abs(dragVelocity) < 0.02) {
    stopInertia()
    updateScrollState()
    normalizeLoopPosition()
    return
  }

  const el = containerRef.value
  isPointerInertia.value = true
  const maxScroll = el.scrollWidth - el.clientWidth
  const elapsed = Math.min(32, Math.max(1, now - inertiaLastTime))
  inertiaLastTime = now

  const nextLeft = el.scrollLeft - dragVelocity * elapsed

  if (nextLeft < 0 || nextLeft > maxScroll) {
    el.scrollLeft = Math.max(0, Math.min(maxScroll, nextLeft))
    resetBounce(el)
    dragVelocity = 0
  } else {
    el.scrollLeft = nextLeft
    dragVelocity *= Math.pow(0.0025, elapsed / 1000)
  }

  inertiaFrame = requestAnimationFrame(runInertia)
}

function handlePointerDown(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || event.button !== 0 || !containerRef.value || window.innerWidth < 1001 || !canScroll.value) return
  const eventTarget = event.target instanceof Element ? event.target : null
  if (eventTarget?.closest('.game-card-actions')) return

  clearDockHover()
  stopLoopReset()
  stopInertia()
  stopBounce()
  isPaused.value = true
  isPointerDragging.value = true
  isPointerDragActive.value = false
  hasDraggedPointer = false
  dragPointerId = event.pointerId
  dragStartX = event.clientX
  dragStartY = event.clientY
  dragLastX = event.clientX
  dragLastTime = performance.now()
  dragVelocity = 0
  containerRef.value.style.scrollBehavior = 'auto'
  containerRef.value.style.transform = ''
}

function handlePointerMove(event: PointerEvent) {
  updateDockHoverIndex(event)
  if (!isPointerDragging.value || dragPointerId !== event.pointerId || !containerRef.value) return

  const deltaX = event.clientX - dragStartX
  const deltaY = event.clientY - dragStartY
  if (!hasDraggedPointer && Math.abs(deltaX) <= POINTER_DRAG_THRESHOLD) return

  if (!hasDraggedPointer && Math.abs(deltaY) > Math.abs(deltaX) * 0.72) {
    finishPointerDrag(event)
    return
  }

  if (!hasDraggedPointer && !containerRef.value.hasPointerCapture(event.pointerId)) {
    containerRef.value.setPointerCapture(event.pointerId)
  }

  hasDraggedPointer = true
  isPointerDragActive.value = true

  const now = performance.now()
  const elapsed = Math.max(1, now - dragLastTime)
  const movementX = event.clientX - dragLastX
  dragVelocity = movementX / elapsed
  dragLastX = event.clientX
  dragLastTime = now

  const maxScroll = containerRef.value.scrollWidth - containerRef.value.clientWidth
  const nextLeft = containerRef.value.scrollLeft - movementX

  if (nextLeft < 0 || nextLeft > maxScroll) {
    containerRef.value.scrollLeft = Math.max(0, Math.min(maxScroll, nextLeft))
    resetBounce(containerRef.value)
  } else {
    containerRef.value.scrollLeft = nextLeft
    if (Math.abs(bounceOffset) > 0.1) resetBounce(containerRef.value)
  }
  event.preventDefault()
}

function updateDockHoverIndex(event: PointerEvent) {
  const container = containerRef.value
  if (!props.dockHover || event.pointerType !== 'mouse' || window.innerWidth < 1001 || isPointerDragging.value || !container) return

  if (dockLayoutDirty) refreshDockLayout(container)
  if (dockContainerLeft === null) dockContainerLeft = container.getBoundingClientRect().left
  const eventTarget = event.target instanceof Element ? event.target : null
  const hoveredItem = eventTarget?.closest<HTMLElement>('[data-carousel-item]')
  const hoveredIndex = hoveredItem ? Number(hoveredItem.dataset.carouselIndex) : Number.NaN
  pendingDockItemIndex = Number.isFinite(hoveredIndex) ? hoveredIndex : null
  pendingDockContentX = event.clientX - dockContainerLeft + container.scrollLeft
  if (dockHoverFrame !== null) return

  dockHoverFrame = requestAnimationFrame(() => {
    dockHoverFrame = null
    const contentX = pendingDockContentX
    const hoveredIndex = pendingDockItemIndex
    pendingDockContentX = null
    pendingDockItemIndex = null
    if (contentX === null || dockItemCenters.length === 0) return

    const firstItem = dockItemCenters[0]!
    const lastItem = dockItemCenters[dockItemCenters.length - 1]!
    if (hoveredIndex === null && (contentX < firstItem.left || contentX > lastItem.right)) {
      clearDockHover()
      return
    }

    let position = firstItem.index
    if (hoveredIndex !== null) {
      const hoveredLayoutIndex = dockItemCenters.findIndex(item => item.index === hoveredIndex)
      const hoveredLayout = dockItemCenters[hoveredLayoutIndex]
      if (hoveredLayout) {
        const previousLayout = dockItemCenters[hoveredLayoutIndex - 1]
        const nextLayout = dockItemCenters[hoveredLayoutIndex + 1]
        const previousSpan = previousLayout
          ? hoveredLayout.center - previousLayout.center
          : nextLayout
            ? nextLayout.center - hoveredLayout.center
            : 1
        const nextSpan = nextLayout
          ? nextLayout.center - hoveredLayout.center
          : previousSpan
        const centerSpan = contentX < hoveredLayout.center
          ? previousSpan
          : nextSpan
        const localOffset = Math.max(-0.5, Math.min(0.5, (contentX - hoveredLayout.center) / Math.max(1, centerSpan)))
        // The half-step range joins adjacent cards continuously while preserving the transformed card's hit area.
        position = hoveredIndex + localOffset
      }
    }
    else if (contentX >= lastItem.center) {
      position = lastItem.index
    }
    else if (contentX > firstItem.center) {
      let low = 1
      let high = dockItemCenters.length - 1
      while (low < high) {
        const middle = Math.floor((low + high) / 2)
        if (dockItemCenters[middle]!.center < contentX) low = middle + 1
        else high = middle
      }

      const nextItem = dockItemCenters[low]!
      const previousItem = dockItemCenters[low - 1]!
      const span = Math.max(1, nextItem.center - previousItem.center)
      const progress = Math.max(0, Math.min(1, (contentX - previousItem.center) / span))
      position = previousItem.index + (nextItem.index - previousItem.index) * progress
    }

    applyDockPosition(position)
  })
}

function refreshDockLayout(container: HTMLElement) {
  dockItemCenters = Array.from(container.querySelectorAll<HTMLElement>('[data-carousel-item]')).map(item => {
    const left = item.offsetLeft
    const right = left + item.offsetWidth
    return {
      element: item,
      index: Number(item.dataset.carouselIndex),
      center: (left + right) / 2,
      left,
      right,
    }
  })
  dockLayoutDirty = false
}

function invalidateDockLayout() {
  clearDockHover()
  dockLayoutDirty = true
  dockContainerLeft = null
}

function clearDockHover() {
  if (dockHoverFrame !== null) cancelAnimationFrame(dockHoverFrame)
  dockHoverFrame = null
  pendingDockContentX = null
  pendingDockItemIndex = null
  dockRenderedPosition = null
  isDockActive.value = false
  for (const item of dockItemCenters) {
    item.element.style.setProperty('--dock-x', '0px')
    item.element.style.setProperty('--dock-y', '0px')
    item.element.style.setProperty('--dock-scale', '1')
    item.element.style.setProperty('--dock-z', '1')
    item.element.style.setProperty('--dock-random-x', '0px')
  }
}

function handleCarouselMouseLeave() {
  isPaused.value = false
  clearDockHover()
}

function getDockItemStyle(index: number) {
  return {
    '--carousel-item-enter-delay': `${Math.min(index, 8) * 54}ms`,
    '--dock-x': '0px',
    '--dock-y': '0px',
    '--dock-scale': 1,
    '--dock-z': 1,
    '--dock-random-x': '0px',
  }
}

function getDockMotion(index: number, position: number) {
  const distance = Math.abs(index - position)
  let scaleDelta = 0
  let lift = 0
  if (distance <= 1) {
    scaleDelta = 0.065 + 0.055 * (1 - distance)
    lift = 7 + 7 * (1 - distance)
  }
  else if (distance <= 2) {
    scaleDelta = 0.025 + 0.04 * (2 - distance)
    lift = 3 + 4 * (2 - distance)
  }
  else if (distance <= 3) {
    scaleDelta = 0.025 * (3 - distance)
    lift = 3 * (3 - distance)
  }

  return {
    scale: 1 + scaleDelta,
    x: 0,
    y: -lift,
    z: distance < 0.6 ? 4 : distance < 1.5 ? 3 : distance < 2.5 ? 2 : 1,
  }
}

function applyDockPosition(position: number) {
  if (dockRenderedPosition !== null && Math.abs(position - dockRenderedPosition) < 0.001) return
  dockRenderedPosition = position
  isDockActive.value = true

  const motions = dockItemCenters.map(item => getDockMotion(item.index, position))
  const expandedCenters: number[] = []

  if (dockItemCenters.length > 0) {
    expandedCenters[0] = dockItemCenters[0]!.center
    for (let index = 1; index < dockItemCenters.length; index += 1) {
      const previousItem = dockItemCenters[index - 1]!
      const currentItem = dockItemCenters[index]!
      const previousMotion = motions[index - 1]!
      const currentMotion = motions[index]!
      const previousHalfWidth = (previousItem.right - previousItem.left) * previousMotion.scale / 2
      const currentHalfWidth = (currentItem.right - currentItem.left) * currentMotion.scale / 2
      const baseGap = Math.max(0, currentItem.left - previousItem.right)
      expandedCenters[index] = expandedCenters[index - 1]! + previousHalfWidth + baseGap + currentHalfWidth
    }

    const firstIndex = dockItemCenters[0]!.index
    const clampedPosition = Math.max(firstIndex, Math.min(dockItemCenters.at(-1)!.index, position))
    const lowerArrayIndex = Math.max(0, Math.min(dockItemCenters.length - 1, Math.floor(clampedPosition - firstIndex)))
    const upperArrayIndex = Math.min(dockItemCenters.length - 1, lowerArrayIndex + 1)
    const lowerItem = dockItemCenters[lowerArrayIndex]!
    const upperItem = dockItemCenters[upperArrayIndex]!
    const anchorProgress = lowerArrayIndex === upperArrayIndex
      ? 0
      : Math.max(0, Math.min(1, (clampedPosition - lowerItem.index) / Math.max(1, upperItem.index - lowerItem.index)))
    const baseAnchor = lowerItem.center + (upperItem.center - lowerItem.center) * anchorProgress
    const expandedAnchor = expandedCenters[lowerArrayIndex]!
      + (expandedCenters[upperArrayIndex]! - expandedCenters[lowerArrayIndex]!) * anchorProgress
    const rowShift = baseAnchor - expandedAnchor

    for (let index = 0; index < motions.length; index += 1) {
      motions[index]!.x = expandedCenters[index]! + rowShift - dockItemCenters[index]!.center
    }
  }

  for (let index = 0; index < dockItemCenters.length; index += 1) {
    const item = dockItemCenters[index]!
    const motion = motions[index]!
    item.element.style.setProperty('--dock-x', `${motion.x}px`)
    item.element.style.setProperty('--dock-y', `${motion.y}px`)
    item.element.style.setProperty('--dock-scale', String(motion.scale))
    item.element.style.setProperty('--dock-z', String(motion.z))
    item.element.style.setProperty('--dock-random-x', '0px')
  }
}

function finishPointerDrag(event?: PointerEvent) {
  if (!isPointerDragging.value || !containerRef.value) return

  if (event && dragPointerId !== event.pointerId) return
  const pointerId = dragPointerId
  isPointerDragging.value = false
  isPointerDragActive.value = false
  dragPointerId = null

  if (event && containerRef.value.hasPointerCapture(event.pointerId)) {
    containerRef.value.releasePointerCapture(event.pointerId)
  } else if (!event && pointerId !== null && containerRef.value.hasPointerCapture(pointerId)) {
    containerRef.value.releasePointerCapture(pointerId)
  }

  updateScrollState()

  if (!hasDraggedPointer) {
    dragVelocity = 0
    containerRef.value.style.scrollBehavior = ''
    return
  }

  inertiaLastTime = performance.now()
  runInertia(inertiaLastTime)
}

function handlePointerCancel(event: PointerEvent) {
  finishPointerDrag(event)
}

function handlePointerClick(event: MouseEvent) {
  if (!hasDraggedPointer) return

  event.preventDefault()
  event.stopPropagation()
  hasDraggedPointer = false
}

onMounted(async () => {
  updateViewportWidth()
  syncLoopClones()
  await nextTick()
  if (containerRef.value) {
    containerRef.value.addEventListener('scroll', handleScroll, { passive: true })
    containerRef.value.addEventListener('scrollend', handleScrollEnd, { passive: true })
  }
  if (import.meta.client) {
    window.addEventListener('resize', handleResize)
  }
  resetToStart()
  observeEntryAnimationItems()
  startAutoplay()
  updateScrollState()
})

watch(() => props.items.length, async (nextLength, previousLength) => {
  const isAppending = nextLength > previousLength
  const element = containerRef.value

  if (isAppending && element) {
    element.style.scrollSnapType = 'none'
  }

  await nextTick()
  invalidateDockLayout()
  hasEmittedReachEnd.value = false
  updateViewportWidth()
  syncLoopClones()
  await nextTick()
  observeEntryAnimationItems()

  if (!isAppending) {
    resetToStart()
  }

  updateScrollState()

  if (isAppending && element) {
    requestAnimationFrame(() => {
      if (containerRef.value === element) element.style.scrollSnapType = ''
    })
  }
})

watch(() => props.items[0]?.id, async (nextFirstId, previousFirstId) => {
  if (nextFirstId === previousFirstId) return

  await nextTick()
  invalidateDockLayout()
  hasEmittedReachEnd.value = false
  updateViewportWidth()
  syncLoopClones()
  await nextTick()
  observeEntryAnimationItems()
  resetToStart()
  updateScrollState()
})

watch(isPaused, paused => {
  if (paused) {
    stopAutoplay()
    return
  }

  startAutoplay()
})

watch(() => props.autoPlay, async (enabled) => {
  syncLoopClones()
  await nextTick()
  observeEntryAnimationItems()
  if (!enabled) {
    stopAutoplay()
    return
  }

  startAutoplay()
})

watch(() => props.loopClones, async () => {
  syncLoopClones()
  await nextTick()
  observeEntryAnimationItems()
})

onUnmounted(() => {
  clearDockHover()
  stopAutoplay()
  stopLoopReset()
  stopInertia()
  stopBounce()
  entryAnimationObserver?.disconnect()
  entryAnimationObserver = null
  if (loopScrollSettleTimer) clearTimeout(loopScrollSettleTimer)
  if (scrollRafId) cancelAnimationFrame(scrollRafId)
  if (import.meta.client) {
    window.removeEventListener('resize', handleResize)
  }
  if (containerRef.value) {
    containerRef.value.removeEventListener('scroll', handleScroll)
    containerRef.value.removeEventListener('scrollend', handleScrollEnd)
  }
})

defineExpose({
  // 导航按钮放在父组件里，所以把状态和控制方法暴露出去给外层调用。
  canScrollNext,
  canScrollPrev,
  scrollPrev,
  scrollNext,
})
</script>

<template>
  <div
    class="game-carousel relative overflow-hidden group/carousel"
    :class="{
      'game-carousel--can-scroll-next': canScrollNext,
      'game-carousel--can-scroll-prev': canScrollPrev,
      'game-carousel--scrollable': canScroll,
      'game-carousel--dock-hover': props.dockHover,
      'game-carousel--dock-active': isDockActive,
      'game-carousel--dragging': isPointerDragActive,
      'game-carousel--inertia': isPointerInertia,
    }"
    @mouseenter="isPaused = true"
    @mouseleave="handleCarouselMouseLeave"
    @pointerover="handlePointerMove"
    @pointermove="handlePointerMove"
    @click.capture="handlePointerClick"
  >
    <!-- 滚动容器 -->
    <div
      ref="containerRef"
      class="relative flex gap-2 overflow-x-auto scroll-smooth snap-x snap-mandatory scrollbar-hide md:gap-3"
      @pointerdown="handlePointerDown"
      @pointerup="finishPointerDrag"
      @pointercancel="handlePointerCancel"
      @lostpointercapture="finishPointerDrag"
    >
      <div
        v-for="(item, index) in renderedItems"
        :key="`${item?.id ?? 'carousel-item'}-${index}`"
        data-carousel-item
        :data-carousel-index="index"
        class="flex-[0_0_auto] snap-start"
        :style="getDockItemStyle(index)"
      >
        <slot :item="item" :index="index" />
      </div>
    </div>

  </div>
</template>

<style scoped>
/* 隐藏滚动条 */
.scrollbar-hide::-webkit-scrollbar { display: none; }
.scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }

.game-carousel { padding: 0 4px; }

.game-carousel [data-carousel-item] {
  position: relative;
}

.game-carousel [data-carousel-item].carousel-card-enter {
  animation: carousel-card-enter 680ms cubic-bezier(0.18, 0.9, 0.24, 1) backwards;
  animation-delay: var(--carousel-item-enter-delay, 0ms);
}

@keyframes carousel-card-enter {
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

@media (prefers-reduced-motion: reduce) {
  .game-carousel [data-carousel-item].carousel-card-enter {
    animation: none;
    opacity: 1;
    transform: none;
  }
}

.game-carousel::before,
.game-carousel::after {
  position: absolute;
  top: 0;
  bottom: 0;
  /* Keep carousel edge fades below the fixed header layer. */
  z-index: 10;
  width: 132px;
  pointer-events: none;
  content: "";
  opacity: 0;
  transition: opacity 0.28s ease, transform 0.28s ease;
}

.game-carousel::before {
  left: 0;
  background:
    linear-gradient(to left, rgba(21, 25, 32, 0) 0%, rgba(21, 25, 32, 0.42) 42%, rgba(21, 25, 32, 0.92) 100%),
    radial-gradient(120% 74% at 0% 50%, rgba(0, 0, 0, 0.46), transparent 68%);
  transform: translateX(-8px);
}

.game-carousel::after {
  right: 0;
  background:
    linear-gradient(to right, rgba(21, 25, 32, 0) 0%, rgba(21, 25, 32, 0.42) 42%, rgba(21, 25, 32, 0.92) 100%),
    radial-gradient(120% 74% at 100% 50%, rgba(0, 0, 0, 0.46), transparent 68%);
  transform: translateX(8px);
}

.game-carousel--can-scroll-prev::before,
.game-carousel--can-scroll-next::after {
  opacity: 1;
  transform: translateX(0);
}

@media (min-width: 1001px) {
  .game-carousel--scrollable {
    cursor: grab;
  }

  .game-carousel :where(button:not(:disabled), a[href], [role="button"]) {
    cursor: pointer !important;
  }

  .game-carousel :where(button:not(:disabled), a[href], [role="button"]) * {
    cursor: inherit !important;
  }

  .game-carousel > div {
    overscroll-behavior-x: contain;
    overscroll-behavior-y: auto;
    touch-action: pan-x pan-y pinch-zoom;
  }

  .game-carousel--dock-hover {
    overflow: visible;
    margin-block: -46px;
    padding-block: 46px;
  }

  .game-carousel--dock-hover::before,
  .game-carousel--dock-hover::after {
    top: 0;
    bottom: 46px;
  }

  .game-carousel--dock-hover > div {
    margin-top: -46px;
    padding-top: 46px;
    column-gap: 8px;
  }

  .game-carousel--dock-hover [data-carousel-item] {
    z-index: var(--dock-z, 1);
    transform: translate3d(var(--dock-x, 0px), 0, 0);
    transition: transform 160ms cubic-bezier(0.22, 0.8, 0.32, 1);
  }

  .game-carousel--dock-hover [data-carousel-item] :deep(.group\/game-card) {
    transform-origin: center bottom;
    transform: translate3d(0, var(--dock-y, 0px), 0) scale(var(--dock-scale, 1));
    backface-visibility: hidden;
    transition: transform 160ms cubic-bezier(0.22, 0.8, 0.32, 1);
  }

  .game-carousel--dock-active [data-carousel-item],
  .game-carousel--dock-active [data-carousel-item] :deep(.group\/game-card) {
    will-change: transform;
    transition-duration: 72ms;
  }

  .game-carousel--dragging,
  .game-carousel--inertia {
    cursor: grabbing;
  }

  .game-carousel--dragging *,
  .game-carousel--inertia * {
    cursor: grabbing !important;
  }

  .game-carousel--dragging > div,
  .game-carousel--inertia > div {
    scroll-snap-type: none !important;
    scroll-behavior: auto !important;
  }

  .game-carousel--dragging :deep(a),
  .game-carousel--dragging :deep(button),
  .game-carousel--dragging :deep(img) {
    pointer-events: none;
    user-select: none;
  }
}

@media (max-width: 1000px) {
  .game-carousel {
    --carousel-mobile-radius: 18px;
    overflow: hidden;
    border-radius: var(--carousel-mobile-radius);
  }

  .game-carousel > div {
    overscroll-behavior-x: contain;
    overscroll-behavior-y: auto;
    overflow-y: hidden;
    touch-action: pan-x pan-y pinch-zoom;
    -webkit-overflow-scrolling: touch;
  }

  .game-carousel [data-carousel-index="0"] {
    animation: none;
    opacity: 1;
    transform: none;
  }

  .game-carousel::before,
  .game-carousel::after {
    width: 54px;
  }

  .game-carousel::before {
    left: 0;
    border-radius: var(--carousel-mobile-radius) 0 0 var(--carousel-mobile-radius);
    background: linear-gradient(to left, rgba(21, 25, 32, 0) 0%, rgba(21, 25, 32, 0.4) 42%, rgba(21, 25, 32, 0.92) 100%);
  }

  .game-carousel::after {
    right: 0;
    border-radius: 0 var(--carousel-mobile-radius) var(--carousel-mobile-radius) 0;
    background: linear-gradient(to right, rgba(21, 25, 32, 0) 0%, rgba(21, 25, 32, 0.4) 42%, rgba(21, 25, 32, 0.92) 100%);
  }

}

@media (hover: none) and (pointer: coarse) {
  .game-carousel [data-carousel-item] {
    animation: none;
    opacity: 1;
    transform: none;
    will-change: auto;
  }

  .game-carousel::before,
  .game-carousel::after {
    transition: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-carousel--dock-hover [data-carousel-item],
  .game-carousel--dock-hover [data-carousel-item] :deep(.group\/game-card) {
    transform: none;
    transition: none;
  }
}
</style>
