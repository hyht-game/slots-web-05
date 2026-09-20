<script setup lang="ts">
const shouldBlockLandscape = ref(false)
let landscapeUpdateTimers: number[] = []
let shouldListenLandscape = false

function isPhoneLikeDevice() {
  if (!import.meta.client) return false

  const userAgent = navigator.userAgent || ''
  const isCoarseTouch = window.matchMedia('(pointer: coarse)').matches
    || navigator.maxTouchPoints > 0
  const isTabletUa = /iPad|Tablet/i.test(userAgent)
    || (/Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1)
  const isPhoneUa = /iPhone|iPod|Mobile/i.test(userAgent)
    || (/Android/i.test(userAgent) && /Mobile/i.test(userAgent))
  const viewportShortSide = Math.min(
    window.visualViewport?.width || 0,
    window.innerWidth || 0,
    document.documentElement.clientWidth || 0,
  )
  const screenShortSide = Math.min(window.screen?.width || 0, window.screen?.height || 0)

  // 只给手机设备开启横屏遮罩；iPad / Android 平板即使是触摸设备也不拦截。
  return isCoarseTouch
    && !isTabletUa
    && (isPhoneUa || viewportShortSide <= 1000 || screenShortSide <= 1000)
}

function getViewportLandscapeState() {
  const visualViewport = window.visualViewport
  const viewportWidth = Math.max(
    visualViewport?.width || 0,
    window.innerWidth || 0,
    document.documentElement.clientWidth || 0,
  )
  const viewportHeight = Math.max(
    visualViewport?.height || 0,
    window.innerHeight || 0,
    document.documentElement.clientHeight || 0,
  )
  const orientationType = window.screen?.orientation?.type || ''
  const legacyOrientation = typeof window.orientation === 'number' ? window.orientation : 0

  return orientationType.includes('landscape')
    || Math.abs(legacyOrientation) === 90
    || window.matchMedia('(orientation: landscape)').matches
    || (viewportWidth > viewportHeight && viewportHeight > 0)
}

function updateLandscapeState() {
  if (!import.meta.client) return

  shouldBlockLandscape.value = isPhoneLikeDevice() && getViewportLandscapeState()
}

function scheduleLandscapeStateUpdate() {
  if (!import.meta.client) return

  updateLandscapeState()
  landscapeUpdateTimers.forEach(timer => window.clearTimeout(timer))
  landscapeUpdateTimers = [80, 220, 520].map(delay => window.setTimeout(updateLandscapeState, delay))
}

onMounted(() => {
  shouldListenLandscape = isPhoneLikeDevice()
  if (!shouldListenLandscape) return

  scheduleLandscapeStateUpdate()
  window.addEventListener('resize', scheduleLandscapeStateUpdate, { passive: true })
  window.addEventListener('orientationchange', scheduleLandscapeStateUpdate, { passive: true })
  window.visualViewport?.addEventListener('resize', scheduleLandscapeStateUpdate, { passive: true })
  window.visualViewport?.addEventListener('scroll', scheduleLandscapeStateUpdate, { passive: true })
})

