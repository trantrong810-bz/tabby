// Bộ lọc mạng của yt-dlp: một HTTP proxy trên 127.0.0.1 chỉ cho đi tới máy công khai. yt-dlp tự đi theo chuyển
// hướng và tự tra tên miền, nên kiểm tra link đầu tiên là chưa đủ. CHỈ CLAUDE sửa: mạng.
import { lookup as dnsLookup } from 'node:dns/promises'
import {
  createServer,
  request,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
} from 'node:http'
import { BlockList, connect, isIP, type Socket } from 'node:net'
import type { Duplex } from 'node:stream'
import { BLOCKED_REASON } from './yt-dlp'

const CONNECT_TIMEOUT_MS = 20_000

const blocked = new BlockList()
for (const [net, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const)
  blocked.addSubnet(net, bits, 'ipv4')
for (const [net, bits] of [
  ['::', 96],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8],
] as const)
  blocked.addSubnet(net, bits, 'ipv6')

/** IP trên Internet: không phải máy này, mạng nhà, hay địa chỉ dành riêng. */
export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip)
  // IPv4 viết trong IPv6 (::ffff:a.b.c.d) được BlockList so theo luật IPv4.
  return family !== 0 && !blocked.check(ip, family === 4 ? 'ipv4' : 'ipv6')
}

export interface VideoGuardDeps {
  /** Kiểm chữ của địa chỉ (tên máy nội bộ). */
  allowed(url: string): boolean
  /** Kiểm IP sau khi tra tên miền. */
  isPublic?(ip: string): boolean
  lookup?(host: string): Promise<string[]>
  /** Proxy của Windows cho địa chỉ này, theo dạng của Electron: `DIRECT`, `PROXY máy:cổng`. */
  systemProxy?(url: string): Promise<string>
  log?(message: string, error?: unknown): void
}

class Blocked extends Error {}

interface Route {
  host: string
  port: number
  /** Đi tiếp qua proxy của Windows. */
  viaProxy: boolean
}

export class VideoGuard {
  private server: Server | null = null
  private address: Promise<string> | null = null
  private readonly sockets = new Set<Duplex>()

  constructor(private readonly deps: VideoGuardDeps) {}

