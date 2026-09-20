<script setup lang="ts">
import { DEFAULT_VIP_TIER_LIST } from '~/config/vip'

const brand = useBrand()
useHead({ title: `VIP | ${brand.name}` })
const { authUserKey } = useAuth()
const { playerVip, playerVipPending, playerVipUserKey, refreshPlayerVip } = usePlayerHall()
const { remoteConfig, refreshRemoteConfig } = useRemoteConfig()
const mounted = ref(false)
const loadError = ref(false)
const tiers = computed(() => mounted.value && remoteConfig.value.vipTierList.length ? remoteConfig.value.vipTierList : DEFAULT_VIP_TIER_LIST)
const hasPlayerVip = computed(() => mounted.value && Boolean(authUserKey.value) && playerVipUserKey.value === authUserKey.value && typeof playerVip.value?.lv === 'number')
const currentLevel = computed(() => hasPlayerVip.value ? playerVip.value?.lv ?? 0 : 0)
const currentPoints = computed(() => hasPlayerVip.value ? playerVip.value?.currentExp ?? 0 : 0)

async function loadVip() {
  if (!authUserKey.value) return
  loadError.value = false
  try {
    await refreshPlayerVip({ userKey: authUserKey.value, force: true })
  } catch { loadError.value = true }
}
watch(authUserKey, () => { if (mounted.value) void loadVip() })
onMounted(() => {
  mounted.value = true
  void refreshRemoteConfig()
  void loadVip()
})
</script>

<template>
  <div class="vip-page">
    <VipOverview :tiers="tiers" :current-level="currentLevel" :points="currentPoints" :loading="!mounted || (playerVipPending && !hasPlayerVip)" />
    <p v-if="loadError" class="vip-page__error" role="status">Your VIP progress could not be loaded. <button type="button" @click="loadVip">Try again</button></p>
  </div>
</template>

<style scoped>
.vip-page { width: 82%; min-width: min(100%, 960px); max-width: 1180px; min-height: calc(100dvh - 60px); margin: 0 auto; padding: 24px 28px 64px; }
.vip-page__error { margin: 18px 0 0; color: #b9a6d0; font-size: 13px; }
.vip-page__error button { color: #d9b0ff; text-decoration: underline; }
@media (max-width: 1000px) { .vip-page { width: 100%; min-width: 0; max-width: 580px; padding: 16px 0 40px; } }
</style>
