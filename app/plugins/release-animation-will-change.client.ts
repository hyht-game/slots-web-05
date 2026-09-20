function hasRunningAnimation(element: Element) {
  if (typeof element.getAnimations !== 'function') return false

  return element.getAnimations().some((animation) => {
    return animation.playState === 'running'
  })
}

export default defineNuxtPlugin((nuxtApp) => {
  const releasedElements = new WeakSet<HTMLElement>()

  const restoreWillChange = (event: AnimationEvent) => {
    const element = event.target
    if (!(element instanceof HTMLElement) || !releasedElements.has(element)) return

    element.removeAttribute('data-animation-layer-released')
    releasedElements.delete(element)
  }

  const releaseWillChange = (event: AnimationEvent) => {
    const element = event.target
    if (!(element instanceof HTMLElement)) return

    window.requestAnimationFrame(() => {
      if (
        !element.isConnected
        || hasRunningAnimation(element)
        || window.getComputedStyle(element).willChange === 'auto'
      ) return

      element.setAttribute('data-animation-layer-released', '')
      releasedElements.add(element)
    })
  }

  const register = () => {
    document.addEventListener('animationstart', restoreWillChange, { capture: true })
    document.addEventListener('animationend', releaseWillChange, { capture: true })
    document.addEventListener('animationcancel', releaseWillChange, { capture: true })
  }
  // Do not mutate SSR-rendered styles while Vue is still hydrating.
  if (nuxtApp.isHydrating) nuxtApp.hook('app:mounted', register)
  else register()
  if (import.meta.hot) import.meta.hot.dispose(() => {
    document.removeEventListener('animationstart', restoreWillChange, true)
    document.removeEventListener('animationend', releaseWillChange, true)
    document.removeEventListener('animationcancel', releaseWillChange, true)
  })
})
