<script setup lang="ts">
const DISMISSED_STORAGE_KEY = 'browser-compatibility-notice-dismissed-at-v3'
const DISMISS_DURATION_MS = 24 * 60 * 60 * 1000

const brand = useBrand()
const route = useRoute()
const isOpen = ref(false)
const confirmButtonRef = ref<HTMLButtonElement | null>(null)
const { setPageScrollLocked } = usePageScrollLock()

function supportsCss(property: string, value: string) {
  try {
    return typeof window.CSS?.supports === 'function' && window.CSS.supports(property, value)
  }
  catch {
    return false
  }
}

function getMissingRequiredFeatures() {
  const missing: string[] = []
  const requiredGlobals: Array<[string, unknown]> = [
    ['Promise', window.Promise],
    ['fetch', window.fetch],
    ['URL', window.URL],
    ['MutationObserver', window.MutationObserver],
    ['ResizeObserver', window.ResizeObserver],
    ['requestAnimationFrame', window.requestAnimationFrame],
  ]

  requiredGlobals.forEach(([name, value]) => {
    if (typeof value !== 'function') missing.push(name)
  })

  if (typeof Array.prototype.at !== 'function') missing.push('Array.at')
  if (!supportsCss('display', 'grid')) missing.push('CSS Grid')
  if (!supportsCss('--app-compatibility-check', '1')) missing.push('CSS custom properties')
  if (!supportsCss('aspect-ratio', '1 / 1')) missing.push('CSS aspect-ratio')
  if (!supportsCss('height', '100dvh')) missing.push('Dynamic viewport units')
  if (!supportsCss('width', '1cqw')) missing.push('Container query units')
  if (
    !supportsCss('backdrop-filter', 'blur(1px)')
    && !supportsCss('-webkit-backdrop-filter', 'blur(1px)')
  ) {
    missing.push('Backdrop filter')
  }

  return missing
}

function wasDismissedRecently() {
  try {
    const dismissedAt = Number(window.localStorage.getItem(DISMISSED_STORAGE_KEY))
    return Number.isFinite(dismissedAt) && Date.now() - dismissedAt < DISMISS_DURATION_MS
  }
  catch {
    return false
  }
}

function rememberDismissal() {
  try {
    window.localStorage.setItem(DISMISSED_STORAGE_KEY, String(Date.now()))
  }
  catch {
    // Some privacy modes block localStorage. Closing the current modal still works.
  }
}

function closeModal() {
  rememberDismissal()
  isOpen.value = false
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isOpen.value) closeModal()
}

watch(isOpen, async (open) => {
  if (!import.meta.client) return
  setPageScrollLocked(open)

  if (open) {
    await nextTick()
    confirmButtonRef.value?.focus()
  }
})

onMounted(() => {
  const forcePreview = import.meta.dev && route.query.browserCompatibilityPreview === '1'
  if (forcePreview || (getMissingRequiredFeatures().length > 0 && !wasDismissedRecently())) {
    isOpen.value = true
  }

  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="browser-compatibility" appear>
      <div
        v-if="isOpen"
        class="browser-compatibility"
        role="presentation"
        @click.self="closeModal"
      >
        <section
          class="browser-compatibility__panel app-modal-motion"
          role="dialog"
          aria-modal="true"
          aria-labelledby="browser-compatibility-title"
          aria-describedby="browser-compatibility-description"
          @click.stop
        >
          <div class="browser-compatibility__accent" aria-hidden="true"></div>

          <div class="browser-compatibility__visual" aria-hidden="true">
            <div class="browser-compatibility__window">
              <span class="browser-compatibility__window-bar">
                <i></i><i></i><i></i>
              </span>
              <span class="browser-compatibility__brand">
                <img :src="brand.assets.logoMark" alt="" />
              </span>
              <span class="browser-compatibility__refresh">&#8635;</span>
            </div>
          </div>

          <h2 id="browser-compatibility-title" class="browser-compatibility__title">
            Your Browser Needs an Update
          </h2>
          <p id="browser-compatibility-description" class="browser-compatibility__description">
            For the best experience, please update your browser to the latest version or try a different browser.
          </p>
          <p class="browser-compatibility__note">
            Some layouts, animations, and game interactions may not work correctly with your current browser version.
          </p>

          <button
            ref="confirmButtonRef"
            type="button"
            class="browser-compatibility__button"
            @click="closeModal"
          >
            I Understand
          </button>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.browser-compatibility {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow-y: auto;
  padding: 20px 18px;
  background: rgba(1, 4, 14, 0.8);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}

.browser-compatibility__panel {
  position: relative;
  width: 500px;
  max-width: 100%;
  overflow: hidden;
  box-sizing: border-box;
  border: 1.2px solid transparent;
  border-radius: 20px;
  padding: 32px 34px 28px;
  background:
    linear-gradient(96deg, rgba(5, 18, 38, 0.97) 0%, rgba(12, 13, 39, 0.97) 52%, rgba(29, 8, 36, 0.96) 100%) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.82) 0%, rgba(125, 61, 255, 0.72) 47.62%, rgba(255, 43, 214, 0.8) 95.24%) border-box;
  color: #fff;
  text-align: center;
  box-shadow:
    0 24px 68px rgba(0, 0, 0, 0.58),
    -10px 0 32px rgba(0, 245, 255, 0.08),
    10px 0 34px rgba(255, 43, 214, 0.1),
    0 1px 2px rgba(255, 255, 255, 0.1) inset;
}

