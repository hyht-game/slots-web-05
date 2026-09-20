<script setup lang="ts">
import { playPwaInstallOriginFeedback } from '~/utils/pwaInstallOriginFeedback'

const { closeInstallGuide, finishInstallGuideLeave, isOpen, mode } = useInstallGuide()
const brand = useBrand()
const { setPageScrollLocked } = usePageScrollLock()
const { packageConfig, refreshPackageConfig } = useGameConfig()
const { getRememberedExternalBrowserTargetUrl } = useExternalBrowser()
const { toast } = useToast()
const prefersReducedMotion = ref(false)
const motionOffsetX = ref(0)
const motionOffsetY = ref(0)
const motionStyle = computed(() => ({
  '--pwa-guide-origin-x': `${motionOffsetX.value}px`,
  '--pwa-guide-origin-y': `${motionOffsetY.value}px`,
}))
const motionDuration = computed(() => prefersReducedMotion.value
  ? { enter: 1, leave: 1 }
  : { enter: 900, leave: 620 })
const isIosSafariGuide = computed(() => mode.value === 'ios-safari')
const isIosNonSafariInstallGuide = computed(() => mode.value === 'ios-chrome')
const isExternalBrowserGuide = computed(() => mode.value === 'external-browser-default')
const installRewardLabel = computed(() => {
  const reward = packageConfig.value.installReward
  const displayReward = Number.isFinite(reward) && reward > 0 ? reward : 5
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(displayReward)
})

const guideContent = computed(() => {
  if (mode.value === 'external-browser-default') return brand.copy.pwaInstallGuide.externalBrowserDefault
  if (mode.value === 'ios-chrome') return brand.copy.pwaInstallGuide.iosChrome
  if (mode.value === 'ios-safari') return brand.copy.pwaInstallGuide.iosSafari
  if (mode.value === 'mac-firefox') return brand.copy.pwaInstallGuide.macFirefox
  return brand.copy.pwaInstallGuide.default
})

function updateMotionOrigin() {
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
  if (!target) {
    motionOffsetX.value = 0
    motionOffsetY.value = 0
    return
  }

  const rect = target.getBoundingClientRect()
  motionOffsetX.value = rect.left + rect.width / 2 - document.documentElement.clientWidth / 2
  motionOffsetY.value = rect.top + rect.height / 2 - document.documentElement.clientHeight / 2
}

function handleAfterLeave() {
  setPageScrollLocked(false)
  playPwaInstallOriginFeedback()
  finishInstallGuideLeave()
}

function handleBackdropClick(event: MouseEvent) {
  if (event.target === event.currentTarget) closeInstallGuide()
}

async function handleInstallGuideButtonClick() {
  if (isExternalBrowserGuide.value) {
    await copyPlatformUrl()
    return
  }

  if (isIosNonSafariInstallGuide.value) {
    const copied = await copyPlatformUrl()
    if (!copied) return
  }

  closeInstallGuide()
}

async function copyPlatformUrl() {
  if (!import.meta.client) return false

  const platformUrl = getRememberedExternalBrowserTargetUrl()

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(platformUrl)
      toast('Copied successfully.', 'success')
      return true
    }

    const textarea = document.createElement('textarea')
    textarea.value = platformUrl
    textarea.setAttribute('readonly', 'true')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()

    const copied = document.execCommand('copy')
    document.body.removeChild(textarea)

    if (copied) {
      toast('Copied successfully.', 'success')
      return true
    }
  }
  catch {
    toast('Failed to copy platform link.', 'error')
    return false
  }

  toast('Failed to copy platform link.', 'error')
  return false
}

watch(isOpen, open => {
  if (!import.meta.client) return

  if (open) {
    updateMotionOrigin()
    setPageScrollLocked(true)
    if (isIosSafariGuide.value) void refreshPackageConfig().catch(() => undefined)
  }
}, { immediate: true })

onMounted(() => {
  prefersReducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.addEventListener('resize', updateMotionOrigin, { passive: true })
  window.addEventListener('orientationchange', updateMotionOrigin, { passive: true })
})

