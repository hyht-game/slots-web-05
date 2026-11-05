<script setup lang="ts">
import { acknowledgeDailyPwaPrompt } from '~/utils/postRegistrationPwaPrompt'
import { playPwaInstallOriginFeedback } from '~/utils/pwaInstallOriginFeedback'

const { authUserKey } = useAuth()
const brand = useBrand()
const { packageConfig } = useGameConfig()
const { closeDailyPwaPrompt, finishDailyPwaPromptLeave, handoffToInstallGuide, isFallbackGuidePending, isOpen } = useDailyPwaPromptModal()
const { getInstallGuideMode } = useInstallAppAction()
const { openInstallGuide } = useInstallGuide()
const { canInstall, promptInstall } = usePwaInstall()
const { setPageScrollLocked } = usePageScrollLock()
const dailyPwaPanelRef = ref<HTMLElement | null>(null)
const isSubmitting = ref(false)
const prefersReducedMotion = ref(false)
const motionOffsetX = ref(0)
const motionOffsetY = ref(0)
const motionStyle = computed(() => ({
  '--daily-pwa-origin-x': `${motionOffsetX.value}px`,
  '--daily-pwa-origin-y': `${motionOffsetY.value}px`,
}))
const motionDuration = computed(() => prefersReducedMotion.value
  ? { enter: 1, leave: 1 }
  : { enter: 900, leave: 620 })

const installRewardLabel = computed(() => {
  const reward = Number(packageConfig.value.installReward)
  if (!Number.isFinite(reward) || reward <= 0) return ''
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(reward) ? 0 : 2,
  }).format(reward)
})

function acknowledgePromptForCurrentUser() {
  const userKey = String(authUserKey.value || '').trim()
  if (userKey) acknowledgeDailyPwaPrompt(userKey)
}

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
  isSubmitting.value = false
  if (!isFallbackGuidePending.value) playPwaInstallOriginFeedback()
  finishDailyPwaPromptLeave()
}

function handleClose() {
  if (isSubmitting.value) return
  acknowledgePromptForCurrentUser()
  closeDailyPwaPrompt()
}

function openExistingInstallGuide() {
  acknowledgePromptForCurrentUser()
  handoffToInstallGuide()
  openInstallGuide(getInstallGuideMode())
}

async function handleInstall() {
  if (isSubmitting.value) return
  if (!canInstall.value) {
    openExistingInstallGuide()
    return
  }
  isSubmitting.value = true
  try {
    const result = await promptInstall()
    if (result === 'unavailable') {
      openExistingInstallGuide()
      return
    }
    acknowledgePromptForCurrentUser()
    closeDailyPwaPrompt()
  }
  finally {
    isSubmitting.value = false
  }
}

watch(isOpen, open => {
  if (!import.meta.client) return
  if (open) {
    updateMotionOrigin()
    setPageScrollLocked(true)
  }
}, { immediate: true })

// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => isOpen.value,
  panel: dailyPwaPanelRef,
  onClose: closeDailyPwaPrompt,
  // 自动弹出的安装引导，不劫持返回键。
  closeOnBack: false,
})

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
    <Transition name="daily-pwa-origin" appear :duration="motionDuration" @after-leave="handleAfterLeave">
      <div v-if="isOpen" class="daily-pwa-backdrop fixed inset-0 z-[10010] flex items-center justify-center overflow-y-auto px-4 py-6" :style="motionStyle" @click.self="handleClose">
        <section ref="dailyPwaPanelRef" class="daily-pwa-modal" role="dialog" aria-modal="true" aria-labelledby="daily-pwa-title" @click.stop>
          <button type="button" class="daily-pwa-close" aria-label="Close install reminder" :disabled="isSubmitting" @click="handleClose">
            <span aria-hidden="true"></span>
          </button>

          <div class="daily-pwa-brand" aria-hidden="true">
            <img :src="brand.assets.logoMark" alt="" />
          </div>
          <h2 id="daily-pwa-title" class="daily-pwa-title">
            <img src="/images/install-prompt/play-faster.webp" alt="Play Faster" width="569" height="105" />
            <img src="/images/install-prompt/come-back-easier.webp" alt="Come Back Easier" width="869" height="79" />
          </h2>
          <p class="daily-pwa-copy">Add {{ brand.name }} to your Home Screen for<br class="daily-pwa-copy-break" /> quick access whenever you're ready to play.</p>

          <div class="daily-pwa-benefits" aria-label="App benefits">
            <article class="daily-pwa-benefit">
              <img class="daily-pwa-benefit__icon" src="/images/install-prompt/faster-access.webp" alt="" width="216" height="216" />
              <strong>Faster Access</strong>
              <p>Launch the game<br />in one tap</p>
            </article>
            <article class="daily-pwa-benefit">
              <img class="daily-pwa-benefit__icon" src="/images/install-prompt/full-screen.webp" alt="" width="216" height="216" />
              <strong>Full Screen</strong>
              <p>Bigger view,<br />more immersive</p>
            </article>
            <article class="daily-pwa-benefit">
              <img class="daily-pwa-benefit__icon" src="/images/install-prompt/one-tap.webp" alt="" width="216" height="216" />
              <strong>One-Tap Launch</strong>
              <p>Access from your<br />Home Screen</p>
            </article>
          </div>

          <section v-if="installRewardLabel" class="daily-pwa-gift" aria-labelledby="daily-pwa-gift-title">
            <h3 id="daily-pwa-gift-title">Exclusive Gift For You</h3>
            <p class="daily-pwa-reward">
              <span>Install now and get</span>
              <strong>{{ installRewardLabel }} SC</strong>
              <img src="/images/bonus-ladder/coin-sc.webp" alt="" />
            </p>
          </section>

          <button type="button" class="daily-pwa-install" :disabled="isSubmitting" @click="handleInstall">
            <span>{{ isSubmitting ? 'Opening...' : 'Add To Home Screen' }}</span>
          </button>
          <button type="button" class="daily-pwa-later" :disabled="isSubmitting" @click="handleClose"><span>Maybe Later</span></button>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.daily-pwa-backdrop {
  --install-unit: min(1px, max(.6px, calc((100dvh - 48px) / 1112)));
  padding: 24px 16px;
  background: rgba(2, 4, 17, .74);
}