.browser-compatibility__panel::before {
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, rgba(0, 245, 255, 0.045), transparent 34%, transparent 66%, rgba(255, 43, 214, 0.055));
  content: '';
  pointer-events: none;
}

.browser-compatibility__accent {
  position: absolute;
  top: 0;
  left: 50%;
  width: 72%;
  height: 1px;
  background: linear-gradient(90deg, transparent, #00f5ff 22%, #7d3dff 52%, #ff2bd6 80%, transparent);
  transform: translateX(-50%);
  box-shadow: 0 0 12px rgba(0, 245, 255, 0.42), 0 0 14px rgba(255, 43, 214, 0.34);
}

.browser-compatibility__visual {
  position: relative;
  width: 124px;
  height: 92px;
  margin: 0 auto 22px;
}

.browser-compatibility__visual::before {
  position: absolute;
  inset: 12px 8px 2px;
  border-radius: 18px;
  background: linear-gradient(90deg, rgba(0, 245, 255, 0.14), rgba(125, 61, 255, 0.12), rgba(255, 43, 214, 0.14));
  content: '';
  filter: blur(16px);
}

.browser-compatibility__window {
  position: absolute;
  top: 4px;
  left: 50%;
  width: 112px;
  height: 80px;
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: 13px;
  background:
    linear-gradient(135deg, rgba(6, 20, 43, 0.98), rgba(24, 9, 39, 0.98)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.52), rgba(125, 61, 255, 0.44), rgba(255, 43, 214, 0.52)) border-box;
  transform: translateX(-50%);
  box-shadow: 0 14px 30px rgba(0, 0, 0, 0.4), 0 0 18px rgba(125, 61, 255, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.09);
}

.browser-compatibility__window-bar {
  display: flex;
  height: 20px;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  border-bottom: 1px solid rgba(63, 204, 241, 0.12);
  background: rgba(2, 13, 31, 0.64);
}

.browser-compatibility__window-bar i {
  display: block;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: rgba(121, 228, 255, 0.58);
}

.browser-compatibility__window-bar i:nth-child(2) {
  background: rgba(157, 104, 255, 0.58);
}

.browser-compatibility__window-bar i:nth-child(3) {
  background: rgba(255, 91, 215, 0.58);
}