onUnmounted(() => {
  if (!import.meta.client) return

  window.removeEventListener('resize', updateMotionOrigin)
  window.removeEventListener('orientationchange', updateMotionOrigin)
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="pwa-guide-origin" appear :duration="motionDuration" @after-leave="handleAfterLeave">
      <div
        v-if="isOpen"
        class="pb-dialog-backdrop"
        :class="isIosSafariGuide
          ? 'install-guide-ios-backdrop'
          : 'fixed inset-0 z-[10010] flex items-center justify-center overflow-y-auto bg-black/72 px-4 py-6 backdrop-blur-[8px]'"
        :style="motionStyle"
        @click="handleBackdropClick"
      >
        <div v-if="isIosSafariGuide" class="install-guide-ios install-guide-motion" @click.stop>
          <button
            type="button"
            class="install-guide-ios__close"
            aria-label="Close install guide"
            @click="closeInstallGuide()"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" class="h-5 w-5">
              <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.6" d="M6 6 18 18M18 6 6 18" />
            </svg>
          </button>

          <h2 class="install-guide-ios__title">
            <span>Add to home screen</span>
            <span>
              to earn <strong>{{ installRewardLabel }} SC</strong>
            </span>
          </h2>

          <div class="install-guide-ios__scroll" aria-label="iOS Safari install guide">
            <img
              :src="brand.assets.iosInstallGuideMain"
              :alt="`Tap the three dots in the bottom right corner, choose Share, view more, then add ${brand.name} to your Home Screen.`"
              class="install-guide-ios__image"
            />
          </div>

          <img
            :src="brand.assets.iosInstallGuideHand"
            alt=""
            class="install-guide-ios__hand"
            aria-hidden="true"
          />
        </div>

        <div v-else class="install-guide-modal install-guide-motion relative w-full max-w-[460px] overflow-hidden rounded-[28px] border border-white/8 bg-[#171B22] p-6 text-white shadow-[0_26px_80px_rgba(0,0,0,0.42)] sm:p-7" @click.stop>
          <button
            type="button"
            class="install-guide-modal__close"
            aria-label="Close install guide"
            @click="closeInstallGuide()"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" class="h-5 w-5">
              <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.6" d="M6 6 18 18M18 6 6 18" />
            </svg>
          </button>

          <div class="install-guide-modal__hero">
            <img :src="brand.assets.logoMark" :alt="brand.name" class="install-guide-modal__logo" />
          </div>

          <h2 class="install-guide-modal__title">
            {{ guideContent.title }}
          </h2>
          <p class="install-guide-modal__copy">
            {{ guideContent.copy }}
          </p>

          <div class="install-guide-steps">
            <div v-for="(step, index) in guideContent.steps" :key="step" class="install-guide-step">
              <span class="install-guide-step__index">{{ index + 1 }}</span>
              <p>{{ step }}</p>
            </div>
          </div>

          <p class="install-guide-modal__hint">
            {{ guideContent.hint }}
          </p>

          <button
            type="button"
            class="install-guide-modal__button"
            @click="handleInstallGuideButtonClick()"
          >
            {{ isExternalBrowserGuide ? 'Copy URL' : 'Got It' }}
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.install-guide-ios-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10010;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  overflow: hidden;
  padding: max(14px, env(safe-area-inset-top)) 8px 0;
  background: #0b1018;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.install-guide-ios {
  position: relative;
  display: flex;
  width: min(94%, 392px);
  height: 100%;
  flex-direction: column;
  justify-content: center;
  background: #0b1018;
}

.install-guide-ios__close {
  position: fixed;
  right: max(10px, env(safe-area-inset-right));
  top: max(6px, env(safe-area-inset-top));
  z-index: 4;
  display: inline-flex;
  height: 34px;
  width: 34px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.48);
  color: rgba(255, 255, 255, 0.9);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.34);
  transition: transform 0.18s ease, background 0.18s ease;
}

.install-guide-ios__close:hover {
  background: rgba(0, 0, 0, 0.62);
  transform: scale(1.04);
}

.install-guide-ios__title {
  flex: 0 0 auto;
  margin: 28px 0 14px;
  color: #fff;
  font-size: clamp(28px, 8vw, 40px);
  font-family: var(--font-heading);
  font-weight: 800;
  letter-spacing: 0;
  line-height: 1.16;
  overflow-wrap: anywhere;
  text-align: center;
  text-wrap: balance;
}

.install-guide-ios__title span {
  display: block;
}

.install-guide-ios__title strong {
  color: #ffd800;
  font: inherit;
}

.install-guide-ios__scroll {
  flex: 1 1 auto;
  width: 100%;
  max-height: calc(100dvh - max(14px, env(safe-area-inset-top)) - 104px);
  overflow-y: auto;
  border-radius: 22px 22px 0 0;
  background: #0b1018;
  box-shadow: 0 -12px 44px rgba(0, 0, 0, 0.22);
  scrollbar-width: none;
}

.install-guide-ios__scroll::-webkit-scrollbar {
  display: none;
}

.install-guide-ios__image {
  display: block;
  width: 100%;
  height: auto;
  user-select: none;
  -webkit-user-drag: none;
}

