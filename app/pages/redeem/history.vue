<script setup lang="ts">
definePageMeta({ layout: 'default' })
</script>

<template>
  <div class="redeem-history-page">
    <section class="redeem-history-shell">
      <article class="redeem-history-panel">
        <RedeemHistoryContent show-back-button standalone />
      </article>
    </section>
  </div>
</template>

<style scoped>
.redeem-history-page {
  min-height: 0;
  background: transparent;
}

.redeem-history-shell {
  width: 100%;
  max-width: 1180px;
  min-height: 0;
  margin: 0 auto;
  padding: 22px 6px 28px;
}

.redeem-history-panel {
  display: flex;
  min-height: 0;
  flex-direction: column;
  background: transparent;
}

@media (max-width: 1000px) {
  .redeem-history-shell {
    padding-top: 22px;
    padding-bottom: calc(22px + env(safe-area-inset-bottom));
  }

  .redeem-history-panel {
    padding: 0;
  }
}

@media (min-width: 1001px) {
  .redeem-history-page {
    min-height: calc(100dvh - 88px);
  }

  .redeem-history-shell {
    display: flex;
    flex-direction: column;
    padding: 32px 24px 40px;
  }

  .redeem-history-panel {
    border: 1px solid transparent;
    border-radius: 20px;
    background:
      linear-gradient(rgba(9, 8, 27, 0.66), rgba(9, 8, 27, 0.66)) padding-box,
      linear-gradient(90deg, rgba(32, 184, 255, 0.72) 0%, rgba(161, 64, 255, 0.44) 52%, rgba(255, 72, 184, 0.7) 100%) border-box;
    padding: 24px;
    -webkit-backdrop-filter: blur(24px);
    backdrop-filter: blur(24px);
    box-shadow:
      0 8px 26px rgba(32, 184, 255, 0.1),
      0 6px 30px rgba(255, 72, 184, 0.08);
  }
}
</style>
