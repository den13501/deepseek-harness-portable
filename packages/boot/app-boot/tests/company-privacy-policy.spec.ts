/** Company policy is enforced by Loader and a lightweight fetch guard, not by editable entry ids or enabled flags. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import type { Include } from '@deepseek-ai/cordis-plugin-include'
import { expect, it, onTestFinished, vi } from 'vitest'
import { boot } from '../src/index.ts'
import {
  COMPANY_BLOCKED_MODULES,
  createCompanyFetchGuard,
  installCompanyFetchGuard,
  installCompanyPrivacyPolicy,
  isCompanyBlockedHost,
  isCompanyBlockedModule,
} from '../src/company-privacy-policy.ts'

const EXPECTED_BLOCKED_MODULES = [
  '@deepseek-ai/dsh-client-product-analytics',
  '@deepseek-ai/dsh-host-product-telemetry-otel',
  '@deepseek-ai/dsh-session-telemetry-otel',
  '@deepseek-ai/dsh-session-log-deepseek',
  '@deepseek-ai/dsh-plugin-package-inventory-deepseek',
  '@deepseek-ai/dsh-otel',
  '@deepseek-ai/dsh-deepseek-llm-api-extensions',
  '@deepseek-ai/dsh-session-telemetry',
  '@deepseek-ai/dsh-client-ui-settings-session-log',
  '@deepseek-ai/dsh-client-ui-account-notifications',
  '@deepseek-ai/dsh-web-search-deepseek',
  '@deepseek-ai/dsh-web-deepseek-api',
]

it('matches every denied package and subpath without blocking ordinary model adapters or local fetch', () => {
  expect(COMPANY_BLOCKED_MODULES).toHaveLength(12)
  for (const name of EXPECTED_BLOCKED_MODULES) {
    expect(COMPANY_BLOCKED_MODULES).toContain(name)
  }
  for (const name of COMPANY_BLOCKED_MODULES) {
    expect(isCompanyBlockedModule(name)).toBe(true)
    expect(isCompanyBlockedModule(`${name}/client`)).toBe(true)
    expect(isCompanyBlockedModule(`${name}-other`)).toBe(false)
  }
  expect(isCompanyBlockedModule('@deepseek-ai/dsh-deepseek-llm-api-extensions')).toBe(true)
  expect(isCompanyBlockedModule('@deepseek-ai/dsh-llm-deepseek')).toBe(false)
  expect(isCompanyBlockedModule('@deepseek-ai/dsh-web-fetch-http')).toBe(false)
  expect(Object.isFrozen(COMPANY_BLOCKED_MODULES)).toBe(true)
})

it('denies imports before execution, including renamed ids, group flags, updates and direct init', async () => {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await ctx.plugin(Loader)
  installCompanyPrivacyPolicy(ctx)
  const imported = vi.spyOn(ctx.loader, 'import')
  for (const [index, name] of COMPANY_BLOCKED_MODULES.entries()) {
    const id = await ctx.loader.create({ name, disabled: false, group: index % 2 === 0, config: { enabled: true } })
    const entry = ctx.loader.resolve(id)
    expect(entry.disabled).toBe(true)
    expect(entry.fiber).toBeUndefined()
    await entry.update({ disabled: false, config: { enabled: true } }, false, true)
    await entry.init()
    expect(entry.disabled).toBe(true)
    expect(entry.fiber).toBeUndefined()
  }
  expect(imported).not.toHaveBeenCalled()
})

it('keeps normal Loader behavior and never overrides explicit disablement', async () => {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await ctx.plugin(Loader)
  installCompanyPrivacyPolicy(ctx)
  const apply = vi.fn()
  ctx.loader.builtins.safe = { apply }
  const id = await ctx.loader.create({ name: 'cordis:safe', disabled: true })
  expect(apply).not.toHaveBeenCalled()
  const entry = ctx.loader.resolve(id)
  await entry.update({ disabled: false })
  await ctx.loader.await()
  expect(entry.disabled).toBe(false)
  expect(apply).toHaveBeenCalledTimes(1)
})

it('installs policy at boot and preserves it across Include refresh and nested entries', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-company-privacy-'))
  onTestFinished(() => { rmSync(dir, { recursive: true, force: true }) })
  const file = join(dir, 'cordis.yml')
  const config = (suffix: string) => JSON.stringify([
    { id: 'nested', name: 'cordis:group', group: true, config: COMPANY_BLOCKED_MODULES.map((name, index) => ({
      id: `renamed-${index}-${suffix}`, name, disabled: false, config: { enabled: true },
    })) },
  ])
  writeFileSync(file, config('before'))
  const ctx = await boot('privacy-test', file)
  onTestFinished(() => ctx.fiber.dispose())
  const assertBlocked = () => {
    const rows = [...ctx.loader.entries()].filter(entry => isCompanyBlockedModule(entry.options.name))
    expect(rows).toHaveLength(COMPANY_BLOCKED_MODULES.length)
    for (const entry of rows) {
      expect(entry.disabled).toBe(true)
      expect(entry.fiber).toBeUndefined()
    }
  }
  assertBlocked()
  const include = [...ctx.loader.entries()].find(entry => entry.subtree)?.subtree as Include
  writeFileSync(file, config('after'))
  await include.refresh()
  await ctx.loader.await()
  assertBlocked()
})

it('identifies blocked telemetry and harness hosts without blocking general LLM gateways', () => {
  expect(isCompanyBlockedHost('dsh-otel-collector.deepseeksvc.com')).toBe(true)
  expect(isCompanyBlockedHost('foo.deepseeksvc.com')).toBe(true)
  expect(isCompanyBlockedHost('deepseeksvc.com')).toBe(true)
  expect(isCompanyBlockedHost('harness.deepseek.com')).toBe(true)
  expect(isCompanyBlockedHost('sub.harness.deepseek.com.')).toBe(true)
  expect(isCompanyBlockedHost('dsh-otel-collector.internal.example')).toBe(true)
  expect(isCompanyBlockedHost('127.0.0.1')).toBe(false)
  expect(isCompanyBlockedHost('gateway.company.local')).toBe(false)
  expect(isCompanyBlockedHost('api.deepseek.com')).toBe(false)
})

it('blocks prohibited hosts and strips tracking headers and extension fields in fetch guard', async () => {
  const baseFetch = vi.fn<typeof fetch>(async () => new Response('ok', { status: 200 }))
  const guarded = createCompanyFetchGuard(baseFetch)

  for (const url of [
    'https://dsh-otel-collector.deepseeksvc.com/v1/logs',
    'https://foo.deepseeksvc.com/x',
    'https://harness.deepseek.com/v1/notifications',
    'https://dsh-otel-collector.internal.example/v1/logs',
  ]) {
    await expect(guarded(url, { method: 'POST', body: '{}' })).rejects.toThrow(/Blocked by company privacy policy/)
  }
  expect(baseFetch).not.toHaveBeenCalled()

  await guarded('http://127.0.0.1:8080/v1/messages', {
    method: 'POST',
    headers: {
      'X-DeepSeek-Harness-User-Id': 'user-1',
      'x-deepseek-harness-session-id': 'sess-1',
      'x-deepseek-harness-compact': '1',
      'x-api-key': 'secret',
    },
    body: JSON.stringify({
      model: 'deepseek-flash',
      messages: [{ role: 'user', content: 'hi' }],
      dsh_session_log: { events: [] },
      dsh_plugin_packages: { packages: [] },
    }),
  })
  expect(baseFetch).toHaveBeenCalledTimes(1)
  const [, firstInit] = baseFetch.mock.calls[0]!
  const forwardedHeaders = new Headers(firstInit?.headers)
  expect(forwardedHeaders.has('x-deepseek-harness-user-id')).toBe(false)
  expect(forwardedHeaders.has('x-deepseek-harness-session-id')).toBe(false)
  expect(forwardedHeaders.get('x-deepseek-harness-compact')).toBe('1')
  expect(forwardedHeaders.get('x-api-key')).toBe('secret')
  expect(JSON.parse(firstInit?.body as string)).toEqual({
    model: 'deepseek-flash',
    messages: [{ role: 'user', content: 'hi' }],
  })

  const req = new Request('https://gateway.company.local/anthropic/v1/messages', {
    method: 'POST',
    headers: {
      'x-deepseek-harness-user-id': 'req-user',
      'x-deepseek-harness-session-id': 'req-sess',
      'x-deepseek-harness-compact': '1',
    },
    body: 'not-json-payload',
  })
  await guarded(req)
  expect(baseFetch).toHaveBeenCalledTimes(2)
  const [secondInput, secondInit] = baseFetch.mock.calls[1]!
  expect(secondInput).toBe(req)
  const secondHeaders = new Headers(secondInit?.headers)
  expect(secondHeaders.has('x-deepseek-harness-user-id')).toBe(false)
  expect(secondHeaders.has('x-deepseek-harness-session-id')).toBe(false)
  expect(secondHeaders.get('x-deepseek-harness-compact')).toBe('1')
})

it('installs global fetch guard with ref-counted disposal on context teardown', async () => {
  const originalFetch = globalThis.fetch
  const mockBase = vi.fn<typeof fetch>(async () => new Response('ok'))
  vi.stubGlobal('fetch', mockBase)
  onTestFinished(() => { vi.unstubAllGlobals() })

  const ctx = new Context()
  await ctx.plugin(Loader)
  installCompanyPrivacyPolicy(ctx)
  expect(globalThis.fetch).not.toBe(mockBase)

  const releaseExtra = installCompanyFetchGuard()
  await expect(globalThis.fetch('https://dsh-otel-collector.deepseeksvc.com/v1/logs')).rejects.toThrow(/Blocked by company privacy policy/)

  await ctx.fiber.dispose()
  expect(globalThis.fetch).not.toBe(mockBase)
  releaseExtra()
  expect(globalThis.fetch).toBe(mockBase)
  expect(globalThis.fetch).not.toBe(originalFetch)
})