.daily-pwa-modal {
  position: relative;
  flex-shrink: 0;
  width: min(100%, calc(600 * var(--install-unit)));
  max-height: calc(100dvh - 48px);
  overflow: auto;
  padding: calc(28 * var(--install-unit)) calc(24 * var(--install-unit)) calc(24 * var(--install-unit));
  border: 2px solid #6156bc;
  border-radius: calc(20 * var(--install-unit));
  background: linear-gradient(125deg, #10102e, #1e1858 48%, #411b7b);
  color: #fff;
  font-family: var(--font-body);
  text-align: center;
  scrollbar-width: thin;
  scrollbar-color: #7463a8 transparent;
}
.daily-pwa-modal:focus { outline: none; }

.daily-pwa-close {
  position: absolute;
  top: calc(12 * var(--install-unit));
  right: calc(12 * var(--install-unit));
  z-index: 3;
  display: grid;
  width: max(32px, calc(42 * var(--install-unit)));
  height: max(32px, calc(42 * var(--install-unit)));
  padding: 0;
  place-items: center;
  border: 0;
  background: transparent;
  color: #939cc9;
}
.daily-pwa-close span,
.daily-pwa-close span::after {
  width: calc(32 * var(--install-unit));
  height: max(2px, calc(5 * var(--install-unit)));
  border-radius: 3px;
  background: currentColor;
}
.daily-pwa-close span { position: relative; transform: rotate(45deg); }
.daily-pwa-close span::after { position: absolute; inset: 0; content: ''; transform: rotate(90deg); }

.daily-pwa-brand { margin: 0 auto calc(8 * var(--install-unit)); }
.daily-pwa-brand img { display: block; width: calc(380 * var(--install-unit)); max-width: 100%; height: auto; margin: auto; }
.daily-pwa-title { display: flex; flex-direction: column; align-items: center; gap: calc(16 * var(--install-unit)); margin: 0; }
.daily-pwa-title img { display: block; height: auto; max-width: 100%; }
.daily-pwa-title img:first-child { width: calc(285 * var(--install-unit)); }
.daily-pwa-title img:last-child { width: calc(435 * var(--install-unit)); }
.daily-pwa-copy { margin: calc(26 * var(--install-unit)) auto 0; color: #939cc9; font-size: calc(23 * var(--install-unit)); font-weight: 400; line-height: calc(24 * var(--install-unit)); }

.daily-pwa-benefits { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: calc(4 * var(--install-unit)); margin: calc(24 * var(--install-unit)) 0 0; }
.daily-pwa-benefit { min-width: 0; }
.daily-pwa-benefit__icon { display: block; width: calc(96 * var(--install-unit)); height: calc(96 * var(--install-unit)); margin: 0 auto; object-fit: contain; }
.daily-pwa-benefit strong { display: block; font-size: calc(23 * var(--install-unit)); font-weight: 400; line-height: calc(28 * var(--install-unit)); white-space: nowrap; }
.daily-pwa-benefit p { margin: calc(6 * var(--install-unit)) 0 0; color: #939cc9; font-size: calc(19 * var(--install-unit)); font-weight: 400; line-height: calc(22 * var(--install-unit)); }

.daily-pwa-gift { margin-top: calc(22 * var(--install-unit)); text-align: left; }
.daily-pwa-gift h3 { margin: 0 0 calc(8 * var(--install-unit)); color: #f44efa; font-size: calc(23 * var(--install-unit)); font-weight: 400; line-height: calc(28 * var(--install-unit)); }
.daily-pwa-reward { display: flex; min-height: calc(60 * var(--install-unit)); flex-wrap: wrap; align-items: center; justify-content: center; gap: calc(8 * var(--install-unit)); margin: 0; padding: calc(8 * var(--install-unit)); border-radius: calc(20 * var(--install-unit)); background: #100e30; font-size: calc(23 * var(--install-unit)); line-height: 1.2; }
.daily-pwa-reward strong { color: #9bfa63; font-family: var(--font-display-condensed); font-size: calc(32 * var(--install-unit)); font-weight: 600; white-space: nowrap; }
.daily-pwa-reward img { width: calc(36 * var(--install-unit)); height: calc(36 * var(--install-unit)); flex-shrink: 0; object-fit: contain; }

.daily-pwa-install { display: grid; width: calc(352 * var(--install-unit)); max-width: 100%; height: calc(96 * var(--install-unit)); margin: calc(32 * var(--install-unit)) auto 0; padding: 0 calc(12 * var(--install-unit)); place-items: center; border: 0; background: url('/images/install-prompt/button.webp') center / 100% 100% no-repeat; color: #fff; font-family: var(--font-body); font-size: calc(30 * var(--install-unit)); font-weight: 600; line-height: 1; white-space: nowrap; }
.daily-pwa-later { display: block; min-height: 32px; margin: calc(12 * var(--install-unit)) auto 0; padding: 0 12px; border: 0; background: transparent; color: #939cc9; font: 400 calc(19 * var(--install-unit)) / calc(26 * var(--install-unit)) var(--font-body); }
.daily-pwa-modal button:focus-visible { outline: 2px solid #d6b7ff; outline-offset: 2px; }
.daily-pwa-modal button:disabled { cursor: wait; opacity: .6; }
@media (hover: hover) {
  .daily-pwa-install:not(:disabled):hover { filter: brightness(1.1); }
  .daily-pwa-close:not(:disabled):hover, .daily-pwa-later:not(:disabled):hover { color: #fff; }
}
@media (max-width: 1000px) {
  .daily-pwa-backdrop { --install-unit: min(.65px, calc((100vw - 24px) / 600)); padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom)); }
  .daily-pwa-modal { max-height: calc(100dvh - max(12px, env(safe-area-inset-top)) - max(12px, env(safe-area-inset-bottom))); border-width: 1px; }
}

.daily-pwa-origin-enter-active {
  transition: opacity 760ms ease;
}

.daily-pwa-origin-leave-active {
  transition: opacity 160ms ease-in 460ms;
}

.daily-pwa-origin-enter-active .daily-pwa-modal,
.daily-pwa-origin-leave-active .daily-pwa-modal {
  transform-origin: center;
  will-change: transform, opacity, filter;
  transition:
    transform 880ms cubic-bezier(0.18, 0.8, 0.22, 1),
    opacity 460ms ease,
    filter 720ms ease;
}

.daily-pwa-origin-leave-active .daily-pwa-modal {
  transition:
    transform 620ms cubic-bezier(0.5, 0, 0.82, 0.18),
    opacity 160ms ease-in 440ms,
    filter 520ms ease;
}

.daily-pwa-origin-enter-from {
  opacity: 0.22;
}

.daily-pwa-origin-leave-to {
  opacity: 0;
}

.daily-pwa-origin-enter-from .daily-pwa-modal,
.daily-pwa-origin-leave-to .daily-pwa-modal {
  opacity: 0.9;
  filter: brightness(1.34) saturate(1.18);
  transform: translate3d(var(--daily-pwa-origin-x, 0), var(--daily-pwa-origin-y, 0), 0) scale(0.08);
}

@media (prefers-reduced-motion: reduce) {
  .daily-pwa-origin-enter-active,
  .daily-pwa-origin-leave-active,
  .daily-pwa-origin-enter-active .daily-pwa-modal,
  .daily-pwa-origin-leave-active .daily-pwa-modal {
    transition-duration: 1ms !important;
    transition-delay: 0ms !important;
  }
}
</style>
