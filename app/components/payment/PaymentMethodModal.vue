<script setup lang="ts">
import type { PaymentMethodItem } from '~/api/usePaymentMethods'
import { getPaymentMethodIcon } from '~/lib/payment-method-icons'

const props = defineProps<{
  error?: string | null
  loading?: boolean
  methods: PaymentMethodItem[]
  open: boolean
  pending?: boolean
  title?: string
}>()

const emit = defineEmits<{
  close: []
  select: [method: PaymentMethodItem]
}>()

const { setPageScrollLocked } = usePageScrollLock()
const isBusy = computed(() => Boolean(props.pending || props.loading))
const shouldShowBusyOverlay = computed(() => Boolean(props.pending))
const panelRef = ref<HTMLElement | null>(null)
const bodyRef = ref<HTMLElement | null>(null)
const hasScrollableBody = ref(false)
let bodyResizeObserver: ResizeObserver | null = null

function updateBodyScrollable() {
  if (!import.meta.client) return

  const body = bodyRef.value
  hasScrollableBody.value = Boolean(props.open && body && body.scrollHeight > body.clientHeight + 1)
}

function scheduleBodyScrollableCheck() {
  if (!import.meta.client) return

  requestAnimationFrame(updateBodyScrollable)
}

function close() {
  if (isBusy.value) return
  emit('close')
}

function selectMethod(method: PaymentMethodItem) {
  if (isBusy.value) return
  emit('select', method)
}

watch(() => props.open, open => {
  if (!import.meta.client) return

  setPageScrollLocked(open)
}, { immediate: true })

watch(
  () => [props.open, props.loading, props.error, props.methods.length],
  async () => {
    await nextTick()
    scheduleBodyScrollableCheck()
  },
  { immediate: true },
)

watch(bodyRef, element => {
  if (!import.meta.client) return

  bodyResizeObserver?.disconnect()
  if (element) {
    bodyResizeObserver = new ResizeObserver(scheduleBodyScrollableCheck)
    bodyResizeObserver.observe(element)
  }
  scheduleBodyScrollableCheck()
})

onMounted(() => {
  if (!import.meta.client) return

  window.addEventListener('resize', scheduleBodyScrollableCheck)
  onUnmounted(() => {
    window.removeEventListener('resize', scheduleBodyScrollableCheck)
    bodyResizeObserver?.disconnect()
    setPageScrollLocked(false)
  })
})

// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => props.open,
  panel: panelRef,
  onClose: close,
})
</script>

