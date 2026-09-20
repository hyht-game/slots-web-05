<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { Toaster, toast } from 'vue-sonner'
import 'vue-sonner/style.css'

type ToastDetail = {
  message: string
  type: 'success' | 'error' | 'info'
}

function handleToast(event: Event) {
  const detail = (event as CustomEvent<ToastDetail>).detail

  if (!detail?.message) {
    return
  }

  if (detail.type === 'success') {
    toast.success(detail.message)
    return
  }

  if (detail.type === 'error') {
    toast.error(detail.message)
    return
  }

  toast.info(detail.message)
}

onMounted(() => {
  window.addEventListener('toast', handleToast)
})

onBeforeUnmount(() => {
  window.removeEventListener('toast', handleToast)
})
</script>

<template>
  <ClientOnly>
    <Toaster
      position="top-right"
      theme="dark"
      rich-colors
      :duration="2200"
      :visible-toasts="4"
      :expand="false"
      :offset="{ top: 88, right: 20 }"
      :mobile-offset="{ top: 72, right: 12, left: 12 }"
    />
  </ClientOnly>
</template>

<style>
[data-sonner-toaster] {
  --width: min(380px, calc(100vw - 24px));
  z-index: 20000 !important;
  font-family: var(--font-body);
}

[data-sonner-toast][data-styled="true"] {
  --toast-accent: #c293ef;
  position: relative;
  overflow: hidden;
  border: 1px solid #76539b !important;
  border-radius: 12px !important;
  background: #171333 !important;
  padding: 14px 16px !important;
  color: #fff !important;
  box-shadow:
    0 16px 38px rgba(0, 0, 0, 0.42),
    0 0 14px rgba(145, 84, 217, 0.16),
    inset 0 1px 0 rgba(255, 255, 255, 0.08) !important;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}

[data-sonner-toast][data-styled="true"]::before {
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: var(--toast-accent);
  box-shadow: 0 0 12px var(--toast-accent);
  content: "";
}

[data-sonner-toast][data-type="success"] {
  --toast-accent: #45f1a1;
}

[data-sonner-toast][data-type="error"] {
  --toast-accent: #ff5e8a;
}

[data-sonner-toast][data-type="info"] {
  --toast-accent: #c293ef;
}

[data-sonner-toast] [data-icon] {
  color: var(--toast-accent) !important;
}

[data-sonner-toast] [data-title] {
  color: #f7f9ff !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  line-height: 1.45 !important;
  letter-spacing: 0 !important;
}

@media (max-width: 1000px) {
  [data-sonner-toast][data-styled="true"] {
    min-height: 48px !important;
    border-radius: 10px !important;
    padding: 11px 13px !important;
  }

  [data-sonner-toast] [data-title] {
    font-size: 12px !important;
  }
}
</style>