.install-guide-ios__hand {
  position: fixed;
  right: max(46px, calc(env(safe-area-inset-right) + 36px));
  bottom: max(28px, calc(env(safe-area-inset-bottom) + 20px));
  z-index: 3;
  width: clamp(22px, 6vw, 32px);
  height: auto;
  pointer-events: none;
  transform: translate3d(0, -8px, 0) rotate(180deg);
  transform-origin: 50% 82%;
  filter:
    drop-shadow(0 6px 0 rgba(0, 0, 0, 0.3))
    drop-shadow(0 16px 24px rgba(0, 0, 0, 0.46));
  animation: install-guide-ios-hand-point 1.18s ease-in-out infinite;
}

.install-guide-modal {
  background:
    radial-gradient(circle at 18% 0%, rgba(255, 153, 43, 0.18), transparent 30%),
    radial-gradient(circle at 86% 12%, rgba(164, 31, 253, 0.28), transparent 36%),
    linear-gradient(180deg, #20242d 0%, #141821 100%);
}

.install-guide-modal::before {
  position: absolute;
  inset: 1px;
  border-radius: inherit;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.08), transparent 38%);
  content: '';
  pointer-events: none;
}

.install-guide-modal__close {
  position: absolute;
  right: 14px;
  top: 14px;
  z-index: 3;
  display: inline-flex;
  height: 34px;
  width: 34px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  color: rgba(255, 255, 255, 0.74);
  background: rgba(255, 255, 255, 0.08);
  transition: color 0.18s ease, transform 0.18s ease, background 0.18s ease;
}

.install-guide-modal__close:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.12);
  transform: scale(1.04);
}

.install-guide-modal__hero {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 14px 0 0;
}

.install-guide-modal__logo {
  display: block;
  width: 112px;
  height: auto;
  object-fit: contain;
  user-select: none;
  -webkit-user-drag: none;
}

.install-guide-modal__title {
  position: relative;
  z-index: 1;
  margin: 18px 0 0;
  color: #fff;
  font-family: var(--font-heading);
  font-size: 29px;
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: 0;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.install-guide-modal__copy {
  position: relative;
  z-index: 1;
  margin: 10px 0 0;
  max-width: 380px;
  color: rgba(255, 255, 255, 0.66);
  font-size: 14px;
  font-weight: 650;
  line-height: 1.55;
}

.install-guide-steps {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 10px;
  margin-top: 20px;
}

.install-guide-step {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.045);
  padding: 12px 13px;
  color: rgba(255, 255, 255, 0.78);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.42;
}

.install-guide-step p {
  margin: 0;
}

.install-guide-step strong {
  color: #fff;
  font-weight: 950;
}

.install-guide-step__index {
  display: inline-flex;
  height: 28px;
  width: 28px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: rgba(255, 153, 43, 0.14);
  color: #FFB45A;
  font-size: 12px;
  font-weight: 950;
  box-shadow: inset 0 0 0 1px rgba(255, 153, 43, 0.18);
}

.install-guide-modal__hint {
  position: relative;
  z-index: 1;
  margin: 16px 0 0;
  color: rgba(255, 255, 255, 0.44);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.45;
}

.install-guide-modal__button {
  position: relative;
  z-index: 1;
  display: inline-flex;
  width: 100%;
  height: 48px;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  margin-top: 22px;
  border-radius: 16px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), transparent 34%),
    linear-gradient(180deg, #B330FF 0%, #7B19E2 100%);
  color: #fff;
  font-size: 13px;
  font-weight: 950;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  box-shadow:
    0 14px 30px rgba(145, 35, 232, 0.34),
    inset 0 -3px 0 rgba(68, 0, 138, 0.2);
  transition: filter 0.18s ease, transform 0.18s ease;
}

.install-guide-modal__button::before {
  position: absolute;
  inset: -38% -70%;
  background: linear-gradient(110deg, transparent 38%, rgba(255, 255, 255, 0.42) 50%, transparent 62%);
  content: '';
  opacity: 0.75;
  transform: translateX(-62%) skewX(-12deg);
  animation: install-guide-button-shine 3.8s ease-in-out infinite;
}

.install-guide-modal__button:hover {
  filter: brightness(1.06);
  transform: translateY(-1px);
}

.install-guide-modal__button:active {
  filter: brightness(0.96);
  transform: translateY(1px) scale(0.982);
}

@keyframes install-guide-button-shine {
  0%,
  42% {
    transform: translateX(-62%) skewX(-12deg);
    opacity: 0;
  }

  58% {
    opacity: 0.72;
  }

  100% {
    transform: translateX(62%) skewX(-12deg);
    opacity: 0;
  }
}

@keyframes install-guide-ios-hand-point {
  0%,
  100% {
    transform: translate3d(0, -8px, 0) rotate(180deg) scale(1);
  }

  50% {
    transform: translate3d(0, 10px, 0) rotate(180deg) scale(0.98);
  }
}

