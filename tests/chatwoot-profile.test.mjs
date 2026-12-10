import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../server/api/chatwoot/profile.get.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText

function setup({ authorization = 'Bearer test', data, code = 0, environment = 'prod' } = {}) {
  const calls = []
  const context = {
    exports: {},
    require: () => ({ createHmac }),
    defineEventHandler: handler => handler,
    setHeader: () => {},
    getHeader: () => authorization,
    getRequestURL: () => new URL('https://very777.com/api/chatwoot/profile'),
    createError: options => Object.assign(new Error(options.statusMessage), options),
    useRuntimeConfig: () => ({ chatwootEnvironment: environment, chatwootBrand: 'very777', chatwootHmacToken: 'test-secret', public: { apiBaseUrl: '/' } }),
    $fetch: async (...args) => { calls.push(args); return { code, data } },
  }
  vm.runInNewContext(compiled, context)
  return { run: () => context.exports.default({}), calls }
}

test('rejects anonymous requests without fetching player data', async () => {
  const subject = setup({ authorization: '' })
  await assert.rejects(subject.run(), { statusCode: 401 })
  assert.equal(subject.calls.length, 0)
})

test('uses authenticated player ID, sibling wallet and server-only HMAC', async () => {
  const subject = setup({ data: { info: { id: 123 }, wallet: { purchase_count: 2, total_purchase_amount: 12345, pending_redeem_amount: 500 } } })
  const profile = await subject.run()
  assert.equal(profile.identifier, 'very777:123')
  assert.equal(profile.identifierHash, createHmac('sha256', 'test-secret').update('very777:123').digest('hex'))
  assert.equal(profile.customAttributes.deposit_total, 123.45)
  assert.equal(profile.customAttributes.pending_withdraw_total, 5)
  assert.equal(profile.customAttributes.deposit_count, 2)
  assert.equal(JSON.stringify(profile).includes('test-secret'), false)
  assert.equal(new Headers(subject.calls[0][1].headers).get('authorization'), 'Bearer test')
})

test('keeps test contacts isolated and rejects failed authentication', async () => {
  const profile = await setup({ environment: 'dev', data: { id: 123 } }).run()
  assert.equal(profile.identifier, 'dev-very777:123')
  await assert.rejects(setup({ code: 2001 }).run(), { statusCode: 401 })
  await assert.rejects(setup({ data: {} }).run(), { statusCode: 502 })
})
