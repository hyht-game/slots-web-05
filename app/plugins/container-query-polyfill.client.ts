const MODAL_SELECTOR = '.app-modal-motion, [aria-modal="true"], [role="dialog"]'
const NEW_USER_REWARD_ASPECT_RATIO = 1112 / 638

function setPixelSize(element: HTMLElement, property: 'width' | 'height', value: number) {
  const nextValue = `${Math.max(0, value).toFixed(3)}px`
  if (element.style[property] !== nextValue) element.style[property] = nextValue
}

function syncLegacyContainerGeometry(viewportWidth: number, viewportHeight: number) {
  document.querySelectorAll<HTMLElement>('.new-user-reward').forEach((element) => {
    const width = Math.min(viewportWidth * 0.88, 520, viewportHeight * 0.51637)
    setPixelSize(element, 'width', width)
    setPixelSize(element, 'height', width * NEW_USER_REWARD_ASPECT_RATIO)
  })

  document.querySelectorAll<HTMLElement>('.carnival-modal').forEach((element) => {
    const horizontalGutter = viewportWidth <= 1000 ? 12 : 8
    const width = Math.min(760, viewportWidth - horizontalGutter, viewportHeight * 0.62893 - 7.547)
    setPixelSize(element, 'width', width)
  })

  if (viewportWidth <= 1000) {
    document.querySelectorAll<HTMLElement>('.checkin-shell').forEach((element) => {
      const width = Math.min(viewportWidth - 6, viewportHeight * 0.462)
      setPixelSize(element, 'width', width)
    })
  }
}

function findFixedModalBackdrop(modal: Element) {
  let element: HTMLElement | null = modal instanceof HTMLElement ? modal : modal.parentElement

  while (element) {
    if (window.getComputedStyle(element).position === 'fixed') return element
    element = element.parentElement
  }

  return null
}

export default defineNuxtPlugin(async () => {
  const root = document.documentElement
  const supportsCss = typeof window.CSS?.supports === 'function'
  const supportsContainerUnits = supportsCss && window.CSS.supports('width', '1cqw')
  const supportsDynamicViewport = supportsCss && window.CSS.supports('height', '100dvh')

  if (!supportsContainerUnits) {
    root.classList.add('app-legacy-container-units')
    await import('container-query-polyfill')
  }

  if (supportsContainerUnits && supportsDynamicViewport) return

  if (!supportsDynamicViewport) root.classList.add('app-legacy-viewport-units')

  let viewportFrame = 0
  let currentOrientation = ''
  let stableSmallViewport = { width: 0, height: 0 }
  let stableLargeViewport = { width: 0, height: 0 }

  const isEditableElementFocused = () => {
    const activeElement = document.activeElement
    return activeElement instanceof HTMLElement
      && (activeElement.isContentEditable
        || activeElement.matches('input, textarea, select, [contenteditable="true"]'))
  }

  const syncStableViewportRange = (width: number, height: number) => {
    const orientation = width >= height ? 'landscape' : 'portrait'
    if (orientation !== currentOrientation) {
      currentOrientation = orientation
      stableSmallViewport = { width, height }
      stableLargeViewport = { width, height }
      return
    }

    stableSmallViewport.width = Math.min(stableSmallViewport.width || width, width)
    stableSmallViewport.height = Math.min(stableSmallViewport.height || height, height)
    stableLargeViewport.width = Math.max(stableLargeViewport.width, width)
    stableLargeViewport.height = Math.max(stableLargeViewport.height, height)
  }

  const syncLegacyViewport = () => {
    cancelAnimationFrame(viewportFrame)
    viewportFrame = requestAnimationFrame(() => {
      const viewport = window.visualViewport
      const width = viewport?.width || window.innerWidth
      const height = viewport?.height || window.innerHeight
      const viewportScale = viewport?.scale || 1

      if (!supportsContainerUnits) syncLegacyContainerGeometry(width, height)

      if (supportsDynamicViewport) return

      if (Math.abs(viewportScale - 1) < 0.01 && !isEditableElementFocused()) {
        syncStableViewportRange(width, height)
      }

      const smallWidth = stableSmallViewport.width || width
      const smallHeight = stableSmallViewport.height || height
      const largeWidth = stableLargeViewport.width || window.innerWidth || width
      const largeHeight = stableLargeViewport.height || window.innerHeight || height

      root.style.setProperty('--app-dvh', `${height / 100}px`)
      root.style.setProperty('--app-dvw', `${width / 100}px`)
      root.style.setProperty('--app-svh', `${smallHeight / 100}px`)
      root.style.setProperty('--app-svw', `${smallWidth / 100}px`)
      root.style.setProperty('--app-lvh', `${largeHeight / 100}px`)
      root.style.setProperty('--app-lvw', `${largeWidth / 100}px`)
      root.style.setProperty('--app-visual-viewport-width', `${width}px`)
      root.style.setProperty('--app-visual-viewport-height', `${height}px`)

      document.querySelectorAll(MODAL_SELECTOR).forEach((modal) => {
        findFixedModalBackdrop(modal)?.classList.add('app-legacy-modal-backdrop')
      })
    })
  }

  const observer = new MutationObserver((mutations) => {
    const hasAddedContent = mutations.some(mutation => mutation.addedNodes.length > 0)
    if (hasAddedContent) syncLegacyViewport()
  })

  observer.observe(document.documentElement, { childList: true, subtree: true })
  window.addEventListener('resize', syncLegacyViewport)
  window.addEventListener('orientationchange', syncLegacyViewport)
  window.visualViewport?.addEventListener('resize', syncLegacyViewport)
  syncLegacyViewport()

  const cleanup = () => {
    cancelAnimationFrame(viewportFrame)
    observer.disconnect()
    window.removeEventListener('resize', syncLegacyViewport)
    window.removeEventListener('orientationchange', syncLegacyViewport)
    window.visualViewport?.removeEventListener('resize', syncLegacyViewport)
  }

  import.meta.hot?.dispose(cleanup)
})