.pwa-guide-origin-enter-active {
  transition: opacity 760ms ease;
}

.pwa-guide-origin-leave-active {
  transition: opacity 160ms ease-in 460ms;
}

.pwa-guide-origin-enter-active .install-guide-motion,
.pwa-guide-origin-leave-active .install-guide-motion {
  transform-origin: center;
  will-change: transform, opacity, filter;
  transition:
    transform 880ms cubic-bezier(0.18, 0.8, 0.22, 1),
    opacity 460ms ease,
    filter 720ms ease;
}

.pwa-guide-origin-leave-active .install-guide-motion {
  transition:
    transform 620ms cubic-bezier(0.5, 0, 0.82, 0.18),
    opacity 160ms ease-in 440ms,
    filter 520ms ease;
}

.pwa-guide-origin-enter-from {
  opacity: 0.22;
}

.pwa-guide-origin-leave-to {
  opacity: 0;
}

.pwa-guide-origin-enter-from .install-guide-motion,
.pwa-guide-origin-leave-to .install-guide-motion {
  opacity: 0.9;
  filter: brightness(1.34) saturate(1.18);
  transform: translate3d(var(--pwa-guide-origin-x, 0), var(--pwa-guide-origin-y, 0), 0) scale(0.08);
}

@media (max-width: 1000px) {
  .install-guide-modal {
    max-width: min(25rem, calc(100vw - 12px)) !important;
    max-height: calc(100dvh - max(20px, env(safe-area-inset-top)) - max(20px, env(safe-area-inset-bottom)));
    margin-block: auto;
    overflow-y: auto;
    border-radius: 22px !important;
    padding: 1.05rem !important;
    scrollbar-width: none;
  }

  .install-guide-modal::-webkit-scrollbar {
    display: none;
  }

  .install-guide-modal__logo {
    width: 96px;
  }

  .install-guide-modal__title {
    margin-top: 14px;
    font-size: 25px;
  }

  .install-guide-modal__copy {
    font-size: 12px;
    line-height: 1.48;
  }

  .install-guide-steps {
    gap: 8px;
    margin-top: 16px;
  }

  .install-guide-step {
    grid-template-columns: 24px minmax(0, 1fr);
    gap: 9px;
    border-radius: 14px;
    padding: 9px 10px;
    font-size: 11.5px;
    line-height: 1.38;
  }

  .install-guide-step__index {
    height: 24px;
    width: 24px;
    font-size: 10px;
  }

  .install-guide-modal__hint {
    margin-top: 13px;
    font-size: 11px;
  }

  .install-guide-modal__button {
    height: 44px;
    margin-top: 18px;
    border-radius: 14px;
    font-size: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pwa-guide-origin-enter-active,
  .pwa-guide-origin-leave-active,
  .pwa-guide-origin-enter-active .install-guide-motion,
  .pwa-guide-origin-leave-active .install-guide-motion {
    transition-duration: 1ms !important;
    transition-delay: 0ms !important;
  }

  .install-guide-modal__button::before,
  .install-guide-ios__hand {
    animation: none;
  }
}

/* Nova visual system */
.install-guide-ios-backdrop,
.install-guide-ios,
.install-guide-ios__scroll {
  background: var(--nova-bg, #050b1d);
}

.install-guide-ios__title strong {
  color: var(--nova-accent-secondary);
}

.install-guide-modal {
  border: 1px solid transparent !important;
  border-radius: 16px !important;
  background:
    linear-gradient(112deg, rgba(10, 24, 50, 0.98), rgba(18, 12, 42, 0.98)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.72), rgba(125, 61, 255, 0.58), rgba(255, 43, 214, 0.68)) border-box !important;
  box-shadow: 0 24px 64px rgba(1, 6, 22, 0.52), 0 0 28px rgba(125, 61, 255, 0.14) !important;
}

.install-guide-modal::before {
  display: none;
}

.install-guide-step {
  border-color: rgba(126, 250, 255, 0.12);
  border-radius: 10px;
  background: rgba(17, 28, 61, 0.82);
}

.install-guide-step__index {
  background: rgba(126, 250, 255, 0.12);
  color: var(--nova-accent-secondary);
  box-shadow: inset 0 0 0 1px rgba(126, 250, 255, 0.2);
}

.install-guide-modal__button {
  border-radius: 12px;
  background: var(--nova-gradient-primary);
  box-shadow: 0 10px 24px rgba(125, 61, 255, 0.28);
}

.install-guide-modal__button::before {
  display: none;
}

@media (max-width: 1000px) {
  .install-guide-modal {
    border-radius: 16px !important;
  }
}
</style>
