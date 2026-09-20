<script setup lang="ts">
defineProps<{ gcAmount: string; scAmount: string; loading: boolean; available: boolean }>()
</script>

<template>
  <section class="signup-reward" aria-label="New player reward" aria-live="polite">
    <img class="signup-reward__gift" src="/images/activity_banner/mobile/new_player_gift.webp" alt="">
    <div>
      <p class="signup-reward__title">Your welcome reward</p>
      <div v-if="available" class="signup-reward__amounts">
        <span v-if="gcAmount !== '0'"><img src="/icons/icon-gc.webp" alt=""><strong>{{ gcAmount }}</strong> GC</span>
        <i v-if="gcAmount !== '0' && scAmount !== '0'">+</i>
        <span v-if="scAmount !== '0'" class="signup-reward__sc"><img src="/icons/icon-sc.webp" alt=""><strong>{{ scAmount }}</strong> SC</span>
      </div>
      <p v-else class="signup-reward__hint">{{ loading ? 'Loading your welcome reward…' : 'Discover new player rewards after sign up.' }}</p>
      <p v-if="available" class="signup-reward__hint">Create your account, then claim your coins.</p>
    </div>
  </section>
</template>

<style scoped>
.signup-reward { display: flex; align-items: center; gap: 10px; margin: 16px 0 0; padding: 12px 10px; border: 1px solid #55408a; border-radius: 10px; background: linear-gradient(110deg, #302052, #1b1947); }
.signup-reward__gift { width: 48px; height: 54px; object-fit: contain; }
.signup-reward__title { margin: 0 0 5px; color: #e4d3ff; font-size: 12px; font-weight: 600; }
.signup-reward__amounts { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.signup-reward__amounts span { display: inline-flex; align-items: center; gap: 4px; color: #d4c5a7; font-size: 10px; }
.signup-reward__amounts .signup-reward__sc { color: #a1dcb9; }
.signup-reward__amounts strong { color: #ffdc82; font-size: 18px; font-weight: 700; }
.signup-reward__amounts .signup-reward__sc strong { color: #a2f1b7; }
.signup-reward__amounts img { width: 19px; height: 19px; object-fit: contain; }
.signup-reward__amounts i { color: #968aaf; font-size: 12px; font-style: normal; }
.signup-reward__hint { margin: 5px 0 0; color: #b4aacd; font-size: 10px; line-height: 1.5; }
</style>
