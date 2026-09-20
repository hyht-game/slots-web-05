<script setup lang="ts">
const props = withDefaults(defineProps<{
  open: boolean
  message?: string
  title?: string
}>(), {
  message: 'We are opening the secure checkout page. Please do not close or refresh this page.',
  title: 'Redirecting to payment',
})

const { setPageScrollLocked } = usePageScrollLock()

watch(() => props.open, open => {
  if (!import.meta.client) return
  setPageScrollLocked(open)
}, { immediate: true })

onUnmounted(() => {
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="payment-redirect-lock" appear>
      <div
        v-if="open"
        class="payment-redirect-lock"
        aria-busy="true"
        aria-live="assertive"
        role="alertdialog"
        @click.stop.prevent
        @contextmenu.stop.prevent
        @pointerdown.stop.prevent
        @touchmove.stop.prevent
        @wheel.stop.prevent
      >
        <div class="payment-redirect-lock__panel">
          <span class="payment-redirect-lock__ring" aria-hidden="true"></span>
          <span class="payment-redirect-lock__coin" aria-hidden="true">$</span>
          <div class="payment-redirect-lock__copy">
            <strong>{{ title }}</strong>
            <span>{{ message }}</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.payment-redirect-lock {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: progress;
  background: rgba(3, 8, 24, 0.82);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  padding: 22px;
  pointer-events: auto;
  touch-action: none;
  user-select: none;
}

.payment-redirect-lock__panel {
  position: relative;
  display: flex;
  width: min(100%, 430px);
  align-items: center;
  gap: 16px;
  overflow: hidden;
  border: 1px solid #76539b;
  border-radius: 16px;
  background: #171333;
  box-shadow:
    0 24px 64px rgba(1, 6, 22, 0.52),
    0 0 28px rgba(125, 61, 255, 0.14);
  padding: 22px 24px;
}

.payment-redirect-lock__panel::after {
  display: none;
}

.payment-redirect-lock__ring {
  position: absolute;
  left: 22px;
  top: 50%;
  height: 54px;
  width: 54px;
  transform: translateY(-50%);
  border-radius: 999px;
  background: conic-gradient(from 0deg, transparent 0 18%, #725099 44%, #cfa1f8 80%, transparent 100%);
  filter: drop-shadow(0 0 8px rgba(166, 109, 221, 0.25));
  animation: payment-redirect-spin 0.88s linear infinite;
}

.payment-redirect-lock__coin {
  position: relative;
  z-index: 1;
  display: inline-flex;
  height: 42px;
  width: 42px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: #812cc7;
  color: #fff;
  font-family: Orbitron, Inter, sans-serif;
  font-size: 22px;
  font-weight: 900;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.34),
    0 10px 22px rgba(125, 61, 255, 0.24);
}

.payment-redirect-lock__copy {
  position: relative;
  z-index: 1;
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 6px;
}

.payment-redirect-lock__copy strong {
  color: #fff;
  font-family: Orbitron, Inter, sans-serif;
  font-size: 18px;
  font-weight: 900;
  letter-spacing: 0;
  line-height: 1;
  text-transform: uppercase;
}

.payment-redirect-lock__copy span {
  color: rgba(255, 255, 255, 0.64);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.35;
}

.payment-redirect-lock-enter-active,
.payment-redirect-lock-leave-active {
  transition: opacity 0.18s ease;
}

.payment-redirect-lock-enter-active .payment-redirect-lock__panel,
.payment-redirect-lock-leave-active .payment-redirect-lock__panel {
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease;
}

.payment-redirect-lock-enter-from,
.payment-redirect-lock-leave-to {
  opacity: 0;
}

.payment-redirect-lock-enter-from .payment-redirect-lock__panel,
.payment-redirect-lock-leave-to .payment-redirect-lock__panel {
  opacity: 0;
  transform: translateY(12px) scale(0.96);
}

@keyframes payment-redirect-spin {
  to {
    transform: translateY(-50%) rotate(360deg);
  }
}

@keyframes payment-redirect-sheen {
  0% {
    transform: translateX(0) rotate(18deg);
    opacity: 0;
  }

  22% {
    opacity: 0.95;
  }

  62% {
    opacity: 0.8;
  }

  100% {
    transform: translateX(360%) rotate(18deg);
    opacity: 0;
  }
}

@media (max-width: 1000px) {
  .payment-redirect-lock {
    align-items: flex-end;
    padding: 18px 14px calc(18px + env(safe-area-inset-bottom));
  }

  .payment-redirect-lock__panel {
    border-radius: 16px;
    padding: 20px;
  }

  .payment-redirect-lock__copy strong {
    font-size: 16px;
  }

  .payment-redirect-lock__copy span {
    font-size: 12px;
  }
}
</style>
