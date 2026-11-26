import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readAsar, verifyArtifact } from './package.mjs'

const modules = [
  'client-product-analytics',
  'host-product-telemetry-otel',
  'session-telemetry-otel',
  'session-log-deepseek',
  'plugin-package-inventory-deepseek',
  'otel',
  'deepseek-llm-api-extensions',
  'session-telemetry',
  'client-ui-settings-session-log',
  'client-ui-account-notifications',
  'web-search-deepseek',
  'web-deepseek-api',
]
function fixture(directory, manifest, code, adapterCode = `'x-deepseek-harness-compact'`) {
  const contents = [Buffer.from(JSON.stringify(manifest)), Buffer.from(code), Buffer.from(adapterCode)]
  const offset1 = contents[0].length
  const offset2 = offset1 + contents[1].length
  const header = Buffer.from(JSON.stringify({ files: {
    'package.json': { size: contents[0].length, offset: '0' },
    'main.js': { size: contents[1].length, offset: String(offset1) },
    dsh: { files: { node_modules: { files: { '@deepseek-ai': { files: { 'dsh-llm-deepseek': { files: { lib: { files: {
      'index.js': { size: contents[2].length, offset: String(offset2) },
    } } } } } } } } } },
  } }))
  const headerSize = 8 + Math.ceil(header.length / 4) * 4
  const prefix = Buffer.alloc(8 + headerSize)
  prefix.writeUInt32LE(4, 0)
  prefix.writeUInt32LE(headerSize, 4)
  prefix.writeUInt32LE(headerSize - 4, 8)
  prefix.writeUInt32LE(header.length, 12)
  header.copy(prefix, 16)
  mkdirSync(join(directory, 'resources'), { recursive: true })
  writeFileSync(join(directory, 'resources/app.asar'), Buffer.concat([prefix, ...contents]))
}
test('artifact checks reject update settings, missing hooks, and adapter tracking identifiers', () => {
  const directory = mkdtempSync(join(tmpdir(), 'portable-policy-'))
  const code = modules.map(m => '@deepseek-ai/dsh-' + m).join('\n')
    + '\nloader/entry-disabled\ninstallCompanyPrivacyPolicy\ninstallCompanyFetchGuard\ndeepseeksvc.com\nharness.deepseek.com'
  try {
    fixture(directory, { version: 'test', dshOfflineMode: true }, code)
    assert.equal(readAsar(join(directory, 'resources/app.asar')).length, 3)
    assert.ok(Object.values(verifyArtifact(directory).checks).every(Boolean))
    fixture(directory, { dshOfflineMode: false }, code)
    assert.throws(() => verifyArtifact(directory), /Artifact checks failed/)
    fixture(directory, { dshOfflineMode: true, dshMandatoryUpdatePolicy: {} }, code)
    assert.throws(() => verifyArtifact(directory), /Artifact checks failed/)
    fixture(directory, { dshOfflineMode: true }, code.replace('installCompanyPrivacyPolicy', ''))
    assert.throws(() => verifyArtifact(directory), /Artifact checks failed/)
    fixture(directory, { dshOfflineMode: true }, code.replace('installCompanyFetchGuard', ''))
    assert.throws(() => verifyArtifact(directory), /Artifact checks failed/)
    fixture(directory, { dshOfflineMode: true }, code.replace('@deepseek-ai/dsh-web-search-deepseek', ''))
    assert.throws(() => verifyArtifact(directory), /Artifact checks failed/)
    fixture(directory, { dshOfflineMode: true }, code, 'x-deepseek-harness-compact\nx-deepseek-harness-user-id')
    assert.throws(() => verifyArtifact(directory), /Artifact checks failed/)
    fixture(directory, { dshOfflineMode: true }, code, 'x-deepseek-harness-compact\nx-deepseek-harness-session-id')
    assert.throws(() => verifyArtifact(directory), /Artifact checks failed/)
    fixture(directory, { dshOfflineMode: true }, code, 'x-deepseek-harness-compact\ngetOrCreateAnonymousUserId')
    assert.throws(() => verifyArtifact(directory), /Artifact checks failed/)
    fixture(directory, { dshOfflineMode: true }, code)
    writeFileSync(join(directory, 'resources/app-update.yml'), 'test')
    assert.throws(() => verifyArtifact(directory), /Artifact checks failed/)
    writeFileSync(join(directory, 'resources/app.asar'), Buffer.alloc(16, 255))
    assert.throws(() => readAsar(join(directory, 'resources/app.asar')), /Invalid ASAR header/)
  } finally { rmSync(directory, { recursive: true, force: true }) }
})
