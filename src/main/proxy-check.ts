// Kiểm tra một proxy: kết nối qua proxy tới dịch vụ trả IP công khai. CHỈ CLAUDE sửa file này.
// Dùng session riêng không lưu đĩa (không cookie của tài khoản nào), luật proxy không có `direct`.
import { net, session as electronSession, type Session } from 'electron'
import type { ProxyCheckResult } from '../shared/types'
import { proxyConfig } from './proxies'
import type { ProxyWithSecret } from './proxy-store'

/** Dịch vụ trả IP ra ngoài dạng JSON `{"ip":"…"}`. Chỉ gửi yêu cầu GET trống, không dữ liệu gì. */
export const DEFAULT_ECHO_URL = 'https://api.ipify.org?format=json'
export const CHECK_TIMEOUT_MS = 15_000
const POOL = 4

export interface ProxyCheckerOptions {
  echoUrl?: string
  timeoutMs?: number
}

/** Tạo hàm kiểm tra: tối đa POOL proxy cùng lúc, mỗi cái một session riêng. */
export function createProxyChecker(options: ProxyCheckerOptions = {}) {
  const echoUrl = options.echoUrl ?? DEFAULT_ECHO_URL
  const timeoutMs = options.timeoutMs ?? CHECK_TIMEOUT_MS
  const chains: Promise<unknown>[] = Array.from({ length: POOL }, () => Promise.resolve())
  let next = 0

  /** `proxy` null: đi thẳng bằng mạng của máy (theo cài đặt proxy của Windows nếu có). */
  const run = async (ses: Session, proxy: ProxyWithSecret | null): Promise<ProxyCheckResult> => {
    if (proxy) await ses.setProxy(proxyConfig(proxy))
    await ses.closeAllConnections()
    await ses.clearAuthCache()
    const started = Date.now()
    return new Promise<ProxyCheckResult>((resolve) => {
      let done = false
      const finish = (result: ProxyCheckResult): void => {
        if (done) return
        done = true
        clearTimeout(timer)
        resolve(result)
      }
      const request = net.request({
        url: echoUrl,
        session: ses,
        useSessionCookies: false,
        redirect: 'error',
        cache: 'no-store',
      })
      const timer = setTimeout(() => {
        request.abort()
        finish({ ok: false, exitIp: null, latencyMs: null, error: 'timeout' })
      }, timeoutMs)
      let logins = 0
      request.on('login', (authInfo, callback) => {
        logins++
        if (authInfo.isProxy && proxy?.username && logins <= 1)
          callback(proxy.username, proxy.password)
        else callback()
      })
      request.on('response', (response) => {
        const chunks: Buffer[] = []
        let size = 0
        response.on('data', (chunk: Buffer) => {
          size += chunk.length
          if (size <= 4096) chunks.push(chunk)
        })
        response.on('end', () => {
          const latencyMs = Date.now() - started
          if (response.statusCode !== 200) {
            finish({ ok: false, exitIp: null, latencyMs, error: `HTTP ${response.statusCode}` })
            return
          }
          let ip: string | null = null
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { ip?: unknown }
            if (typeof body.ip === 'string' && /^[0-9a-f.:]{3,45}$/i.test(body.ip)) ip = body.ip
          } catch {
            ip = null
          }
          finish(
            ip
              ? { ok: true, exitIp: ip, latencyMs, error: null }
              : { ok: false, exitIp: null, latencyMs, error: 'bad response' },
          )
        })
        response.on('error', () =>
          finish({ ok: false, exitIp: null, latencyMs: null, error: 'response error' }),
        )
      })
      request.on('error', (err) => {
        const code = /net::([A-Z_]+)/.exec(err.message)?.[1] ?? 'network error'
        finish({ ok: false, exitIp: null, latencyMs: null, error: code })
      })
      request.end()
    })
  }

  const check = (proxy: ProxyWithSecret): Promise<ProxyCheckResult> => {
    const slot = next
    next = (next + 1) % POOL
    const ses = electronSession.fromPartition(`tabby-proxy-check-${slot}`, { cache: false })
    const result = chains[slot]!.then(() => run(ses, proxy))
    chains[slot] = result.catch(() => undefined)
    return result.catch((err: unknown) => ({
      ok: false,
      exitIp: null,
      latencyMs: null,
      error: err instanceof Error ? err.message.slice(0, 120) : 'error',
    }))
  }

  /**
   * Máy tới được chính dịch vụ trả IP không: phân biệt proxy lỗi với mất mạng hay dịch vụ hỏng. Yêu cầu
   * trống, không cookie, không cho biết tài khoản hay proxy nào.
   */
  const direct = (): Promise<boolean> =>
    run(electronSession.fromPartition('tabby-online-check', { cache: false }), null).then(
      (result) => result.ok,
      () => false,
    )

  return Object.assign(check, { direct })
}