onBeforeUnmount(() => {
  if (!import.meta.client) return

  landscapeUpdateTimers.forEach(timer => window.clearTimeout(timer))
  landscapeUpdateTimers = []
  if (!shouldListenLandscape) return

  window.removeEventListener('resize', scheduleLandscapeStateUpdate)
  window.removeEventListener('orientationchange', scheduleLandscapeStateUpdate)
  window.visualViewport?.removeEventListener('resize', scheduleLandscapeStateUpdate)
  window.visualViewport?.removeEventListener('scroll', scheduleLandscapeStateUpdate)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="mobile-landscape-blocker" appear>
      <div v-if="shouldBlockLandscape" class="mobile-landscape-blocker" role="dialog" aria-modal="true" aria-label="Portrait mode required">
        <div class="mobile-landscape-blocker__panel">
          <div class="mobile-landscape-blocker__phone" aria-hidden="true">
            <span class="mobile-landscape-blocker__phone-screen"></span>
          </div>
          <p class="mobile-landscape-blocker__title">Please Use Portrait Mode</p>
          <p class="mobile-landscape-blocker__copy">
            Please turn on your phone's portrait orientation lock and rotate your device back to vertical mode for the best experience.
          </p>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.mobile-landscape-blocker {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: max(18px, env(safe-area-inset-top)) max(18px, env(safe-area-inset-right)) max(18px, env(safe-area-inset-bottom)) max(18px, env(safe-area-inset-left));
  background:
    radial-gradient(circle at 18% 12%, rgba(164, 31, 253, 0.26), transparent 34%),
    radial-gradient(circle at 82% 82%, rgba(217, 184, 255, 0.16), transparent 36%),
    rgba(10, 12, 18, 0.94);
  color: #fff;
  text-align: center;
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  touch-action: none;
}

.mobile-landscape-blocker__panel {
  width: min(420px, 86vw);
  border: 1px solid rgba(217, 184, 255, 0.18);
  border-radius: 26px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.03)),
    #1b1f27;
  padding: 28px 24px 26px;
  box-shadow:
    0 24px 58px rgba(0, 0, 0, 0.42),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.mobile-landscape-blocker__phone {
  position: relative;
  width: 58px;
  height: 82px;
  margin: 0 auto 18px;
  border: 3px solid rgba(217, 184, 255, 0.9);
  border-radius: 18px;
  box-shadow: 0 0 28px rgba(164, 31, 253, 0.35);
  transform: rotate(-90deg);
  animation: mobile-landscape-phone-rotate 1.8s ease-in-out infinite;
}

.mobile-landscape-blocker__phone::after {
  position: absolute;
  bottom: 5px;
  left: 50%;
  width: 12px;
  height: 3px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.72);
  content: '';
  transform: translateX(-50%);
}

.mobile-landscape-blocker__phone-screen {
  position: absolute;
  inset: 9px 7px 14px;
  border-radius: 12px;
  background: linear-gradient(145deg, rgba(164, 31, 253, 0.34), rgba(217, 184, 255, 0.12));
}

.mobile-landscape-blocker__title {
  margin: 0;
  font-family: var(--font-display-condensed);
  font-size: clamp(24px, 8vw, 34px);
  font-weight: 950;
  line-height: 0.95;
  text-transform: uppercase;
}

.mobile-landscape-blocker__copy {
  margin: 12px auto 0;
  max-width: 340px;
  color: rgba(255, 255, 255, 0.68);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.45;
}

.mobile-landscape-blocker-enter-active,
.mobile-landscape-blocker-leave-active {
  transition: opacity 0.2s ease;
}

.mobile-landscape-blocker-enter-active .mobile-landscape-blocker__panel,
.mobile-landscape-blocker-leave-active .mobile-landscape-blocker__panel {
  transition: transform 0.24s cubic-bezier(0.2, 0.82, 0.18, 1), opacity 0.2s ease;
}

.mobile-landscape-blocker-enter-from,
.mobile-landscape-blocker-leave-to {
  opacity: 0;
}

.mobile-landscape-blocker-enter-from .mobile-landscape-blocker__panel,
.mobile-landscape-blocker-leave-to .mobile-landscape-blocker__panel {
  opacity: 0;
  transform: translateY(10px) scale(0.96);
}

@keyframes mobile-landscape-phone-rotate {
  0%,
  100% {
    transform: rotate(-90deg);
  }

  50% {
    transform: rotate(0deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mobile-landscape-blocker__phone {
    animation: none;
    transform: rotate(0deg);
  }

  .mobile-landscape-blocker-enter-active,
  .mobile-landscape-blocker-leave-active,
  .mobile-landscape-blocker-enter-active .mobile-landscape-blocker__panel,
  .mobile-landscape-blocker-leave-active .mobile-landscape-blocker__panel {
    transition-duration: 1ms;
  }
}
</style>
