<script setup lang="ts">
import type { PurchaseOffer } from '~/mock/purchase'
const props = defineProps<{ offers: PurchaseOffer[]; buyingIds?: number[] }>()
const emit = defineEmits<{ buy: [id?: number] }>()
const featured = computed(() => props.offers.filter(offer => offer.kind === 'featured').slice(0, 2))
const isPair = computed(() => featured.value.length === 2)
function theme(offer: PurchaseOffer) {
  const index = featured.value.findIndex(item => item.id === offer.id)
  return index >= 0 ? index + 1 : 3
}
function placement(offer: PurchaseOffer) {
  if (!isPair.value) return undefined
  const index = featured.value.findIndex(item => item.id === offer.id)
  return index >= 0 ? { gridColumn: '1', gridRow: String(index + 1) } : undefined
}
function total(base: string, bonus?: string) {
  const amount = Number(base.replace(/,/g, '')) + Number((bonus || '0').replace(/,/g, ''))
  return Number.isFinite(amount) ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(amount) : base
}
function pending(offer: PurchaseOffer) { return Boolean(offer.sourceOrderId && props.buyingIds?.includes(offer.sourceOrderId)) }
</script>

<template>
  <div class="coin-packages" :class="{ 'coin-packages--pair': isPair }">
    <article v-for="offer in offers" :key="offer.id" class="coin-package" :style="placement(offer)" :class="`coin-package--${theme(offer)}`" role="button" :tabindex="pending(offer) ? -1 : 0" :aria-disabled="pending(offer)" :aria-label="`Buy ${offer.title} for ${offer.price}`" @click="!pending(offer) && emit('buy', offer.sourceOrderId)" @keydown.enter.self.prevent="!pending(offer) && emit('buy', offer.sourceOrderId)" @keydown.space.self.prevent="!pending(offer) && emit('buy', offer.sourceOrderId)">
      <img :src="`/images/purchase/bg_${theme(offer)}.webp`" alt="" class="coin-package__background">
      <h2>{{ offer.title }}</h2>
      <img src="/images/purchase/purchase-coin.webp" alt="" class="coin-package__coins">
      <img v-if="theme(offer) < 3" :src="`/images/purchase/${theme(offer) === 1 ? '15' : '10'}off.webp`" :alt="theme(offer) === 1 ? '15% off' : '10% off'" class="coin-package__discount">
      <div class="coin-package__rewards">
        <div class="coin-package__reward coin-package__reward--gc"><img src="/icons/hb-gc.webp" alt="GC"><span>{{ total(offer.gcAmount, offer.bonusGcAmount) }}</span></div>
        <div class="coin-package__reward coin-package__reward--sc"><img src="/icons/hb-sc.webp" alt="SC"><span class="coin-package__sc-amount">{{ offer.scAmount }}<small v-if="offer.bonusScAmount" class="coin-package__bonus" :aria-label="`${offer.bonusScAmount} bonus SC`">+ {{ offer.bonusScAmount }}</small></span></div>
      </div>
      <button type="button" class="coin-package__buy" :style="{ backgroundImage: `url('/images/purchase/button_${theme(offer)}.webp')` }" :disabled="pending(offer)" :aria-label="`Buy ${offer.title}: ${total(offer.gcAmount, offer.bonusGcAmount)} GC and ${total(offer.scAmount, offer.bonusScAmount)} SC for ${offer.price}`" @click.stop="emit('buy', offer.sourceOrderId)">{{ pending(offer) ? 'Creating…' : offer.price }}</button>
      <img v-if="isPair && offer.id === featured[0]?.id" src="/images/purchase/or.webp" alt="Choose one offer" class="coin-package__or">
    </article>
  </div>
</template>

