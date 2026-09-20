<script setup lang="ts">
import { DialogRoot, DialogPortal, DialogContent, DialogTitle, DialogDescription } from 'radix-vue'

const props = defineProps<{ blocked?: boolean }>()
const brand = useBrand()
const route = useRoute()
const { authReady } = useAuth()
const isOpen = useState('notification-permission-modal-open', () => false)
// In-memory only: a full page refresh always checks permission again.
const prompted = useState('notification-permission-shown-this-load', () => false)
const permission = ref<NotificationPermission>('default')
const pending = ref(false)
const message = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
let mounted = false

function supported() {
  if (!window.isSecureContext || !('Notification' in window) || typeof Notification.requestPermission !== 'function') return false
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return !ios || window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

function dismissPrompt() {
  prompted.value = true
  isOpen.value = false
}

function hasVisibleDialog() {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"], [aria-modal="true"]'))
    .some(element => !element.classList.contains('notification-modal')
      && element.getClientRects().length > 0
      && getComputedStyle(element).visibility !== 'hidden'
      && getComputedStyle(element).display !== 'none')
}

function checkPermission() {
  timer = undefined
  if (!mounted || !supported()) return
  permission.value = Notification.permission
  if (permission.value === 'granted') { isOpen.value = false; return }
  if (prompted.value || isOpen.value) return
  if (document.hidden || route.path !== '/') return
  if (!authReady.value || props.blocked || document.body.style.position === 'fixed'
    || hasVisibleDialog()) {
    timer = setTimeout(checkPermission, 1500)
    return
  }
  prompted.value = true
  isOpen.value = true
}

function scheduleCheck() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(checkPermission, 1500)
}

async function subscribe() {
  if (pending.value) return
  message.value = ''
  if (Notification.permission === 'denied') {
    permission.value = 'denied'
    message.value = 'Notifications are blocked. Open your browser\'s site settings, allow notifications, then return here.'
    return
  }
  pending.value = true
  try {
    // Keep the native permission request directly inside the user's click gesture.
    permission.value = await Notification.requestPermission()
    if (permission.value === 'granted') isOpen.value = false
    else if (permission.value === 'denied') message.value = 'Notifications are blocked. You can allow them in your browser\'s site settings.'
    else message.value = 'Permission was not granted. Tap SUBSCRIBE to try again.'
  } catch {
    message.value = 'Unable to request notification permission. Please check your browser settings.'
  } finally {
    pending.value = false
  }
}

watch(() => route.path, path => {
  if (path !== '/') isOpen.value = false
  if (mounted) scheduleCheck()
})
onMounted(() => {
  mounted = true
  scheduleCheck()
  window.addEventListener('focus', scheduleCheck)
  document.addEventListener('visibilitychange', scheduleCheck)
})
onBeforeUnmount(() => {
  mounted = false
  if (timer) clearTimeout(timer)
  isOpen.value = false
  window.removeEventListener('focus', scheduleCheck)
  document.removeEventListener('visibilitychange', scheduleCheck)
})
</script>

<template>
  <DialogRoot v-model:open="isOpen" :modal="false">
    <DialogPortal>
      <DialogContent class="notification-modal" @interact-outside.prevent @open-auto-focus.prevent @close-auto-focus.prevent @escape-key-down="dismissPrompt">
        <div class="notification-heading">
          <img :src="brand.assets.logoWordmark" :alt="brand.name" class="notification-logo" draggable="false">
          <DialogTitle class="notification-title">Stay in the loop</DialogTitle>
        </div>
        <DialogDescription class="notification-description">
          Get news, events and reward updates. Opt out anytime.
        </DialogDescription>
        <p v-if="permission === 'denied' && !message" class="notification-message" role="status">Notifications are currently blocked. Allow them in your browser's site settings.</p>
        <p v-if="message" class="notification-message" role="status">{{ message }}</p>
        <div class="notification-actions">
          <button type="button" class="notification-later" @click="dismissPrompt">Maybe later</button>
          <button type="button" class="notification-subscribe" :disabled="pending" @click="subscribe">
            {{ pending ? 'REQUESTING...' : permission === 'denied' ? 'CHECK PERMISSION' : 'SUBSCRIBE' }}
          </button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style>
.notification-modal {
  box-sizing: border-box; position: fixed; z-index: 12001; top: max(16px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%);
  width: min(500px, calc(100vw - 24px)); max-height: calc(100vh - 40px); max-height: calc(100dvh - 40px);
  overflow-y: auto; padding: 18px 20px; border: 1px solid #e1e6ef; border-top: 3px solid #5476dc; border-radius: 8px;
  background: #fff; color: #1c2434; text-align: left; box-shadow: 0 12px 36px rgba(10, 22, 46, 0.2), 0 2px 6px rgba(10, 22, 46, 0.08);
}
.notification-modal[data-state="open"] { animation: notification-slide-in 300ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
.notification-modal[data-state="closed"] { animation: notification-slide-out 180ms ease-in both; }
@keyframes notification-slide-in {
  from { opacity: 0; transform: translate(-50%, calc(-100% - 24px)); }
  to { opacity: 1; transform: translate(-50%, 0); }
}
@keyframes notification-slide-out {
  from { opacity: 1; transform: translate(-50%, 0); }
  to { opacity: 0; transform: translate(-50%, calc(-100% - 24px)); }
}
@media (prefers-reduced-motion: reduce) {
  .notification-modal[data-state] { animation: none; }
}
.notification-heading { display: flex; align-items: center; gap: 14px; }
.notification-logo { width: 100px; height: 28px; object-fit: contain; flex-shrink: 0; }
.notification-title { margin: 0; font-size: 18px; line-height: 1.3; font-weight: 700; letter-spacing: 0; }
.notification-description { margin: 8px 0 0; font-size: 13px; line-height: 1.5; color: #647083; }
.notification-message { margin: 16px 0 0; font-size: 13px; line-height: 1.6; color: #955017; }
.notification-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 14px; }
.notification-actions button { min-height: 38px; padding: 8px 18px; font-size: 12px; font-weight: 600; line-height: 1.4; border-radius: 6px; cursor: pointer; }
.notification-later { border: 1px solid #e8ecf2; background: #f5f7fa; color: #647083; }
.notification-subscribe { border: 1px solid #3561d3; color: #fff; background: #3561d3; box-shadow: 0 3px 8px rgba(53, 97, 211, 0.15); }
.notification-subscribe:disabled { opacity: 0.65; cursor: wait; }
.notification-actions button:focus-visible { outline: 2px solid #3561d3; outline-offset: 3px; }
@media (hover: hover) {
  .notification-subscribe:hover:not(:disabled) { background: #2a51b9; }
  .notification-later:hover { background: #f5f7fa; color: #27364e; }
}
@media (max-width: 560px) {
  .notification-modal { padding: 14px 16px; top: max(10px, env(safe-area-inset-top)); }
  .notification-title { font-size: 16px; }
  .notification-heading { gap: 12px; }
  .notification-logo { width: 88px; height: 26px; }
  .notification-description { font-size: 12px; }
  .notification-actions { margin-top: 12px; gap: 10px; }
  .notification-actions button { flex: 1 1 auto; padding-inline: 12px; }
}
</style>
