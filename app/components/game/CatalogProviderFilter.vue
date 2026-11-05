<script setup lang="ts">
import { onClickOutside } from '@vueuse/core'

type Provider = { key: string; id: string; name: string }
const props = defineProps<{ providers: Provider[]; activeKey: string }>()
const emit = defineEmits<{ select: [provider: Provider | null] }>()
const rootRef = ref<HTMLElement | null>(null)
const railRef = ref<HTMLElement | null>(null)
const moreButtonRef = ref<HTMLButtonElement | null>(null)
const expanded = ref(false)
onClickOutside(rootRef, () => { expanded.value = false })
watch(() => props.providers, () => { expanded.value = false })

async function revealActiveProvider() {
  await nextTick()
  const rail = railRef.value
  const selected = rail?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (!rail || !selected) return
  const railBounds = rail.getBoundingClientRect()
  const selectedBounds = selected.getBoundingClientRect()
  const adjustment = selectedBounds.left < railBounds.left
    ? selectedBounds.left - railBounds.left
    : Math.max(0, selectedBounds.right - railBounds.right)
  if (adjustment) rail.scrollBy({
    left: adjustment,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  })
}
watch(() => [props.activeKey, props.providers], revealActiveProvider, { flush: 'post' })
onMounted(revealActiveProvider)

function select(provider: Provider | null) {
  expanded.value = false
  emit('select', provider)
}
function closeMenu() {
  expanded.value = false
  moreButtonRef.value?.focus()
}
</script>

<template>
  <div ref="rootRef" class="catalog-providers" @keydown.esc="closeMenu">
    <div class="catalog-provider-bar">
      <div ref="railRef" class="catalog-provider-rail" role="group" aria-label="Filter games by provider">
        <button type="button" :aria-pressed="activeKey === 'ALL'" @click="select(null)"><span>All Providers</span></button>
        <button v-for="provider in providers" :key="provider.key" type="button" :aria-pressed="activeKey === provider.key" @click="select(provider)"><span>{{ provider.name }}</span></button>
      </div>
      <button
        ref="moreButtonRef"
        type="button"
        class="catalog-provider-more"
        aria-label="More providers"
        :aria-expanded="expanded"
        aria-controls="catalog-provider-menu"
        @click="expanded = !expanded"
      ><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg></button>
    </div>
    <div v-if="expanded" id="catalog-provider-menu" class="catalog-provider-menu" role="group" aria-label="All game providers">
      <div class="catalog-provider-menu__heading"><img src="/images/games/categories/providers-active.webp" alt=""><span>Providers</span></div>
      <button type="button" :aria-pressed="activeKey === 'ALL'" @click="select(null)">All Providers</button>
      <button v-for="provider in providers" :key="provider.key" type="button" :aria-pressed="activeKey === provider.key" @click="select(provider)">{{ provider.name }}</button>
    </div>
  </div>
</template>

<style scoped>
.catalog-providers { --provider-height: 32px; position: relative; min-width: 0; }
.catalog-provider-bar { display: flex; height: var(--provider-height); overflow: hidden; border: 1px solid #232152; border-radius: 24px; background: #151538; }
.catalog-provider-rail { display: flex; flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; }
.catalog-provider-rail::-webkit-scrollbar { display: none; }
.catalog-provider-rail > button {
  display: grid;
  place-items: center;
  flex: 1 0 70px;
  min-width: 0;
  height: 100%;
  padding: 0 7px;
  border: 0;
  background: none;
  color: #939cc9;
  font: 400 13px var(--font-body);
  white-space: nowrap;
}
.catalog-provider-rail > button:first-child { flex-basis: 94px; }
.catalog-provider-rail > button span { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.catalog-provider-rail > button[aria-pressed='true'] {
  border-image: var(--pb-tab-auth-art) 0 64 fill / 0 calc(var(--provider-height) * .695652) / 0 stretch;
  color: #fff;
}
.catalog-provider-more { display: none; flex: 0 0 36px; place-items: center; border: 0; background: transparent; color: #939cc9; }
.catalog-provider-more svg { width: 22px; height: 22px; fill: currentColor; }
.catalog-provider-menu { position: absolute; z-index: 40; top: calc(100% + 8px); right: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; width: min(360px, 100%); max-height: min(50vh, 360px); overflow-y: auto; padding: 12px; border: 1px solid #56508c; border-radius: 14px; background: #161334; box-shadow: 0 12px 30px #0007; }
.catalog-provider-menu__heading { display: flex; grid-column: 1 / -1; align-items: center; gap: 6px; margin-bottom: 4px; color: #d3c3ff; font-size: 14px; }
.catalog-provider-menu__heading img { width: 26px; height: 26px; object-fit: contain; }
.catalog-provider-menu > button { min-height: 36px; padding: 5px 8px; border: 1px solid #38325d; border-radius: 8px; color: #a8afcf; font: 400 12px var(--font-body); overflow-wrap: anywhere; }
.catalog-provider-menu > button[aria-pressed='true'] { border-color: #ac72ee; background: #3b2371; color: #fff; }
.catalog-providers button:focus-visible { outline: 2px solid #d7c1ff; outline-offset: -3px; }
@media (hover: hover) { .catalog-providers button:not([aria-pressed='true']):hover { color: #fff; } }
@media (max-width: 1000px) {
  .catalog-providers { --provider-height: clamp(34px, 8.2vw, 42px); }
  .catalog-provider-bar { border-width: 2px; }
  .catalog-provider-rail > button, .catalog-provider-rail > button:first-child { flex: 0 0 20%; padding: 0 6px; font-size: clamp(10px, 2.7vw, 14px); }
  .catalog-provider-more { display: grid; }
}
</style>