<template>
  <Teleport to="body">
    <Transition name="payment-method-sheet" appear>
      <div
        v-if="open"
        class="payment-method-backdrop"
        :class="{ 'payment-method-backdrop--busy': isBusy }"
        :aria-busy="isBusy"
        @click.self="close"
      >
        <section ref="panelRef" class="app-modal-motion payment-method-modal" aria-modal="true" role="dialog" :aria-label="title || 'Choose payment method'" @click.stop>
          <button
            type="button"
            class="payment-method-modal__close"
            aria-label="Close payment method selector"
            :disabled="isBusy"
            @click="close"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" class="h-5 w-5">
              <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="3" d="M6 6 18 18M18 6 6 18" />
            </svg>
          </button>

          <div class="payment-method-modal__shine" aria-hidden="true"></div>
          <div class="payment-method-modal__header">
            <div class="payment-method-modal__badge">
              <span class="payment-method-modal__badge-dot"></span>
              Secure Checkout
            </div>
            <h2 class="payment-method-modal__title">{{ title || 'Choose Payment Method' }}</h2>
            <p class="payment-method-modal__copy">Pick how you want to pay. We will create the order after your selection.</p>
          </div>

          <div
            ref="bodyRef"
            class="payment-method-modal__body"
            :class="{ 'payment-method-modal__body--scrollable': hasScrollableBody }"
          >
            <div v-if="loading" class="payment-method-modal__state">
              <span class="payment-method-modal__loader"></span>
              Loading payment methods...
            </div>
            <div v-else-if="error" class="payment-method-modal__state payment-method-modal__state--error">
              {{ error }}
            </div>
            <button
              v-for="method in methods"
              v-else
              :key="method.id"
              type="button"
              class="payment-method-modal__option"
              :class="{ 'payment-method-modal__option--text-only': !getPaymentMethodIcon(method.method, method.label) }"
              :disabled="isBusy"
              @click="selectMethod(method)"
            >
              <img
                v-if="getPaymentMethodIcon(method.method, method.label)"
                :src="getPaymentMethodIcon(method.method, method.label) || ''"
                :alt="method.label"
                class="payment-method-modal__option-logo"
              >
              <span v-else class="payment-method-modal__option-title">{{ method.label }}</span>
            </button>
          </div>

          <div class="payment-method-modal__footer">
            <span class="payment-method-modal__secure-check" aria-hidden="true"></span>
            <span>{{ pending ? 'Creating payment order...' : 'Your payment information is encrypted and securely processed.' }}</span>
          </div>

          <div v-if="shouldShowBusyOverlay" class="payment-method-modal__busy-hint" aria-hidden="true">
            <span class="payment-method-modal__loader"></span>
            <span>Creating order...</span>
          </div>
        </section>
        <div
          v-if="shouldShowBusyOverlay"
          class="payment-method-interaction-lock"
          aria-hidden="true"
          @click.stop
          @pointerdown.stop
        ></div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.payment-method-backdrop {
  position: fixed;
  inset: 0;
  z-index: 160;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow-y: auto;
  background:
    radial-gradient(circle at 50% 30%, rgba(179, 72, 255, 0.18), transparent 34%),
    rgba(0, 0, 0, 0.74);
  padding: 24px 16px;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.payment-method-backdrop--busy {
  cursor: progress;
}

.payment-method-interaction-lock {
  position: fixed;
  inset: 0;
  z-index: 6;
  cursor: progress;
  pointer-events: auto;
}

.payment-method-modal {
  position: relative;
  z-index: 2;
  display: flex;
  max-height: calc(100dvh - 48px);
  width: min(100%, 438px);
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 30px;
  background:
    linear-gradient(145deg, rgba(255, 255, 255, 0.12), transparent 28%),
    radial-gradient(circle at 20% 0%, rgba(255, 211, 61, 0.18), transparent 30%),
    radial-gradient(circle at 88% 18%, rgba(179, 72, 255, 0.28), transparent 32%),
    linear-gradient(180deg, rgba(34, 37, 47, 0.98), rgba(16, 18, 25, 0.99));
  box-shadow:
    0 34px 100px rgba(0, 0, 0, 0.58),
    0 0 46px rgba(179, 72, 255, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
  padding: 28px;
}

.payment-method-modal::before {
  content: '';
  position: absolute;
  inset: 1px;
  pointer-events: none;
  border-radius: 29px;
  border: 1px solid rgba(255, 255, 255, 0.04);
}

.payment-method-modal__shine {
  position: absolute;
  left: -18%;
  top: -46%;
  height: 180px;
  width: 70%;
  transform: rotate(-18deg);
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.13), transparent);
  opacity: 0.75;
}

.payment-method-modal__header,
.payment-method-modal__body,
.payment-method-modal__footer {
  position: relative;
  z-index: 1;
}

.payment-method-modal__header,
.payment-method-modal__footer {
  flex-shrink: 0;
}

.payment-method-modal__badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 1px solid rgba(255, 211, 61, 0.18);
  border-radius: 999px;
  background: rgba(255, 211, 61, 0.08);
  padding: 7px 10px;
  color: rgba(255, 232, 151, 0.92);
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.18em;
  line-height: 1;
  text-transform: uppercase;
}

.payment-method-modal__badge-dot {
  height: 6px;
  width: 6px;
  border-radius: 999px;
  background: #29f59d;
  box-shadow: 0 0 16px rgba(41, 245, 157, 0.74);
}

