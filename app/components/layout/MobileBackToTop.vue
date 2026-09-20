<script setup lang="ts">
const isVisible = ref(false)

function updateVisibility() {
  if (!import.meta.client) return
  isVisible.value = window.scrollY > 480
}

function scrollToTop() {
  if (!import.meta.client) return
  window.scrollTo({ behavior: 'smooth', top: 0 })
}

onMounted(() => {
  updateVisibility()
  window.addEventListener('scroll', updateVisibility, { passive: true })
})

onUnmounted(() => {
  if (!import.meta.client) return
  window.removeEventListener('scroll', updateVisibility)
})
</script>

<template>
  <Transition name="mobile-back-to-top">
    <button
      v-if="isVisible"
      type="button"
      class="mobile-back-to-top-button"
      aria-label="Back to top"
      @click="scrollToTop"
    >
      <span class="mobile-back-to-top-button__glow" aria-hidden="true"></span>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 5.5 6.2 11.3M12 5.5l5.8 5.8M12 6.5v12" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.8" />
      </svg>
    </button>
  </Transition>
</template>

<style scoped>
.mobile-back-to-top-button {
  position: fixed;
  right: 15px;
  bottom: calc(88px + env(safe-area-inset-bottom));
  z-index: 49;
  display: inline-flex;
  width: 46px;
  height: 46px;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid rgba(217, 184, 255, 0.28);
  border-radius: 18px;
  background:
    radial-gradient(circle at 28% 18%, rgba(255, 255, 255, 0.34), transparent 30%),
    radial-gradient(circle at 72% 82%, rgba(179, 72, 255, 0.34), transparent 38%),
    linear-gradient(145deg, rgba(217, 184, 255, 0.22) 0%, rgba(179, 72, 255, 0.22) 42%, rgba(36, 39, 49, 0.9) 100%);
  color: #fff;
  box-shadow:
    0 16px 34px rgba(0, 0, 0, 0.34),
    0 0 26px rgba(179, 72, 255, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.28),
    inset 0 -10px 24px rgba(0, 0, 0, 0.2);
  -webkit-backdrop-filter: blur(16px) saturate(1.2);
  backdrop-filter: blur(16px) saturate(1.2);
  transition:
    transform 0.22s cubic-bezier(0.18, 0.9, 0.24, 1),
    filter 0.22s ease,
    border-color 0.22s ease;
}

.mobile-back-to-top-button::before {
  position: absolute;
  inset: 4px;
  content: '';
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  pointer-events: none;
}

.mobile-back-to-top-button__glow {
  position: absolute;
  inset: -40%;
  pointer-events: none;
  background: linear-gradient(120deg, transparent 34%, rgba(255, 255, 255, 0.22) 48%, transparent 62%);
  transform: translateX(-42%) rotate(8deg);
  opacity: 0.75;
  animation: mobile-back-to-top-shine 3.8s ease-in-out infinite;
}

.mobile-back-to-top-button svg {
  position: relative;
  z-index: 1;
  width: 21px;
  height: 21px;
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.22));
}

.mobile-back-to-top-button:active {
  transform: translateY(1px) scale(0.93);
  filter: brightness(1.06);
}

@keyframes mobile-back-to-top-shine {
  0%, 42% {
    transform: translateX(-44%) rotate(8deg);
    opacity: 0;
  }

  58% {
    opacity: 0.72;
  }

  100% {
    transform: translateX(44%) rotate(8deg);
    opacity: 0;
  }
}

.mobile-back-to-top-enter-active,
.mobile-back-to-top-leave-active {
  transition:
    opacity 0.22s ease,
    transform 0.28s cubic-bezier(0.18, 0.9, 0.24, 1);
}

.mobile-back-to-top-enter-from,
.mobile-back-to-top-leave-to {
  opacity: 0;
  transform: translateY(12px) scale(0.88);
}

@media (min-width: 1001px) {
  .mobile-back-to-top-button {
    display: none;
  }
}

@media (max-width: 360px) {
  .mobile-back-to-top-button {
    right: 10px;
    bottom: calc(84px + env(safe-area-inset-bottom));
    width: 42px;
    height: 42px;
    border-radius: 16px;
  }

  .mobile-back-to-top-button svg {
    width: 19px;
    height: 19px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mobile-back-to-top-button,
  .mobile-back-to-top-enter-active,
  .mobile-back-to-top-leave-active {
    transition-duration: 1ms;
  }

  .mobile-back-to-top-button__glow {
    animation: none;
  }
}
</style>
