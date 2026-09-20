<script setup lang="ts">
const props = defineProps<{
  loading?: boolean
  modelValue: boolean
  orderId?: number | null
}>()

const emit = defineEmits<{
  close: []
  submit: [{ order_id: number; reason: string }]
  'update:modelValue': [value: boolean]
}>()

const reason = ref('')
const canSubmit = computed(() => Boolean(props.orderId && reason.value.trim() && !props.loading))
const { setPageScrollLocked } = usePageScrollLock()
const panelRef = ref<HTMLElement | null>(null)

watch(() => props.modelValue, value => {
  setPageScrollLocked(value)
  if (value) reason.value = ''
}, { immediate: true })

onBeforeUnmount(() => {
  setPageScrollLocked(false)
})

function close() {
  if (props.loading) return
  emit('update:modelValue', false)
  emit('close')
}

// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => props.modelValue,
  panel: panelRef,
  onClose: close,
})

function submit() {
  if (!canSubmit.value || !props.orderId) return

  emit('submit', {
    order_id: props.orderId,
    reason: reason.value.trim(),
  })
}
</script>

<template>
  <Teleport to="body">
    <Transition name="payout-cancel-modal">
      <div v-if="modelValue" class="payout-cancel-backdrop" @click.self="close">
        <section ref="panelRef" class="payout-cancel-modal" role="dialog" aria-modal="true" aria-label="Cancel redemption request">
          <button type="button" class="payout-cancel-modal__close" :disabled="loading" aria-label="Close" @click="close">
            ×
          </button>

          <h2>Cancel Redemption</h2>
          <p>Tell us why you want to cancel request #{{ orderId }}.</p>

          <textarea
            v-model="reason"
            rows="4"
            placeholder="Add a quick reason for canceling this redemption."
            :disabled="loading"
          ></textarea>

          <div class="payout-cancel-modal__actions">
            <button type="button" class="payout-cancel-modal__ghost" :disabled="loading" @click="close">
              Keep Request
            </button>
            <button type="button" class="payout-cancel-modal__danger" :disabled="!canSubmit" @click="submit">
              {{ loading ? 'Canceling...' : 'Cancel Redemption' }}
            </button>
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.payout-cancel-backdrop {
  position: fixed;
  inset: 0;
  z-index: 135;
  display: grid;
  place-items: center;
  background: rgba(1, 3, 12, 0.78);
  padding: 18px;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.payout-cancel-modal {
  position: relative;
  width: min(440px, 100%);
  border: 1px solid transparent;
  border-radius: 16px;
  background:
    linear-gradient(112deg, rgba(10, 24, 50, 0.98), rgba(18, 12, 42, 0.98)) padding-box,
    linear-gradient(105deg, rgba(71, 229, 255, 0.72), rgba(125, 61, 255, 0.56), rgba(255, 43, 214, 0.64)) border-box;
  padding: 25px;
  color: #fff;
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.54), 0 0 24px rgba(125, 61, 255, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}

.payout-cancel-modal__close {
  position: absolute;
  right: 14px;
  top: 12px;
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border: 1px solid rgba(46, 184, 240, 0.28);
  border-radius: 10px;
  background: rgba(17, 28, 61, 0.86);
  color: rgba(255, 255, 255, 0.78);
  font-size: 23px;
  line-height: 1;
}

.payout-cancel-modal h2 {
  font-family: var(--font-heading);
  font-size: 24px;
  font-weight: 700;
  line-height: 1.14;
  letter-spacing: 0;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.payout-cancel-modal p {
  margin-top: 9px;
  color: rgba(196, 207, 235, 0.72);
  font-size: 13px;
  font-weight: 400;
  line-height: 1.45;
}

.payout-cancel-modal textarea {
  margin-top: 16px;
  width: 100%;
  resize: none;
  border: 1px solid rgba(46, 184, 240, 0.3);
  border-radius: 10px;
  background: rgba(17, 28, 61, 0.82);
  padding: 13px;
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  outline: none;
}

.payout-cancel-modal textarea:focus {
  border-color: rgba(126, 250, 255, 0.72);
  box-shadow: 0 0 0 2px rgba(0, 245, 255, 0.08);
}

.payout-cancel-modal__actions {
  margin-top: 15px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.payout-cancel-modal__actions button {
  min-height: 44px;
  border-radius: 11px;
  font-size: 13px;
  font-weight: 700;
}

.payout-cancel-modal__ghost {
  border: 1px solid rgba(46, 184, 240, 0.28);
  background: rgba(17, 28, 61, 0.82);
  color: rgba(213, 220, 242, 0.9);
}

.payout-cancel-modal__danger {
  background: linear-gradient(103.24deg, #ff5e8a 0%, #c62365 52%, #7d3dff 100%);
  color: #fff;
  box-shadow: 0 8px 20px rgba(198, 35, 101, 0.24);
}

.payout-cancel-modal__actions button:disabled,
.payout-cancel-modal__close:disabled {
  cursor: not-allowed;
  opacity: 1;
}

.payout-cancel-modal__ghost:disabled,
.payout-cancel-modal__close:disabled {
  background: rgba(17, 28, 61, 0.34);
}

.payout-cancel-modal__danger:disabled {
  background: linear-gradient(103.24deg, rgba(255, 94, 138, 0.28) 0%, rgba(198, 35, 101, 0.28) 52%, rgba(125, 61, 255, 0.28) 100%);
}

.payout-cancel-modal-enter-active,
.payout-cancel-modal-leave-active {
  transition: opacity 0.2s ease;
}

.payout-cancel-modal-enter-active .payout-cancel-modal,
.payout-cancel-modal-leave-active .payout-cancel-modal {
  transition: transform 0.24s cubic-bezier(0.18, 0.9, 0.24, 1), opacity 0.2s ease;
}

.payout-cancel-modal-enter-from,
.payout-cancel-modal-leave-to {
  opacity: 0;
}

.payout-cancel-modal-enter-from .payout-cancel-modal,
.payout-cancel-modal-leave-to .payout-cancel-modal {
  opacity: 0;
  transform: translateY(14px) scale(0.98);
}
</style>