<style scoped>
.coin-packages { --package-gap: 24px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--package-gap) 28px; grid-auto-flow: row dense; }
.coin-package { position: relative; container-type: inline-size; aspect-ratio: 490 / 218; min-width: 0; isolation: isolate; color: #fff; cursor: pointer; }
.coin-package[aria-disabled='true'] { cursor: wait; }
.coin-package:focus-visible { outline: 2px solid #d5b5ff; outline-offset: 3px; border-radius: 14px; }
.coin-packages--pair .coin-package--1 { z-index: 2; }
.coin-package__background { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.coin-package h2 { position: absolute; top: 12%; left: 5.5%; margin: 0; max-width: 47%; font: 400 clamp(18px, 8.9cqw, 42px)/1.1 var(--font-display-condensed); white-space: nowrap; letter-spacing: -.03em; text-shadow: 0 0 10px #cab8ff66; }
.coin-package__coins { position: absolute; width: 52%; height: 90%; left: -3%; bottom: -3%; object-fit: contain; pointer-events: none; }
.coin-package__discount { position: absolute; z-index: 2; left: -2%; bottom: -6.5%; width: 26%; height: auto; pointer-events: none; }
.coin-package__rewards { position: absolute; top: 16%; right: 4.5%; width: 43%; display: grid; grid-template-columns: 1fr 1fr; }
.coin-package__reward { display: flex; flex-direction: column; align-items: center; gap: 2.6cqw; font: 400 5.4cqw/1 var(--font-body); font-variant-numeric: tabular-nums; }
.coin-package__reward--gc { color: #ffdf44; border-right: 1px solid #aaa4db26; }
.coin-package__reward--sc { color: #8ff880; }
.coin-package__reward--sc { position: relative; }
.coin-package__sc-amount { display: inline-flex; align-items: baseline; justify-content: center; gap: 1cqw; white-space: nowrap; }
.coin-package__bonus { color: #d4ffc1; font-size: .65em; font-weight: 500; line-height: 1; white-space: nowrap; }
.coin-package__reward img { width: 9cqw; height: 9cqw; object-fit: contain; }
.coin-package__buy { position: absolute; right: 6.5%; bottom: 8%; width: 41%; height: 26%; display: grid; place-items: center; padding: 0 6px; border: 0; background-color: transparent; background-repeat: no-repeat; background-size: 100% 100%; color: #fff; font: 400 5.6cqw/1 var(--font-body); transition: filter 160ms ease, transform 120ms ease; }
.coin-package__buy:disabled { opacity: .55; cursor: wait; }
.coin-package__buy:focus-visible { outline: 2px solid #d5b5ff; outline-offset: 2px; border-radius: 999px; }
.coin-package__or { position: absolute; z-index: 4; width: 17%; height: auto; left: 50%; top: calc(100% + var(--package-gap) / 2); transform: translate(-50%, -50%); pointer-events: none; }
@media (hover: hover) and (pointer: fine) {
  .coin-package:not([aria-disabled='true']):hover .coin-package__buy:not(:disabled) { filter: brightness(1.17); }
}
/* hover 时按下，active 规则要和 hover 同权重且写在后面才生效。 */
.coin-package:not([aria-disabled='true']) .coin-package__buy:active:not(:disabled) { transform: scale(0.965); filter: brightness(0.94); }
.coin-package:not([aria-disabled='true']):focus-visible .coin-package__buy:not(:disabled) { filter: brightness(1.17); }
@media (max-width: 1000px) {
  .coin-packages { --package-gap: 14px; gap: var(--package-gap); grid-template-columns: 1fr; max-width: 560px; margin: 0 auto; }
  .coin-package { aspect-ratio: 540 / 196; }
  .coin-package h2 { top: 13%; left: 6%; max-width: 43%; font-size: 8.8cqw; }
  .coin-package__coins { width: 46%; height: 91%; left: -2%; bottom: -5%; }
  .coin-package__rewards { top: 16%; right: 5%; width: 49%; }
  .coin-package__reward { gap: 3cqw; font-size: 5.1cqw; }
  .coin-package__reward img { width: 8cqw; height: 8cqw; }
  .coin-package__buy { right: 7%; bottom: 7%; width: 44%; height: 30%; font-size: 5.4cqw; }
  .coin-package__discount { width: 23%; }
  .coin-package__or { width: 13%; }
}
@media (prefers-reduced-motion: reduce) { .coin-package__buy { transition: none; } }
</style>
