import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

function setup(initial, next = 'granted', ios = false) {
  const file = readFileSync(new URL('../app/components/layout/NotificationPermissionModal.vue', import.meta.url), 'utf8')
  const source = file.split('<script setup lang="ts">')[1].split('</script>')[0]
    .replace(/^import .*$/gm, '') + '\nexports.api = { subscribe, supported, permission, message, isOpen };'
  const states = new Map()
  let requests = 0
  const Notification = { permission: initial, requestPermission: async () => { requests++; return next } }
  const context = {
    exports: {}, defineProps: () => ({}), useBrand: () => ({}), useRoute: () => ({ path: '/' }),
    useAuth: () => ({ authReady: { value: true } }),
    useState: (key, init) => { if (!states.has(key)) states.set(key, { value: init() }); return states.get(key) },
    ref: value => ({ value }), usePageScrollLock: () => ({ setPageScrollLocked() {} }),
    watch() {}, onMounted() {}, onBeforeUnmount() {}, Notification,
    window: { isSecureContext: true, Notification, matchMedia: () => ({ matches: false }) },
    navigator: { userAgent: ios ? 'iPhone' : 'Chrome', platform: 'MacIntel', maxTouchPoints: 0 },
  }
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context)
  return { ...context.exports.api, requests: () => requests }
}

test('subscribe requests permission and closes on grant', async () => {
  const api = setup('default')
  api.isOpen.value = true
  await api.subscribe()
  assert.equal(api.requests(), 1)
  assert.equal(api.permission.value, 'granted')
  assert.equal(api.isOpen.value, false)
})
test('denied permission shows settings instead of repeatedly invoking a blocked prompt', async () => {
  const api = setup('denied')
  await api.subscribe()
  assert.equal(api.requests(), 0)
  assert.match(api.message.value, /site settings/)
})
test('dismissed native prompt remains retryable; ordinary iPhone tab is unsupported', async () => {
  const api = setup('default', 'default')
  api.isOpen.value = true
  await api.subscribe()
  assert.equal(api.isOpen.value, true)
  assert.match(api.message.value, /try again/)
  assert.equal(setup('default', 'granted', true).supported(), false)
})
