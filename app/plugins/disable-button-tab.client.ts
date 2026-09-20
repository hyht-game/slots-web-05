const CLICKABLE_TAB_SELECTOR = [
  'a[href]:not([data-allow-tab])',
  'button:not([data-allow-tab])',
  '[role="button"]:not([data-allow-tab])',
  'input[type="button"]:not([data-allow-tab])',
  'input[type="submit"]:not([data-allow-tab])',
  'input[type="reset"]:not([data-allow-tab])',
].join(', ')

function disableClickableTab(root: ParentNode) {
  root.querySelectorAll<HTMLElement>(CLICKABLE_TAB_SELECTOR).forEach(disableElementTab)
}

function disableElementTab(element: HTMLElement) {
  if (element.getAttribute('tabindex') === '-1') return

  element.setAttribute('tabindex', '-1')
}

export default defineNuxtPlugin((nuxtApp) => {
  let observerStarted = false

  const startDisableClickableTabObserver = () => {
    if (observerStarted) return

    const appRoot = document.querySelector<HTMLElement>('#__nuxt')
    if (!appRoot) {
      window.requestAnimationFrame(startDisableClickableTabObserver)
      return
    }

    observerStarted = true
    disableClickableTab(appRoot)

    const pendingRoots = new Set<HTMLElement>()
    let scanFrame: number | null = null

    const scheduleScan = (root: HTMLElement) => {
      pendingRoots.add(root)
      if (scanFrame !== null) return

      scanFrame = window.requestAnimationFrame(() => {
        pendingRoots.forEach((pendingRoot) => {
          if (pendingRoot.matches(CLICKABLE_TAB_SELECTOR)) {
            disableElementTab(pendingRoot)
          }
          disableClickableTab(pendingRoot)
        })
        pendingRoots.clear()
        scanFrame = null
      })
    }

    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return
          scheduleScan(node)
        })
      })
    })

    observer.observe(appRoot, {
      childList: true,
      subtree: true,
    })
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startDisableClickableTabObserver, { once: true })
  } else {
    startDisableClickableTabObserver()
  }

  nuxtApp.hook('app:beforeMount', () => {
    const appRoot = document.querySelector<HTMLElement>('#__nuxt')
    if (appRoot) disableClickableTab(appRoot)
  })
})
