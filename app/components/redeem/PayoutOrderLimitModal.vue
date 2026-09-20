<script setup lang="ts">
const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const { setPageScrollLocked } = usePageScrollLock()
const panelRef = ref<HTMLElement | null>(null)

function close() {
  emit('close')
}

// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => props.open,
  panel: panelRef,
  onClose: close,
})

watch(() => props.open, open => {
  setPageScrollLocked(open)
}, { immediate: true })

onBeforeUnmount(() => {
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="payout-limit-modal">
      <div v-if="open" class="payout-limit-backdrop" @click.self="close">
        <section ref="panelRef" class="payout-limit-modal" role="dialog" aria-modal="true" aria-labelledby="payout-limit-title" @click.stop>
          <span class="payout-limit-modal__eyebrow">Redemption Limit</span>
          <h2 id="payout-limit-title">Three Requests Are Already Processing</h2>
          <p>Please wait for one of your current redemption requests to finish before submitting another.</p>
          <button type="button" @click="close">I GOT IT</button>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.payout-limit-backdrop {
  position: fixed;
  inset: 0;
  z-index: 190;
  display: grid;
  place-items: center;
  background: rgba(1, 3, 12, 0.78);
  padding: 18px;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.payout-limit-modal {
  width: min(100%, 420px);
  border: 1px solid transparent;
  border-radius: 16px;
  background:
    linear-gradient(112deg, rgba(10, 24, 50, 0.98), rgba(18, 12, 42, 0.98)) padding-box,
    linear-gradient(105deg, rgba(71, 229, 255, 0.72), rgba(125, 61, 255, 0.56), rgba(255, 43, 214, 0.64)) border-box;
  padding: 28px 26px 24px;
  color: #fff;
  text-align: center;
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.54), 0 0 24px rgba(125, 61, 255, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}

.payout-limit-modal__eyebrow {
  color: #7efaff;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.payout-limit-modal h2 {
  margin: 10px auto 0;
  max-width: 330px;
  font-family: var(--font-heading);
  font-size: 24px;
  font-weight: 700;
  line-height: 1.14;
  letter-spacing: 0;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.payout-limit-modal p {
  margin: 16px auto 0;
  max-width: 340px;
  color: rgba(255, 255, 255, 0.68);
  font-size: 14px;
  font-weight: 400;
  line-height: 1.5;
}

.payout-limit-modal button {
  display: inline-flex;
  width: 100%;
  min-height: 46px;
  align-items: center;
  justify-content: center;
  margin-top: 24px;
  border-radius: 12px;
  background: linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 47.62%, #ff2bd6 95.24%);
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  box-shadow: 0 8px 22px rgba(125, 61, 255, 0.3);
}

.payout-limit-modal-enter-active,
.payout-limit-modal-leave-active {
  transition: opacity 0.2s ease;
}

.payout-limit-modal-enter-active .payout-limit-modal,
.payout-limit-modal-leave-active .payout-limit-modal {
  transition: opacity 0.2s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.payout-limit-modal-enter-from,
.payout-limit-modal-leave-to,
.payout-limit-modal-enter-from .payout-limit-modal,
.payout-limit-modal-leave-to .payout-limit-modal {
  opacity: 0;
}

.payout-limit-modal-enter-from .payout-limit-modal,
.payout-limit-modal-leave-to .payout-limit-modal {
  transform: translateY(12px) scale(0.98);
}

@media (max-width: 1000px) {
  .payout-limit-modal {
    border-radius: 14px;
    padding: 24px 20px 20px;
  }

  .payout-limit-modal h2 {
    font-size: 21px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .payout-limit-modal-enter-active,
  .payout-limit-modal-leave-active,
  .payout-limit-modal-enter-active .payout-limit-modal,
  .payout-limit-modal-leave-active .payout-limit-modal {
    transition-duration: 1ms;
  }
}
</style>