.payment-method-modal__title {
  margin-top: 16px;
  max-width: 320px;
  color: #fff;
  font-family: var(--font-heading);
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 0;
  line-height: 1.14;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.payment-method-modal__copy {
  margin-top: 10px;
  max-width: 340px;
  color: rgba(255, 255, 255, 0.48);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.45;
}

.payment-method-modal__body {
  margin-top: 18px;
  display: flex;
  min-height: 0;
  max-height: min(430px, calc(100dvh - 260px));
  flex: 1 1 auto;
  flex-direction: column;
  overflow-y: auto;
  overscroll-behavior: contain;
  margin-inline: 0;
  padding: 4px 0 0;
  gap: 10px;
  scrollbar-gutter: auto;
  scrollbar-color: rgba(217, 184, 255, 0.58) rgba(255, 255, 255, 0.06);
  scrollbar-width: thin;
}

.payment-method-modal__body--scrollable {
  margin-right: -6px;
  padding-right: 12px;
}

.payment-method-modal__body::-webkit-scrollbar {
  width: 6px;
}

.payment-method-modal__body::-webkit-scrollbar-track {
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
}

.payment-method-modal__body::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(217, 184, 255, 0.92), rgba(179, 72, 255, 0.72));
}

.payment-method-modal__close {
  position: absolute;
  right: 16px;
  top: 16px;
  display: inline-flex;
  height: 34px;
  width: 34px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.24);
  color: rgba(255, 255, 255, 0.76);
  z-index: 3;
  transition: transform 0.18s ease, background 0.18s ease, color 0.18s ease;
}

.payment-method-modal__close:hover {
  transform: scale(1.04);
  background: rgba(255, 255, 255, 0.13);
  color: #fff;
}

.payment-method-modal__close:disabled {
  cursor: progress;
  background: rgba(0, 0, 0, 0.1);
  opacity: 1;
}

.payment-method-modal__close:disabled:hover {
  transform: none;
  background: rgba(0, 0, 0, 0.24);
  color: rgba(255, 255, 255, 0.76);
}

.payment-method-modal__option {
  position: relative;
  display: flex;
  width: 100%;
  min-height: 74px;
  flex: 0 0 auto;
  align-items: center;
  gap: 14px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 20px;
  background:
    linear-gradient(90deg, rgba(255, 255, 255, 0.09), rgba(255, 255, 255, 0.04)),
    rgba(255, 255, 255, 0.04);
  padding: 13px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.11);
  text-align: left;
  transition:
    transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.2s ease,
    background 0.2s ease,
    box-shadow 0.2s ease;
}

.payment-method-modal__option::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(110deg, transparent 30%, rgba(255, 255, 255, 0.11), transparent 62%);
  opacity: 0;
  transform: translateX(-80%);
  transition: opacity 0.24s ease, transform 0.58s ease;
}

.payment-method-modal__option:hover {
  transform: translateY(-2px);
  border-color: rgba(255, 211, 61, 0.32);
  background:
    linear-gradient(90deg, rgba(255, 211, 61, 0.13), rgba(179, 72, 255, 0.09)),
    rgba(255, 255, 255, 0.06);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 16px 30px rgba(0, 0, 0, 0.22);
}

.payment-method-modal__option:hover::after {
  opacity: 1;
  transform: translateX(80%);
}

.payment-method-modal__option:disabled {
  cursor: not-allowed;
  opacity: 1;
}

.payment-method-modal__mark {
  display: inline-flex;
  height: 46px;
  width: 46px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 16px;
  background:
    radial-gradient(circle at 28% 18%, rgba(255, 255, 255, 0.65), transparent 24%),
    linear-gradient(143deg, #FFD33D 0%, #FF9D14 100%);
  color: #201205;
  font-size: 18px;
  font-weight: 900;
  text-transform: uppercase;
  box-shadow: 0 10px 18px rgba(255, 180, 0, 0.18);
}

.payment-method-modal__option-title {
  display: block;
  overflow: hidden;
  color: #fff;
  font-size: 15px;
  font-weight: 900;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.payment-method-modal__option > span:nth-child(2) {
  display: block;
  min-width: 0;
  flex: 1 1 auto;
}

.payment-method-modal__option-subtitle {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  color: rgba(255, 255, 255, 0.36);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  line-height: 1;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
}

.payment-method-modal__chevron {
  display: inline-flex;
  height: 30px;
  width: 30px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.44);
}

.payment-method-modal__state {
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.06);
  padding: 22px 18px;
  text-align: center;
  font-size: 13px;
  font-weight: 800;
  color: rgba(255, 255, 255, 0.52);
}

