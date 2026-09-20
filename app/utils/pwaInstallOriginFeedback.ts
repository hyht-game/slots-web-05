const FEEDBACK_CLASS = 'pwa-install-origin--feedback'

let feedbackTimer: number | null = null

export function playPwaInstallOriginFeedback() {
  if (!import.meta.client) return

  const target = [...document.querySelectorAll<HTMLElement>('[data-pwa-install-origin]')]
    .find((element) => {
      const rect = element.getBoundingClientRect()
      const style = window.getComputedStyle(element)
      return rect.width > 0
        && rect.height > 0
        && style.display !== 'none'
        && style.visibility !== 'hidden'
    })
  if (!target) return

  if (feedbackTimer !== null) window.clearTimeout(feedbackTimer)
  target.classList.remove(FEEDBACK_CLASS)
  void target.offsetWidth
  target.classList.add(FEEDBACK_CLASS)

  feedbackTimer = window.setTimeout(() => {
    target.classList.remove(FEEDBACK_CLASS)
    feedbackTimer = null
  }, 760)
}
