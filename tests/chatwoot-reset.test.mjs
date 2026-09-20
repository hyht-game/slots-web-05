import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

test('reset completes on trusted iframe loaded without another chatwoot:ready', async () => {
  const source = readFileSync(new URL('../app/plugins/chatwoot.client.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const listeners = new Map()
  const frame = { contentWindow: {} }
  const auth = { authReady: { value: true }, authUserKey: { value: 'A' }, authToken: { value: 'token' }, authTokenType: { value: 'Bearer' }, user: { value: { id: 'A' } }, ensureFreshAuthToken: async () => {} }
  let opens = 0
  let resets = 0
  const sdk = { hasLoaded: true, user: { name: 'A' }, identifier: 'A', toggle: state => { if (state === 'open') opens++ }, toggleBubbleVisibility() {}, reset() { resets++ }, setUser() {}, setCustomAttributes() {} }
  const win = {
    $chatwoot: sdk, location: { origin: 'http://localhost', protocol: 'http:' },
    setTimeout, clearTimeout,
    addEventListener(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn) },
    removeEventListener(name, fn) { listeners.get(name)?.delete(fn) },
  }
  const emit = (name, event) => { for (const fn of [...(listeners.get(name) || [])]) fn(event) }
  const context = {
    exports: {}, require: () => ({ PAYMENT_RETURN_PLAYER_DATA_REFRESH_EVENT: 'payment' }),
    URL, console, window: win, document: { hidden: false, getElementById: () => frame, addEventListener() {} },
    CustomEvent: class {}, defineNuxtPlugin: fn => fn,
    useRuntimeConfig: () => ({ public: { chatwootBaseUrl: 'https://chat.example.com', chatwootWebsiteToken: 'test' } }),
    useAuth: () => auth, useState: () => ({ value: 0 }), useRoute: () => ({ path: '/' }),
    usePayoutOrderList: () => ({ payoutOrders: { value: [] } }), watch() {},
    $fetch: async () => ({ identifier: auth.authUserKey.value, identifierHash: 'test', name: 'Player', customAttributes: {} }),
  }
  vm.runInNewContext(code, context)
  const api = context.exports.default().provide
  await api.openSupportChat()
  assert.equal(opens, 1)
  emit('very777:support-before-logout')
  assert.equal(resets, 1)
  assert.equal(sdk.user, undefined)
  assert.equal(sdk.identifier, undefined)
  auth.authUserKey.value = 'B'
  let completed = false
  const opening = api.openSupportChat().then(() => { completed = true })
  emit('message', { origin: 'https://wrong.example.com', source: frame.contentWindow, data: 'chatwoot-widget:{"event":"loaded"}' })
  await Promise.resolve()
  assert.equal(completed, false)
  emit('message', { origin: 'https://chat.example.com', source: frame.contentWindow, data: 'chatwoot-widget:{"event":"loaded"}' })
  await opening
  assert.equal(opens, 2)
  assert.equal(listeners.get('message').size, 0)
})