  /** `http://127.0.0.1:<cổng>`; lần đầu thì mở cổng. */
  url(): Promise<string> {
    this.address ??= new Promise((resolve, reject) => {
      const server = createServer((req, res) => {
        this.forward(req).then(
          (upstream) => {
            res.writeHead(upstream.statusCode ?? 502, upstream.headers)
            upstream.pipe(res)
            upstream.on('error', () => res.destroy())
            res.on('close', () => upstream.destroy())
          },
          (error: unknown) => {
            const [code, reason] = this.refusal(error)
            res.writeHead(code, reason, { connection: 'close' }).end()
          },
        )
      })
      server.on('connect', (req, client: Duplex, head: Buffer) => {
        this.track(client)
        this.tunnel(req.url ?? '').then(
          (upstream) => {
            client.write('HTTP/1.1 200 Connection established\r\n\r\n')
            if (head.length > 0) upstream.write(head)
            upstream.pipe(client)
            client.pipe(upstream)
            client.on('close', () => upstream.destroy())
            upstream.on('close', () => client.destroy())
          },
          (error: unknown) => {
            const [code, reason] = this.refusal(error)
            client.end(`HTTP/1.1 ${code} ${reason}\r\nConnection: close\r\n\r\n`)
          },
        )
      })
      server.on('connection', (socket) => this.track(socket))
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => {
        const at = server.address()
        resolve(`http://127.0.0.1:${typeof at === 'object' && at ? at.port : 0}`)
      })
      this.server = server
    })
    return this.address
  }

  close(): void {
    this.server?.close()
    for (const socket of this.sockets) socket.destroy()
  }

  private track(socket: Duplex): void {
    if (this.sockets.has(socket)) return
    this.sockets.add(socket)
    socket.on('error', () => socket.destroy())
    socket.once('close', () => this.sockets.delete(socket))
  }

  private refusal(error: unknown): [number, string] {
    if (error instanceof Blocked) return [403, BLOCKED_REASON]
    this.deps.log?.('video network error', error)
    return [502, 'Bad Gateway']
  }

  private isPublic(ip: string): boolean {
    return this.deps.isPublic ? this.deps.isPublic(ip) : isPublicAddress(ip)
  }

  private async lookup(host: string): Promise<string[]> {
    if (this.deps.lookup) return this.deps.lookup(host)
    return (await dnsLookup(host, { all: true })).map((a) => a.address)
  }

  /** Nơi nối tới. Trả IP đã kiểm, không trả tên: tra lại lần nữa có thể ra IP khác. */
  private async route(target: URL): Promise<Route> {
    if (!this.deps.allowed(target.href)) throw new Blocked(target.hostname)
    const proxy = /^PROXY\s+([^\s:;]+):(\d+)/i.exec(
      (await this.deps.systemProxy?.(target.href).catch(() => '')) ?? '',
    )
    // Có proxy thì máy này có thể không tra được tên miền; tra được thì vẫn kiểm.
    const ips = await this.lookup(target.hostname).catch((error: unknown) => {
      if (proxy) return []
      throw error
    })
    if (ips.some((ip) => !this.isPublic(ip))) throw new Blocked(target.hostname)
    if (proxy) return { host: proxy[1]!, port: Number(proxy[2]), viaProxy: true }
    const ip = ips.find((x) => isIP(x) === 4) ?? ips[0]
    if (ip === undefined) throw new Error(`no address for ${target.hostname}`)
    const port = Number(target.port) || (target.protocol === 'https:' ? 443 : 80)
    return { host: ip, port, viaProxy: false }
  }

  private async tunnel(authority: string): Promise<Socket> {
    const target = new URL(`https://${authority}`)
    const { host, port, viaProxy } = await this.route(target)
    const socket = connect({ host, port })
    this.track(socket)
    await new Promise<void>((resolve, reject) => {
      socket.setTimeout(CONNECT_TIMEOUT_MS, () => socket.destroy(new Error('connect timeout')))
      socket.once('error', reject)
      socket.once('close', () => reject(new Error('closed')))
      socket.once('connect', () => {
        if (!viaProxy) return resolve()
        socket.write(`CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`)
        let answer = Buffer.alloc(0)
        const read = (chunk: Buffer): void => {
          answer = Buffer.concat([answer, chunk])
          const end = answer.indexOf('\r\n\r\n')
          if (end < 0) return
          socket.off('data', read)
          socket.pause()
          if (!/^HTTP\/1\.[01] 200/.test(answer.toString('latin1', 0, end)))
            return reject(new Error('system proxy refused'))
          const rest = answer.subarray(end + 4)
          if (rest.length > 0) socket.unshift(rest)
          resolve()
        }
        socket.on('data', read)
      })
    })
    socket.setTimeout(0)
    return socket
  }

  /** Link `http://`: gửi lại yêu cầu, giữ nguyên đầu đề. */
  private async forward(req: IncomingMessage): Promise<IncomingMessage> {
    const target = new URL(req.url ?? '')
    if (target.protocol !== 'http:') throw new Blocked(target.protocol)
    const { host, port, viaProxy } = await this.route(target)
    const headers: IncomingHttpHeaders = { ...req.headers, host: target.host }
    delete headers['proxy-connection']
    delete headers['proxy-authorization']
    return new Promise((resolve, reject) => {
      const out = request({
        host,
        port,
        method: req.method,
        path: viaProxy ? target.href : `${target.pathname}${target.search}`,
        headers,
        timeout: CONNECT_TIMEOUT_MS,
      })
      out.once('response', resolve)
      out.once('error', reject)
      out.once('timeout', () => out.destroy(new Error('timeout')))
      req.pipe(out)
    })
  }
}