.payment-method-modal__loader {
  display: block;
  height: 26px;
  width: 26px;
  margin: 0 auto 10px;
  border: 3px solid rgba(255, 255, 255, 0.16);
  border-top-color: #FFD33D;
  border-radius: 999px;
  animation: payment-method-spin 0.8s linear infinite;
}

.payment-method-modal__state--error {
  background: rgba(255, 79, 112, 0.1);
  color: rgba(255, 174, 190, 0.9);
}

.payment-method-modal__footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 18px;
  color: rgba(255, 255, 255, 0.38);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.payment-method-modal__busy-hint {
  position: absolute;
  inset: 0;
  z-index: 7;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: inherit;
  background: rgba(11, 13, 19, 0.22);
  color: rgba(255, 255, 255, 0.72);
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.06em;
  pointer-events: none;
  text-transform: uppercase;
}

.payment-method-modal__busy-hint .payment-method-modal__loader {
  margin: 0;
}

.payment-method-modal__lock {
  display: inline-flex;
  height: 16px;
  width: 16px;
  color: rgba(41, 245, 157, 0.78);
}

.payment-method-sheet-enter-active,
.payment-method-sheet-leave-active {
  transition: opacity 0.52s cubic-bezier(0.18, 0.9, 0.24, 1);
}

.payment-method-sheet-enter-active .payment-method-modal,
.payment-method-sheet-leave-active .payment-method-modal {
  filter: none;
  transition:
    opacity 0.62s cubic-bezier(0.22, 0.72, 0.18, 1),
    transform 0.92s cubic-bezier(0.16, 1, 0.3, 1);
}

.payment-method-sheet-enter-active .payment-method-modal {
  animation: payment-method-modal-reveal 0.94s both;
}

.payment-method-sheet-enter-from,
.payment-method-sheet-leave-to {
  opacity: 0;
}

.payment-method-sheet-enter-from .payment-method-modal,
.payment-method-sheet-leave-to .payment-method-modal {
  opacity: 0;
  filter: none;
  transform: translateY(30px) scale(0.9);
}