.browser-compatibility__brand {
  position: absolute;
  top: 31px;
  left: 50%;
  display: flex;
  width: 42px;
  height: 42px;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(95, 219, 255, 0.28);
  border-radius: 11px;
  background: linear-gradient(135deg, rgba(8, 50, 80, 0.94), rgba(47, 14, 65, 0.94));
  transform: translateX(-50%);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.34), 0 0 12px rgba(0, 245, 255, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

.browser-compatibility__brand img {
  display: block;
  width: 30px;
  height: 30px;
  object-fit: contain;
}

.browser-compatibility__refresh {
  position: absolute;
  right: 4px;
  bottom: 3px;
  display: flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border: 2px solid rgba(5, 12, 28, 0.96);
  border-radius: 50%;
  background: linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 48%, #ff2bd6 95%);
  color: #fff;
  font-size: 22px;
  font-weight: 900;
  line-height: 1;
  transform: rotate(-18deg);
  box-shadow: -2px 2px 10px rgba(0, 245, 255, 0.24), 2px 2px 12px rgba(255, 43, 214, 0.28);
}

.browser-compatibility__title {
  position: relative;
  margin: 0;
  font-family: var(--font-heading);
  font-size: 28px;
  font-weight: 800;
  line-height: 1.18;
  letter-spacing: 0;
}

.browser-compatibility__description {
  position: relative;
  max-width: 424px;
  margin: 15px auto 0;
  color: rgba(213, 226, 240, 0.84);
  font-family: var(--font-body);
  font-size: 14px;
  font-weight: 500;
  line-height: 1.58;
  letter-spacing: 0;
}

.browser-compatibility__note {
  position: relative;
  margin: 20px 0 0;
  padding: 14px 4px 0;
  border-top: 1px solid rgba(56, 215, 239, 0.16);
  color: rgba(163, 181, 207, 0.7);
  font-family: var(--font-body);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.45;
  letter-spacing: 0;
}

.browser-compatibility__button {
  position: relative;
  display: inline-flex;
  width: 220px;
  max-width: 100%;
  height: 46px;
  margin-top: 22px;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  border-radius: 16px;
  background:
    linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 47.62%, #ff2bd6 95.24%) padding-box,
    linear-gradient(90deg, rgba(200, 250, 255, 0.9), rgba(220, 202, 255, 0.78), rgba(255, 203, 245, 0.88)) border-box;
  color: #fff;
  cursor: pointer;
  font-family: var(--font-body);
  font-size: 15px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0;
  box-shadow: -2px 1px 12px rgba(25, 223, 255, 0.28), 2px 1px 13px rgba(243, 36, 210, 0.32), 0 2px 3px rgba(255, 255, 255, 0.24) inset;
  transition: transform 180ms ease, filter 180ms ease;
}

.browser-compatibility__button:hover {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.browser-compatibility__button:focus-visible {
  outline: 2px solid #7efaff;
  outline-offset: 3px;
}

.browser-compatibility__button:active {
  transform: scale(0.98);
}

.browser-compatibility-enter-active,
.browser-compatibility-leave-active {
  transition: opacity 240ms ease;
}

.browser-compatibility-enter-active .browser-compatibility__panel,
.browser-compatibility-leave-active .browser-compatibility__panel {
  transition: opacity 280ms ease, transform 340ms cubic-bezier(0.18, 0.86, 0.24, 1);
}

.browser-compatibility-enter-from,
.browser-compatibility-leave-to,
.browser-compatibility-enter-from .browser-compatibility__panel,
.browser-compatibility-leave-to .browser-compatibility__panel {
  opacity: 0;
}

.browser-compatibility-enter-from .browser-compatibility__panel {
  transform: translateY(14px) scale(0.95);
}

.browser-compatibility-leave-to .browser-compatibility__panel {
  transform: translateY(7px) scale(0.98);
}

@media (max-width: 1000px) {
  .browser-compatibility {
    padding: 16px 14px;
  }

  .browser-compatibility__panel {
    width: 420px;
    padding: 26px 20px 22px;
    border-radius: 17px;
  }

  .browser-compatibility__visual {
    width: 112px;
    height: 84px;
    margin-bottom: 18px;
  }

  .browser-compatibility__window {
    width: 100px;
    height: 73px;
  }

  .browser-compatibility__brand {
    top: 29px;
    width: 36px;
    height: 36px;
  }

  .browser-compatibility__brand img {
    width: 26px;
    height: 26px;
  }

  .browser-compatibility__title {
    font-size: 23px;
  }

  .browser-compatibility__description {
    font-size: 13px;
  }

  .browser-compatibility__note {
    margin-top: 17px;
    padding-top: 12px;
    font-size: 11px;
  }

  .browser-compatibility__button {
    width: 190px;
    height: 43px;
    margin-top: 18px;
    border-radius: 14px;
    font-size: 14px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .browser-compatibility-enter-active,
  .browser-compatibility-leave-active,
  .browser-compatibility-enter-active .browser-compatibility__panel,
  .browser-compatibility-leave-active .browser-compatibility__panel,
  .browser-compatibility__button {
    transition-duration: 1ms;
  }
}
</style>
