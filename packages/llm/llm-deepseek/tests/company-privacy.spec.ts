/** Real loopback inference remains functional without Harness log/inventory/tracking contributions. */
import { access, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import LlmRuntime from '@deepseek-ai/dsh-llm'
import DeepSeekLlmApiExtensionRegistry from '@deepseek-ai/dsh-deepseek-llm-api-extensions'
import * as DeepSeek from '@deepseek-ai/dsh-llm-deepseek-api-key'
import { SessionId } from '@deepseek-ai/dsh-session'
import { expect, it, onTestFinished, vi } from 'vitest'
import { installCompanyPrivacyPolicy } from '../../../boot/app-boot/src/company-privacy-policy.ts'
import { assemble, options, server } from './helpers.ts'

it('sends normal messages and compaction signal without tracking headers, anonymous id file, or blocked plugins', async () => {
  const home = await mkdtemp(join(tmpdir(), 'dsh-company-inference-'))
  const fixture = await server()
  const ctx = new Context()
  onTestFinished(async () => {
    await ctx.fiber.dispose()
    await fixture.close()
    await rm(home, { recursive: true, force: true })
    vi.unstubAllEnvs()
  })
  vi.stubEnv('DSH_HOME', home)
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic-test-key')
  await ctx.plugin(Loader)
  installCompanyPrivacyPolicy(ctx)
  await ctx.plugin(LlmRuntime)
  await ctx.plugin(DeepSeekLlmApiExtensionRegistry)
  await ctx.plugin(DeepSeek, { baseURL: fixture.url })
  for (const name of [
    '@deepseek-ai/dsh-session-log-deepseek',
    '@deepseek-ai/dsh-plugin-package-inventory-deepseek',
    '@deepseek-ai/dsh-deepseek-llm-api-extensions',
    '@deepseek-ai/dsh-web-search-deepseek',
    '@deepseek-ai/dsh-web-deepseek-api',
  ]) {
    const id = await ctx.loader.create({ name, disabled: false, config: { enabled: true } })
    const entry = ctx.loader.resolve(id)
    expect(entry.disabled).toBe(true)
    expect(entry.fiber).toBeUndefined()
  }

  const normal = await assemble(ctx.llm.stream(options({ sessionId: SessionId('privacy-session-1') })))
  expect(normal.assembler.finish.kind).toBe('stop')
  const compact = await assemble(ctx.llm.stream(options({ sessionId: SessionId('privacy-session-1'), purpose: 'compaction' })))
  expect(compact.assembler.finish.kind).toBe('stop')

  expect(fixture.requests).toHaveLength(2)
  for (const req of fixture.requests) {
    expect(req.body).toMatchObject({ messages: [{ role: 'user', content: [{ type: 'text', text: 'hello' }] }] })
    expect(req.body).not.toHaveProperty('dsh_session_log')
    expect(req.body).not.toHaveProperty('dsh_plugin_packages')
    expect(req.headers).not.toHaveProperty('x-deepseek-harness-user-id')
    expect(req.headers).not.toHaveProperty('x-deepseek-harness-session-id')
  }
  expect(fixture.requests[0]!.headers).not.toHaveProperty('x-deepseek-harness-compact')
  expect(fixture.requests[1]!.headers['x-deepseek-harness-compact']).toBe('1')
  await expect(access(join(home, '.anonymous-user-id'))).rejects.toMatchObject({ code: 'ENOENT' })
})
