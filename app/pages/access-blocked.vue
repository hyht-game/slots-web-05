<script setup lang="ts">
definePageMeta({ layout: false })
const brand = useBrand()

const event = import.meta.server ? useRequestEvent() : null
if (event) setResponseStatus(event, 403)

useSeoMeta({
  title: brand.copy.accessBlocked.seoTitle,
  description: brand.copy.accessBlocked.seoDescription,
  robots: 'noindex,nofollow',
})
</script>

<template>
  <main class="access-blocked-page">
    <section class="access-blocked-card" aria-labelledby="access-blocked-title">
      <div class="access-blocked-card__brand" :aria-label="brand.name">
        <img :src="brand.assets.logoMark" alt="" class="access-blocked-card__brand-mark" draggable="false">
        <img :src="brand.assets.logoWordmark" :alt="brand.name" class="access-blocked-card__brand-word" draggable="false">
      </div>

      <div class="access-blocked-card__badge">
        <span class="access-blocked-card__badge-dot"></span>
        Region Notice
      </div>

      <h1 id="access-blocked-title" class="access-blocked-card__title">
        {{ brand.copy.accessBlocked.title }}
      </h1>

      <p class="access-blocked-card__copy">
        {{ brand.copy.accessBlocked.description }}
      </p>

      <p class="access-blocked-card__note">
        Thank you for your understanding.
      </p>
    </section>
  </main>
</template>

<style scoped>
.access-blocked-page {
  position: relative;
  min-height: 100vh;
  overflow: hidden;
  display: grid;
  place-items: center;
  padding: max(28px, env(safe-area-inset-top)) 18px max(28px, env(safe-area-inset-bottom));
  background: transparent;
  color: #fff;
}

.access-blocked-card {
  position: relative;
  z-index: 1;
  width: min(100%, 720px);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 42px 24px 30px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 34px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.03)),
    rgba(24, 28, 36, 0.9);
  box-shadow:
    0 34px 90px rgba(0, 0, 0, 0.46),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(18px);
  animation: access-blocked-card-in 620ms cubic-bezier(0.2, 0.9, 0.2, 1) both;
}

.access-blocked-card__brand {
  display: inline-flex;
  align-items: center;
  gap: 0;
  min-height: 64px;
  margin-bottom: 18px;
}

.access-blocked-card__brand-mark {
  width: 78px;
  height: 58px;
  object-fit: contain;
}

.access-blocked-card__brand-word {
  width: 184px;
  height: 52px;
  object-fit: contain;
}

.access-blocked-card__badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 30px;
  padding: 0 14px;
  border: 1px solid rgba(253, 208, 21, 0.28);
  border-radius: 999px;
  background: rgba(253, 208, 21, 0.1);
  color: #fdd015;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.access-blocked-card__badge-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #fdd015;
  box-shadow: 0 0 16px rgba(253, 208, 21, 0.75);
}

.access-blocked-card__title {
  max-width: 660px;
  margin: 18px 0 0;
  font-size: clamp(34px, 5.4vw, 56px);
  line-height: 1.03;
  font-weight: 1000;
  letter-spacing: -0.045em;
  color: #fff;
}

.access-blocked-card__copy {
  max-width: 560px;
  margin: 20px 0 0;
  color: rgba(255, 255, 255, 0.68);
  font-size: 17px;
  line-height: 1.6;
  font-weight: 700;
}

.access-blocked-card__note {
  max-width: 520px;
  margin: 12px 0 0;
  color: rgba(255, 255, 255, 0.46);
  font-size: 14px;
  line-height: 1.55;
  font-weight: 700;
}

@keyframes access-blocked-card-in {
  from {
    opacity: 0;
    transform: translate3d(0, 18px, 0) scale(0.98);
  }

  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@media (max-width: 560px) {
  .access-blocked-page {
    align-items: stretch;
    padding-inline: 14px;
  }

  .access-blocked-card {
    justify-content: center;
    min-height: calc(100vh - 56px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
    padding: 34px 18px 24px;
    border-radius: 28px;
  }

  .access-blocked-card__brand {
    min-height: 52px;
    margin-bottom: 14px;
  }

  .access-blocked-card__brand-mark {
    width: 64px;
    height: 48px;
  }

  .access-blocked-card__brand-word {
    width: 154px;
    height: 44px;
  }

  .access-blocked-card__copy {
    font-size: 15px;
  }

}
</style>
