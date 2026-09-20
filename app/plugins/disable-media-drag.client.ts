export default defineNuxtPlugin(() => {
  function disableImageToolbar(target: Element) {
    if (target instanceof HTMLImageElement) {
      target.setAttribute('galleryimg', 'no')
      target.draggable = false
      return
    }

    target.querySelectorAll('img').forEach((image) => {
      image.setAttribute('galleryimg', 'no')
      image.draggable = false
    })
  }

  const appRoot = document.querySelector<HTMLElement>('#__nuxt')
  if (!appRoot) return

  disableImageToolbar(appRoot)

  const pendingRoots = new Set<Element>()
  let scanFrame: number | null = null

  const scheduleScan = (root: Element) => {
    pendingRoots.add(root)
    if (scanFrame !== null) return

    scanFrame = window.requestAnimationFrame(() => {
      pendingRoots.forEach(disableImageToolbar)
      pendingRoots.clear()
      scanFrame = null
    })
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (node instanceof Element) scheduleScan(node)
      })
    }
  })

  observer.observe(appRoot, {
    childList: true,
    subtree: true,
  })

  document.addEventListener('dragstart', event => {
    const target = event.target
    if (!(target instanceof Element)) return

    if (target.closest('img, svg, picture, video, canvas')) {
      event.preventDefault()
    }
  }, { capture: true })
})