@keyframes payment-method-modal-reveal {
  0% {
    opacity: 0;
    transform: translateY(30px) scale(0.88);
    animation-timing-function: cubic-bezier(0.14, 0.96, 0.24, 1);
  }

  36% {
    opacity: 1;
    transform: translateY(-6px) scale(1.022);
    animation-timing-function: cubic-bezier(0.22, 1.18, 0.42, 1);
  }

  58% {
    transform: translateY(2px) scale(0.992);
    animation-timing-function: cubic-bezier(0.18, 0.88, 0.24, 1);
  }

  76% {
    transform: translateY(-0.75px) scale(1.005);
    animation-timing-function: cubic-bezier(0.18, 0.88, 0.24, 1);
  }

  90% {
    transform: translateY(0.3px) scale(0.9985);
    animation-timing-function: cubic-bezier(0.22, 0.9, 0.3, 1);
  }

  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes payment-method-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1000px) {
  .payment-method-backdrop {
    align-items: flex-end;
    justify-content: center;
    overflow: hidden;
    padding: 0;
  }

  .payment-method-modal {
    height: auto;
    max-height: min(88dvh, calc(100dvh - 10px));
    width: 100%;
    max-width: none;
    border-right: 0;
    border-bottom: 0;
    border-left: 0;
    border-radius: 28px 28px 0 0;
    padding: 24px 18px calc(18px + env(safe-area-inset-bottom));
    transform-origin: 50% 100%;
    will-change: transform;
  }

  .payment-method-modal::before {
    border-radius: 27px 27px 0 0;
  }

  .payment-method-modal__title {
    max-width: 260px;
    font-size: 22px;
  }

  .payment-method-modal__copy {
    max-width: 300px;
    font-size: 12px;
  }

  .payment-method-modal__option {
    height: 70px;
    min-height: 70px;
    max-height: 70px;
    flex: 0 0 70px;
    border-radius: 18px;
    padding: 12px;
  }

  .payment-method-modal__option:hover,
  .payment-method-modal__option:active {
    transform: none;
    border-color: rgba(255, 255, 255, 0.09);
    background:
      linear-gradient(90deg, rgba(255, 255, 255, 0.09), rgba(255, 255, 255, 0.04)),
      rgba(255, 255, 255, 0.04);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.11);
    filter: none;
  }

  .payment-method-modal__option:hover::after,
  .payment-method-modal__option:active::after {
    opacity: 0;
    transform: translateX(-80%);
  }

  .payment-method-modal__body {
    flex: 1 1 auto;
    max-height: calc(88dvh - 230px - env(safe-area-inset-bottom, 0px));
    margin-inline: -4px;
    padding-inline: 8px;
    scrollbar-gutter: stable;
  }

  .payment-method-modal__body--scrollable {
    margin-inline: -4px;
    padding-inline: 8px;
  }

  .payment-method-modal__mark {
    flex: 0 0 42px;
    height: 42px;
    width: 42px;
    border-radius: 14px;
  }

  .payment-method-modal__footer {
    flex-shrink: 0;
  }

  @media (max-height: 700px) {
    .payment-method-modal {
      padding-top: 18px;
    }

    .payment-method-modal__title {
      margin-top: 10px;
      font-size: 20px;
    }

    .payment-method-modal__copy {
      margin-top: 6px;
      line-height: 1.28;
    }

    .payment-method-modal__body {
      margin-top: 14px;
    }

    .payment-method-modal__footer {
      margin-top: 10px;
    }
  }

  .payment-method-sheet-enter-active .payment-method-modal,
  .payment-method-sheet-leave-active .payment-method-modal {
    animation: none;
    transition:
      opacity 0.24s ease,
      transform 0.46s cubic-bezier(0.18, 0.9, 0.2, 1);
  }

  .payment-method-sheet-enter-from .payment-method-modal,
  .payment-method-sheet-leave-to .payment-method-modal {
    opacity: 1;
    transform: translate3d(0, 100%, 0);
  }

  .payment-method-sheet-enter-to .payment-method-modal,
  .payment-method-sheet-leave-from .payment-method-modal {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

/* Nova visual system */
.payment-method-backdrop {
  background: rgba(3, 8, 24, 0.78);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.payment-method-modal {
  border: 1px solid transparent;
  border-radius: 16px;
  background:
    linear-gradient(112deg, rgba(10, 24, 50, 0.98), rgba(18, 12, 42, 0.98)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.72), rgba(125, 61, 255, 0.58), rgba(255, 43, 214, 0.68)) border-box;
  box-shadow: 0 24px 64px rgba(1, 6, 22, 0.52), 0 0 28px rgba(125, 61, 255, 0.14);
}

.payment-method-modal::before,
.payment-method-modal__shine {
  display: none;
}

.payment-method-modal__badge {
  border-color: rgba(126, 250, 255, 0.28);
  background: rgba(17, 28, 61, 0.82);
  color: var(--nova-accent-secondary);
}

.payment-method-modal__badge-dot,
.payment-method-modal__lock {
  color: var(--nova-accent-secondary);
  background-color: var(--nova-accent-secondary);
  box-shadow: 0 0 12px rgba(126, 250, 255, 0.5);
}

.payment-method-modal__body {
  scrollbar-color: rgba(126, 250, 255, 0.58) rgba(17, 28, 61, 0.72);
}

.payment-method-modal__body::-webkit-scrollbar-thumb {
  background: var(--nova-gradient-primary);
}

.payment-method-modal__option,
.payment-method-modal__state {
  border-color: rgba(126, 250, 255, 0.12);
  border-radius: 12px;
  background: rgba(17, 28, 61, 0.86);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.payment-method-modal__option:hover {
  border-color: rgba(126, 250, 255, 0.48);
  background: linear-gradient(103.24deg, rgba(0, 245, 255, 0.12), rgba(125, 61, 255, 0.13), rgba(255, 43, 214, 0.12));
  box-shadow: 0 10px 24px rgba(125, 61, 255, 0.16);
}

.payment-method-modal__option:disabled,
.payment-method-modal__option:disabled:hover {
  transform: none;
  border-color: rgba(126, 250, 255, 0.12);
  background: rgba(17, 28, 61, 0.36);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.payment-method-modal__option:disabled::after {
  opacity: 0;
  transform: translateX(-80%);
}

.payment-method-modal__mark {
  border-color: rgba(126, 250, 255, 0.34);
  border-radius: 10px;
  background: var(--nova-gradient-primary);
  color: #fff;
  box-shadow: 0 8px 18px rgba(125, 61, 255, 0.22);
}

.payment-method-modal__loader {
  border-top-color: var(--nova-accent-secondary);
}

@media (max-width: 1000px) {
  .payment-method-modal {
    border-radius: 16px 16px 0 0;
  }

  .payment-method-modal__option,
  .payment-method-modal__mark {
    border-radius: 10px;
  }

  .payment-method-modal__option:hover,
  .payment-method-modal__option:active {
    border-color: rgba(126, 250, 255, 0.12);
    background: rgba(17, 28, 61, 0.86);
  }
}

/* Checkout method selector */
.payment-method-backdrop {
  padding: 24px;
  background: rgba(1, 4, 18, 0.76);
}

.payment-method-modal {
  width: min(560px, calc(100vw - 48px));
  max-height: calc(100dvh - 48px);
  border: 1px solid transparent;
  border-radius: 24px;
  padding: 30px 32px 24px;
  background:
    linear-gradient(108deg, rgba(7, 24, 49, 0.99), rgba(12, 15, 49, 0.99) 48%, rgba(20, 11, 52, 0.99)) padding-box,
    linear-gradient(105deg, #18eaff, #7461ff 54%, #ff39d1) border-box;
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.6), 0 0 30px rgba(79, 90, 255, 0.14);
}

.payment-method-modal__close {
  top: 16px;
  right: 16px;
  width: 38px;
  height: 38px;
  border: 1px solid rgba(176, 189, 229, 0.28);
  border-radius: 11px;
  background: rgba(35, 40, 76, 0.82);
  color: #fff;
}

.payment-method-modal__badge {
  padding: 8px 14px;
  border-color: rgba(100, 224, 255, 0.38);
  background: rgba(10, 28, 60, 0.72);
  color: #7cf4ff;
  font-size: 10px;
  letter-spacing: 0.16em;
}

.payment-method-modal__badge-dot {
  width: 7px;
  height: 7px;
  background: #66f1ff;
}

.payment-method-modal__title {
  max-width: 430px;
  margin-top: 24px;
  font-size: 34px;
  line-height: 1.06;
}

.payment-method-modal__copy {
  max-width: 455px;
  margin-top: 14px;
  color: rgba(206, 214, 237, 0.58);
  font-size: 14px;
  line-height: 1.45;
}

.payment-method-modal__body {
  display: grid;
  max-height: min(430px, calc(100dvh - 360px));
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 14px;
  margin-top: 28px;
  padding: 4px 6px 6px;
}

.payment-method-modal__body--scrollable {
  margin-right: -6px;
  padding-right: 14px;
}

.payment-method-modal__option {
  min-height: 68px;
  height: 68px;
  max-height: none;
  flex: none;
  justify-content: center;
  overflow: visible;
  border: 1px solid transparent;
  border-radius: 16px;
  padding: 14px 22px;
  background: linear-gradient(100deg, #181c31, #21172e);
  box-shadow: none;
  transition: background 180ms ease, box-shadow 180ms ease, filter 180ms ease;
}

.payment-method-modal__option::after {
  display: block;
  inset: 0;
  padding: 1px;
  border-radius: inherit;
  background: linear-gradient(105deg, #20ddff, #7461ff 54%, #f53acb);
  opacity: 0.82;
  transform: none;
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}

.payment-method-modal__option:hover::after,
.payment-method-modal__option:focus-visible::after,
.payment-method-modal__option:active::after {
  opacity: 1;
  transform: none;
}

.payment-method-modal__option:hover,
.payment-method-modal__option:focus-visible {
  border-color: transparent;
  background:
    linear-gradient(105deg, rgba(30, 160, 195, 0.68), rgba(77, 67, 139, 0.76) 50%, rgba(145, 38, 127, 0.72));
  box-shadow: 0 0 12px rgba(80, 224, 255, 0.28), 0 0 18px rgba(213, 48, 255, 0.16);
  filter: brightness(1.04);
  outline: none;
  transform: none;
}

.payment-method-modal__option:disabled,
.payment-method-modal__option:disabled:hover {
  background: linear-gradient(100deg, rgba(24, 28, 49, 0.55), rgba(33, 23, 46, 0.55));
  box-shadow: none;
  filter: none;
}

.payment-method-modal__option-logo {
  display: block;
  width: min(64%, 140px);
  height: 34px;
  max-width: 140px;
  object-fit: contain;
}

.payment-method-modal__option--text-only {
  text-align: center;
}

.payment-method-modal__option-title {
  width: 100%;
  color: #fff;
  font-size: 21px;
  font-weight: 800;
  line-height: 1.1;
  text-align: center;
}

.payment-method-modal__state {
  grid-column: 1 / -1;
}

.payment-method-modal__footer {
  justify-content: center;
  margin-top: 22px;
  padding-top: 16px;
  border-top-color: rgba(104, 128, 190, 0.15);
  color: rgba(189, 199, 226, 0.6);
}

.payment-method-modal__secure-check {
  position: relative;
  width: 16px;
  height: 16px;
  flex: 0 0 16px;
  border: 1px solid rgba(153, 178, 231, 0.9);
  border-radius: 4px;
  background: rgba(10, 20, 45, 0.9);
  box-shadow: 0 0 8px rgba(72, 220, 255, 0.2);
}

.payment-method-modal__secure-check::after {
  position: absolute;
  top: 2px;
  left: 4px;
  width: 5px;
  height: 8px;
  border-right: 2px solid #7dff64;
  border-bottom: 2px solid #7dff64;
  content: '';
  transform: rotate(45deg);
}

@media (max-width: 1000px) {
  .payment-method-backdrop {
    padding: 0;
  }

  .payment-method-modal {
    width: 100%;
    max-width: none;
    max-height: min(92dvh, calc(100dvh - 8px));
    border-right: 0;
    border-bottom: 0;
    border-left: 0;
    border-radius: 20px 20px 0 0;
    padding: 26px 18px calc(18px + env(safe-area-inset-bottom));
  }

  .payment-method-modal__close {
    top: 14px;
    right: 14px;
    width: 36px;
    height: 36px;
  }

  .payment-method-modal__badge {
    padding: 7px 12px;
    font-size: 10px;
  }

  .payment-method-modal__title {
    max-width: calc(100% - 40px);
    margin-top: 18px;
    font-size: 27px;
  }

  .payment-method-modal__copy {
    max-width: 100%;
    margin-top: 10px;
    font-size: 13px;
  }

  .payment-method-modal__body,
  .payment-method-modal__body--scrollable {
    display: grid;
    max-height: calc(92dvh - 228px - env(safe-area-inset-bottom, 0px));
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
    margin: 20px 0 0;
    padding: 3px 5px 5px;
  }

  .payment-method-modal__option,
  .payment-method-modal__option:hover,
  .payment-method-modal__option:active {
    width: 100%;
    height: 66px;
    min-height: 66px;
    max-height: none;
    border-color: transparent;
    border-radius: 16px;
    padding: 14px 22px;
    background: linear-gradient(100deg, #181c31, #21172e);
    box-shadow: none;
  }

  .payment-method-modal__option:hover::after,
  .payment-method-modal__option:active::after {
    opacity: 0.9;
    transform: none;
  }

  .payment-method-modal__option:active {
    background:
      linear-gradient(105deg, rgba(33, 173, 207, 0.62), rgba(77, 70, 142, 0.62) 50%, rgba(151, 44, 133, 0.62)) padding-box,
      linear-gradient(105deg, #5cf1ff, #8170ff 52%, #ff4fd8) border-box;
  }

  .payment-method-modal__option-logo {
    width: min(58%, 125px);
    height: 30px;
  }

  .payment-method-modal__option-title {
    font-size: 22px;
  }

  .payment-method-modal__footer {
    margin-top: 16px;
    padding-top: 14px;
  }
}
</style>
