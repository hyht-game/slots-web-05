<script setup lang="ts">
const props = withDefaults(defineProps<{
  kind?: 'payment' | 'payout'
}>(), {
  kind: 'payment',
})

const title = computed(() => props.kind === 'payout' ? 'PAYOUT METHOD' : 'PAYMENT METHOD')
const paymentMethods = [
  { icon: '/icons/google-pay.svg', label: 'Google Pay' },
  { icon: '/icons/paypal.svg', label: 'PayPal' },
  { icon: '/icons/cash-app.svg', label: 'Cash App' },
  { icon: '/icons/apple-pay.svg', label: 'Apple Pay' },
] as const
const payoutMethods = [
  { icon: '/icons/paypal.svg', label: 'PayPal' },
  { icon: '/icons/card.svg', label: 'Card' },
  { icon: '/icons/cash-app.svg', label: 'Cash App' },
] as const
const methods = computed(() => props.kind === 'payout' ? payoutMethods : paymentMethods)
</script>

<template>
  <section class="supported-methods" :aria-label="`Supported ${kind} methods`">
    <div class="supported-methods__heading">
      <span class="supported-methods__line" aria-hidden="true"></span>
      <h2>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3 19 6v5c0 4.55-2.9 8.56-7 10-4.1-1.44-7-5.45-7-10V6l7-3Z" />
          <path d="m9 12 2 2 4-5" />
        </svg>
        <span>{{ title }}</span>
      </h2>
      <span class="supported-methods__line supported-methods__line--right" aria-hidden="true"></span>
    </div>

    <div class="supported-methods__list" :class="`supported-methods__list--${kind}`">
      <div v-for="method in methods" :key="method.label" class="supported-methods__item">
        <img :src="method.icon" :alt="method.label" loading="lazy" decoding="async">
      </div>
    </div>
  </section>
</template>

<style scoped>
.supported-methods {
  width: min(100%, 840px);
  margin: 46px auto 0;
}

.supported-methods__heading {
  display: grid;
  grid-template-columns: minmax(24px, 1fr) auto minmax(24px, 1fr);
  align-items: center;
  gap: 22px;
}

.supported-methods__line {
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(31, 218, 255, 0.72));
}

.supported-methods__line--right {
  background: linear-gradient(90deg, rgba(31, 218, 255, 0.72), rgba(138, 72, 255, 0.42), transparent);
}

.supported-methods__heading h2 {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: 0;
  color: #2bceff;
  font-family: var(--font-subheading);
  font-size: 15px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0;
  white-space: nowrap;
}

.supported-methods__heading svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
  filter: drop-shadow(0 0 7px rgba(43, 206, 255, 0.35));
}

.supported-methods__list {
  display: grid;
  gap: 18px;
  margin-top: 22px;
  margin-inline: auto;
}

.supported-methods__list--payment {
  width: min(100%, 740px);
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.supported-methods__list--payout {
  width: min(100%, 555px);
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.supported-methods__item {
  display: flex;
  min-width: 0;
  height: 52px;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: 11px;
  padding: 8px 13px;
  background:
    linear-gradient(100deg, rgba(12, 31, 55, 0.94), rgba(31, 18, 49, 0.94)) padding-box,
    linear-gradient(105deg, rgba(28, 210, 255, 0.58), rgba(109, 78, 255, 0.52) 52%, rgba(239, 49, 203, 0.58)) border-box;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.035), 0 8px 20px rgba(3, 8, 28, 0.22);
}

.supported-methods__item img {
  display: block;
  width: 82%;
  height: 82%;
  max-width: 110px;
  object-fit: contain;
}

@media (max-width: 1000px) {
  .supported-methods {
    width: 100%;
    margin-top: 22px;
  }

  .supported-methods__heading {
    gap: 10px;
  }

  .supported-methods__heading h2 {
    gap: 4px;
    font-size: 10px;
  }

  .supported-methods__heading svg {
    width: 14px;
    height: 14px;
  }

  .supported-methods__list {
    width: 100%;
    gap: clamp(6px, 2vw, 12px);
    margin-top: 11px;
  }

  .supported-methods__item {
    width: 100%;
    height: clamp(28px, 8.4vw, 32px);
    border-radius: 6px;
    padding: clamp(3px, 1vw, 5px);
  }

  .supported-methods__item img {
    width: 78%;
    height: 78%;
    max-width: 100%;
  }
}
</style>
