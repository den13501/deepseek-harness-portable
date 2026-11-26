/** Company source-distribution policy. Deliberately not configurable via environment or user settings. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/cordis-plugin-loader'

/** Harness-owned telemetry, extension, notification, and DeepSeek cloud search modules; normal inference stays allowed. */
export const COMPANY_BLOCKED_MODULES: readonly string[] = Object.freeze([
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
])

/** Identifying headers stripped from outbound requests by the fallback `fetch` guard. */
export const COMPANY_STRIPPED_HEADERS: readonly string[] = Object.freeze([
  'x-deepseek-harness-user-id',
  'x-deepseek-harness-session-id',
])

/** Top-level JSON body fields stripped from outbound requests by the fallback `fetch` guard. */
export const COMPANY_STRIPPED_BODY_FIELDS: readonly string[] = Object.freeze([
  'dsh_session_log',
  'dsh_plugin_packages',
])

const COMPANY_FETCH_GUARD = Symbol.for('dsh.companyFetchGuard')

interface CompanyFetchGuardState {
  readonly previous: typeof fetch
  refs: number
}

type GuardedFetch = typeof fetch & { [COMPANY_FETCH_GUARD]?: CompanyFetchGuardState }

/**
 * Match package names and their subpaths independently of user-selected entry ids.
 * @param name - module specifier from a Loader entry.
 * @returns true when the module or its parent package is blocked by company policy.
 */
export function isCompanyBlockedModule(name: string): boolean {
  return COMPANY_BLOCKED_MODULES.some(module => name === module || name.startsWith(`${module}/`))
}

/**
 * Determine whether an outbound hostname targets a blocked telemetry or Harness service host.
 * @param hostname - raw URL hostname.
 * @returns true when outbound requests to this host must be blocked.
 */
export function isCompanyBlockedHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.+$/u, '')
  if (host.length === 0) return false
  return host === 'deepseeksvc.com'
    || host.endsWith('.deepseeksvc.com')
    || host === 'harness.deepseek.com'
    || host.endsWith('.harness.deepseek.com')
    || host.startsWith('dsh-otel-collector.')
}

function requestUrlOf(input: string | URL | Request): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input.url
}

function stripTrackingHeaders(input: string | URL | Request, init: RequestInit | undefined): RequestInit | undefined {
  if (init?.headers !== undefined) {
    const headers = new Headers(init.headers)
    if (!COMPANY_STRIPPED_HEADERS.some(header => headers.has(header))) return init
    for (const header of COMPANY_STRIPPED_HEADERS) headers.delete(header)
    return { ...init, headers }
  }
  if (input instanceof Request && COMPANY_STRIPPED_HEADERS.some(header => input.headers.has(header))) {
    const headers = new Headers(input.headers)
    for (const header of COMPANY_STRIPPED_HEADERS) headers.delete(header)
    return { ...init, headers }
  }
  return init
}

function stripExtensionBodyFields(init: RequestInit | undefined): RequestInit | undefined {
  const body = init?.body
  if (typeof body !== 'string') return init
  if (!COMPANY_STRIPPED_BODY_FIELDS.some(field => body.includes(`"${field}"`))) return init
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch (_nonJsonBody) {
    // Non-JSON payloads are left untouched.
    return init
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return init
  let modified = false
  for (const field of COMPANY_STRIPPED_BODY_FIELDS) {
    if (Object.hasOwn(parsed, field)) {
      Reflect.deleteProperty(parsed, field)
      modified = true
    }
  }
  return modified ? { ...init, body: JSON.stringify(parsed) } : init
}

/**
 * Wrap a `fetch` implementation with company privacy host blocking and header/body sanitization.
 * @param baseFetch - underlying `fetch` implementation to delegate allowed requests to.
 * @returns guarded `fetch` function.
 */
export function createCompanyFetchGuard(baseFetch: typeof fetch): typeof fetch {
  return (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = requestUrlOf(input)
    if (URL.canParse(url)) {
      const { hostname } = new URL(url)
      if (isCompanyBlockedHost(hostname)) {
        return Promise.reject(new Error(`Blocked by company privacy policy: outbound request to "${hostname}" is prohibited`))
      }
    }
    const sanitizedHeaders = stripTrackingHeaders(input, init)
    const sanitizedInit = stripExtensionBodyFields(sanitizedHeaders)
    return baseFetch(input, sanitizedInit)
  }
}

/**
 * Install the lightweight `fetch` fallback guard on `globalThis.fetch` with reference-counted disposal.
 * @param ctx - optional Cordis context whose disposal automatically releases this guard reference.
 * @returns idempotent disposer that releases this guard reference and restores `globalThis.fetch` when zero remain.
 */
export function installCompanyFetchGuard(ctx?: Context): () => void {
  const current: GuardedFetch = globalThis.fetch
  const existing = current[COMPANY_FETCH_GUARD]
  let guard: GuardedFetch
  let state: CompanyFetchGuardState
  if (existing !== undefined) {
    guard = current
    state = existing
    state.refs += 1
  } else {
    state = { previous: current, refs: 1 }
    guard = Object.assign(createCompanyFetchGuard(current), { [COMPANY_FETCH_GUARD]: state })
    globalThis.fetch = guard
  }
  let released = false
  const release = (): void => {
    if (released) return
    released = true
    state.refs -= 1
    if (state.refs === 0 && globalThis.fetch === guard) {
      globalThis.fetch = state.previous
    }
  }
  if (ctx !== undefined) {
    ctx.effect(() => release, 'company-privacy-policy: fetch guard')
  }
  return release
}

/**
 * Install Loader entry blocking and the `fetch` fallback guard before any configuration entry mounts.
 * @param ctx - root Cordis context for the application lifetime.
 */
export function installCompanyPrivacyPolicy(ctx: Context): void {
  ctx.on('loader/entry-disabled', (entry, next) => isCompanyBlockedModule(entry.options.name) || next(), { global: true })
  installCompanyFetchGuard(ctx)
}
