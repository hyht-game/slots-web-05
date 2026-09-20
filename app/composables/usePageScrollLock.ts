import { onBeforeUnmount, ref } from 'vue'

const activeLocks = new Set<symbol>()
let previousHtmlOverflow = ''
let previousBodyOverflow = ''
let previousHtmlOverscroll = ''
let previousBodyOverscroll = ''
let previousBodyPosition = ''
let previousBodyTop = ''
let previousBodyLeft = ''
let previousBodyWidth = ''
let lockedScrollX = 0
let lockedScrollY = 0
let restoreScrollBehavior: (() => void) | null = null

function finishPendingScrollBehaviorRestore() {
  restoreScrollBehavior?.()
}

function applyScrollLock() {
  if (!import.meta.client) return

  finishPendingScrollBehaviorRestore()

  previousHtmlOverflow = document.documentElement.style.overflow
  previousBodyOverflow = document.body.style.overflow
  previousHtmlOverscroll = document.documentElement.style.overscrollBehavior
  previousBodyOverscroll = document.body.style.overscrollBehavior
  previousBodyPosition = document.body.style.position
  previousBodyTop = document.body.style.top
  previousBodyLeft = document.body.style.left
  previousBodyWidth = document.body.style.width
  lockedScrollX = window.scrollX
  lockedScrollY = window.scrollY

  document.documentElement.style.overflow = 'hidden'
  document.body.style.overflow = 'hidden'
  document.documentElement.style.overscrollBehavior = 'contain'
  document.body.style.overscrollBehavior = 'contain'
  document.body.style.position = 'fixed'
  document.body.style.top = `${-lockedScrollY}px`
  document.body.style.left = `${-lockedScrollX}px`
  document.body.style.width = '100%'
}

function restoreScrollLock() {
  if (!import.meta.client) return

  const html = document.documentElement
  const previousScrollBehavior = html.style.scrollBehavior
  html.style.scrollBehavior = 'auto'

  html.style.overflow = previousHtmlOverflow
  document.body.style.overflow = previousBodyOverflow
  html.style.overscrollBehavior = previousHtmlOverscroll
  document.body.style.overscrollBehavior = previousBodyOverscroll
  document.body.style.position = previousBodyPosition
  document.body.style.top = previousBodyTop
  document.body.style.left = previousBodyLeft
  document.body.style.width = previousBodyWidth
  window.scrollTo({ left: lockedScrollX, top: lockedScrollY, behavior: 'auto' })

  let restored = false
  restoreScrollBehavior = () => {
    if (restored) return
    restored = true
    html.style.scrollBehavior = previousScrollBehavior
    restoreScrollBehavior = null
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(finishPendingScrollBehaviorRestore)
  })
}

export function usePageScrollLock() {
  const controller = createPageScrollLockController('page-scroll-lock')

  onBeforeUnmount(controller.unlockPageScroll)

  return controller
}

export function createPageScrollLockController(name = 'page-scroll-lock') {
  const token = Symbol(name)
  const isLocked = ref(false)

  function lockPageScroll() {
    if (isLocked.value) return
    if (activeLocks.size === 0) applyScrollLock()
    activeLocks.add(token)
    isLocked.value = true
  }

  function unlockPageScroll() {
    if (!isLocked.value) return
    activeLocks.delete(token)
    isLocked.value = false
    if (activeLocks.size === 0) restoreScrollLock()
  }

  function setPageScrollLocked(locked: boolean) {
    if (locked) {
      lockPageScroll()
      return
    }

    unlockPageScroll()
  }

  return {
    isLocked,
    lockPageScroll,
    setPageScrollLocked,
    unlockPageScroll,
  }
}
