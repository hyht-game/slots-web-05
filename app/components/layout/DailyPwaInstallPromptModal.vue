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
          <p class="daily-pwa-eyebrow">{{ brand.name }} <span>APP</span></p>
          <h2 id="daily-pwa-title">Play Faster.<br />Come Back <strong>Easier.</strong></h2>
          <p class="daily-pwa-copy">Add {{ brand.name }} to your Home Screen for<br class="daily-pwa-copy-break" /> quick access whenever you're ready to play.</p>

          <div class="daily-pwa-benefits" aria-label="App benefits">
            <article class="daily-pwa-benefit">
              <div class="daily-pwa-benefit__icon daily-pwa-benefit__icon--bolt" aria-hidden="true"><span></span></div>
              <strong>Faster Access</strong>
              <p>Launch the game<br />in one tap</p>
            </article>
            <article class="daily-pwa-benefit">
              <div class="daily-pwa-benefit__icon daily-pwa-benefit__icon--phone" aria-hidden="true"><span></span></div>
              <strong>Full Screen</strong>
              <p>Bigger view,<br />more immersive</p>
            </article>
            <article class="daily-pwa-benefit">
              <div class="daily-pwa-benefit__icon daily-pwa-benefit__icon--home" aria-hidden="true"><span></span></div>
              <strong>One-Tap Launch</strong>
              <p>Access from your<br />Home Screen</p>
            </article>
          </div>

          <div v-if="installRewardLabel" class="daily-pwa-reward">
            <img class="daily-pwa-reward__gift" src="/images/activity_banner/mobile/new_player_gift.webp" alt="" />
            <div class="daily-pwa-reward__copy">
              <strong>EXCLUSIVE GIFT FOR YOU</strong>
              <p>Install now and get <b>{{ installRewardLabel }}</b> <span>SC</span></p>
            </div>
            <div class="daily-pwa-reward__coins" aria-label="SC reward">
              <img src="/images/redeem/sc-stack.webp" alt="" />
            </div>
          </div>

          <button type="button" class="daily-pwa-install" :disabled="isSubmitting" @click="handleInstall">
            <img src="/icons/icon-download.svg" alt="" />
            <span>{{ isSubmitting ? 'OPENING...' : 'ADD TO HOME SCREEN' }}</span>
          </button>
          <button type="button" class="daily-pwa-later" :disabled="isSubmitting" @click="handleClose"><span>Maybe Later</span></button>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.daily-pwa-backdrop {
  background: rgba(2, 5, 18, 0.82);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.daily-pwa-modal {
  --daily-pwa-rest-scale: 1;
  position: relative;
  width: min(100%, 520px);
  max-height: calc(100dvh - 32px);
  overflow: auto;
  border: 2px solid transparent;
  border-radius: 28px;
  padding: 28px 24px 22px;
  background:
    radial-gradient(ellipse at 50% 29%, rgba(42, 36, 139, 0.2), transparent 38%),
    radial-gradient(ellipse at 94% 58%, rgba(228, 26, 201, 0.12), transparent 34%),
    linear-gradient(150deg, rgba(3, 18, 37, 0.99), rgba(10, 6, 31, 0.99)) padding-box,
    linear-gradient(115deg, #26f1ff 0%, #6577ff 47%, #fc36db 100%) border-box;
  color: #fff;
  transform: scale(var(--daily-pwa-rest-scale));
  box-shadow: 0 26px 72px rgba(0, 0, 0, 0.62), -8px 0 26px rgba(0, 223, 255, 0.14), 9px 0 30px rgba(255, 43, 214, 0.18);
  text-align: center;
  scrollbar-width: none;
}

.daily-pwa-modal::-webkit-scrollbar { display: none; }

.daily-pwa-close {
  position: absolute;
  right: 15px;
  top: 14px;
  z-index: 3;
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  border: 1px solid rgba(255, 255, 255, 0.04);
  border-radius: 50%;
  background: rgba(68, 54, 91, 0.66);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.daily-pwa-close span,
.daily-pwa-close span::after {
  width: 19px;
  height: 2px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.82);
}

.daily-pwa-close span { position: relative; transform: rotate(45deg); }
.daily-pwa-close span::after { position: absolute; inset: 0; content: ''; transform: rotate(90deg); }

.daily-pwa-brand {
  display: grid;
  width: 96px;
  height: 96px;
  margin: 0 auto 12px;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 24px;
  background: linear-gradient(145deg, rgba(6, 24, 51, 0.94), rgba(17, 9, 40, 0.94)) padding-box, linear-gradient(135deg, rgba(35, 211, 255, 0.42), rgba(255, 47, 210, 0.3)) border-box;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.32), 0 0 16px rgba(45, 203, 255, 0.08);
}

.daily-pwa-brand img { width: 76px; height: 76px; object-fit: contain; }

.daily-pwa-eyebrow { margin: 0 0 20px; color: #23d8f2; font-size: 14px; font-weight: 900; }
.daily-pwa-eyebrow span { color: #be62ff; }

.daily-pwa-modal h2 {
  margin: 0;
  font-family: var(--font-heading);
  font-size: 35px;
  font-weight: 900;
  line-height: 1.12;
  letter-spacing: 0;
  text-wrap: balance;
}

.daily-pwa-modal h2 strong {
  background: linear-gradient(90deg, #9651ff, #ef50d4);
  background-clip: text;
  -webkit-background-clip: text;
  color: transparent;
  font: inherit;
}

.daily-pwa-copy { margin: 16px auto 0; color: rgba(223, 225, 239, 0.67); font-size: 15px; font-weight: 600; line-height: 1.5; }
.daily-pwa-benefits { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 22px 0 24px; }
.daily-pwa-benefit { position: relative; min-width: 0; padding: 0 8px; }

.daily-pwa-benefit + .daily-pwa-benefit::before {
  position: absolute;
  left: 0;
  top: 12px;
  width: 1px;
  height: 94px;
  background: linear-gradient(180deg, transparent, rgba(140, 151, 210, 0.3) 18%, rgba(140, 151, 210, 0.3) 82%, transparent);
  content: '';
}

.daily-pwa-benefit__icon {
  display: grid;
  width: 54px;
  height: 54px;
  margin: 0 auto 10px;
  place-items: center;
  border: 1.5px solid transparent;
  border-radius: 50%;
  background: linear-gradient(#0a1025, #0a1025) padding-box, linear-gradient(135deg, #1de5ff, #8d4eff 58%, #f037c5) border-box;
  box-shadow: inset 0 0 15px rgba(98, 74, 255, 0.1), 0 0 12px rgba(119, 55, 255, 0.1);
}

.daily-pwa-benefit__icon--home span {
  width: 29px;
  height: 29px;
  background: linear-gradient(145deg, #13e8ff, #6575ff 52%, #d43cff);
  filter: drop-shadow(0 0 5px rgba(92, 101, 255, 0.72));
  -webkit-mask: url('/icons/menu/home.svg') center / contain no-repeat;
  mask: url('/icons/menu/home.svg') center / contain no-repeat;
}
.daily-pwa-benefit__icon--phone span { position: relative; width: 19px; height: 30px; border: 2px solid #788bff; border-radius: 4px; box-shadow: 0 0 7px rgba(137, 79, 255, 0.6); }
.daily-pwa-benefit__icon--phone span::after { position: absolute; left: 50%; bottom: 2px; width: 4px; height: 2px; border-radius: 2px; background: #d957f4; content: ''; transform: translateX(-50%); }
.daily-pwa-benefit__icon--bolt span { width: 21px; height: 31px; background: linear-gradient(145deg, #13e8ff, #5e6eff 54%, #d43cff); clip-path: polygon(54% 0, 12% 56%, 43% 56%, 32% 100%, 89% 43%, 57% 43%); filter: drop-shadow(0 0 5px rgba(73, 123, 255, 0.8)); }
.daily-pwa-benefit strong { display: block; font-size: 13px; font-weight: 850; line-height: 1.2; white-space: nowrap; }
.daily-pwa-benefit p { margin: 5px 0 0; color: rgba(218, 220, 239, 0.64); font-size: 12px; font-weight: 500; line-height: 1.32; }

.daily-pwa-reward {
  position: relative;
  display: grid;
  min-height: 78px;
  grid-template-columns: 82px 1fr 100px;
  align-items: center;
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: 14px;
  background: linear-gradient(95deg, rgba(42, 12, 55, 0.92), rgba(26, 9, 45, 0.94)) padding-box, linear-gradient(90deg, #a341ff, #ff4bd4 48%, #ffbf35) border-box;
  box-shadow: inset 0 0 20px rgba(198, 42, 255, 0.09), 0 0 15px rgba(206, 39, 247, 0.12);
  text-align: left;
}

.daily-pwa-reward__gift { width: 68px; height: 68px; justify-self: center; object-fit: contain; filter: drop-shadow(0 0 9px rgba(255, 123, 41, 0.35)); }
.daily-pwa-reward__copy { position: relative; z-index: 2; min-width: 0; }
.daily-pwa-reward__copy strong { display: block; margin-bottom: 7px; color: #d260ff; font-size: 13px; font-weight: 900; white-space: nowrap; }
.daily-pwa-reward__copy p { margin: 0; font-size: 16px; font-weight: 750; white-space: nowrap; }
.daily-pwa-reward__copy b { color: #ffd92e; font-size: 27px; font-weight: 900; }
.daily-pwa-reward__copy p span { color: #8fec58; font-size: 15px; font-weight: 900; }
.daily-pwa-reward__coins { position: relative; z-index: 0; align-self: stretch; }
.daily-pwa-reward__coins > img:first-child { position: absolute; width: 76px; height: 74px; right: 8px; top: 2px; object-fit: contain; }

.daily-pwa-install {
  display: inline-flex;
  width: 100%;
  height: 58px;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 18px;
  border: 1px solid rgba(126, 246, 255, 0.88);
  border-radius: 14px;
  background: linear-gradient(100deg, #08ccef 0%, #6849ff 48%, #f538c9 100%);
  color: #fff;
  font-size: 17px;
  font-weight: 900;
  box-shadow: 0 0 17px rgba(31, 210, 255, 0.34), 0 0 22px rgba(245, 41, 206, 0.24), inset 0 1px 2px rgba(255, 255, 255, 0.3);
}

.daily-pwa-install img { width: 25px; height: 25px; filter: brightness(0) invert(1); }
.daily-pwa-later { display: flex; width: 100%; align-items: center; gap: 14px; margin-top: 21px; border: 0; background: transparent; color: rgba(214, 210, 230, 0.56); font-size: 14px; font-weight: 750; }
.daily-pwa-later::before, .daily-pwa-later::after { height: 1px; flex: 1; background: rgba(153, 158, 190, 0.28); content: ''; }
.daily-pwa-later span { text-decoration: underline; text-underline-offset: 3px; white-space: nowrap; }
.daily-pwa-install:disabled, .daily-pwa-later:disabled, .daily-pwa-close:disabled { cursor: wait; opacity: 0.62; }

@media (max-width: 1000px) {
  .daily-pwa-backdrop { padding: 10px; }
  .daily-pwa-modal { width: min(100%, 390px); max-height: calc(100dvh - 20px); border-radius: 22px; padding: 19px 14px 16px; }
  .daily-pwa-close { right: 10px; top: 10px; width: 36px; height: 36px; }
  .daily-pwa-brand { width: 76px; height: 76px; margin-bottom: 8px; border-radius: 19px; }
  .daily-pwa-brand img { width: 62px; height: 62px; }
  .daily-pwa-eyebrow { margin-bottom: 13px; font-size: 12px; }
  .daily-pwa-modal h2 { font-size: 27px; }
  .daily-pwa-copy { margin-top: 11px; font-size: 13px; }
  .daily-pwa-benefits { margin: 16px 0 17px; }
  .daily-pwa-benefit { padding: 0 4px; }
  .daily-pwa-benefit + .daily-pwa-benefit::before { height: 76px; }
  .daily-pwa-benefit__icon { width: 45px; height: 45px; margin-bottom: 7px; }
  .daily-pwa-benefit__icon--home span { width: 24px; height: 24px; }
  .daily-pwa-benefit__icon--phone span { width: 16px; height: 26px; }
  .daily-pwa-benefit__icon--bolt span { width: 18px; height: 27px; }
  .daily-pwa-benefit strong { font-size: 11px; }
  .daily-pwa-benefit p { font-size: 10px; }
  .daily-pwa-reward { min-height: 64px; grid-template-columns: 62px 1fr 74px; }
  .daily-pwa-reward__gift { width: 55px; height: 55px; }
  .daily-pwa-reward__copy strong { margin-bottom: 4px; font-size: 10px; }
  .daily-pwa-reward__copy p { font-size: 13px; }
  .daily-pwa-reward__copy b { font-size: 21px; }
  .daily-pwa-reward__copy p span { font-size: 12px; }
  .daily-pwa-reward__coins > img:first-child { width: 56px; height: 56px; right: 4px; top: 4px; }
  .daily-pwa-install { height: 49px; margin-top: 13px; font-size: 14px; }
  .daily-pwa-install img { width: 21px; height: 21px; }
  .daily-pwa-later { margin-top: 13px; font-size: 12px; }
}

@media (max-height: 700px) and (max-width: 1000px) {
  .daily-pwa-modal { --daily-pwa-rest-scale: 0.9; width: min(111%, 410px); }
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
