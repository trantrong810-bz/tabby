import { createServer, request, type Server } from 'node:http'
import { connect, type AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isPublicWebUrl } from './type-icons'
import { isPublicAddress, VideoGuard, type VideoGuardDeps } from './video-guard'
import { BLOCKED_REASON } from './yt-dlp'

it('knows public addresses from home and reserved ones', () => {
  for (const ip of ['8.8.8.8', '172.32.0.1', '2606:4700::1111'])
    expect(isPublicAddress(ip), ip).toBe(true)
  const inside =
    '127.0.0.1 10.1.1.1 192.168.1.1 172.16.0.1 169.254.169.254 100.64.0.1 0.0.0.0 224.0.0.1 255.255.255.255 ::1 :: fe80::1 fd00::1 ::ffff:192.168.1.1 64:ff9b::c0a8:101 ff02::1 x'
  for (const ip of inside.split(' ')) expect(isPublicAddress(ip), ip).toBe(false)
})

it('names of machines at home are not public links', () => {
  const inside =
    'http://localhost.:8080/x http://nas.lan/ http://router.home.arpa/ http://a.local./ http://2130706433/ http://192.168.1.1./ http://[::1]/'
  for (const url of inside.split(' ')) expect(isPublicWebUrl(url), url).toBe(false)
  expect(isPublicWebUrl('https://www.youtube.com./watch')).toBe(true)
})

describe('VideoGuard', () => {
  let site: Server
  let port: number
  let seen: string[]
  let guard: VideoGuard
  // Máy thử chỉ có 127.x: coi 127.0.0.1 là ngoài Internet, 127.0.0.2 là mạng nhà.
  const make = (patch: Partial<VideoGuardDeps> = {}) =>
    (guard = new VideoGuard({
      allowed: () => true,
      isPublic: (ip) => ip !== '127.0.0.2',
      lookup: (host) => Promise.resolve([host === 'trong-nha.vn' ? '127.0.0.2' : '127.0.0.1']),
      ...patch,
    }))

  beforeEach(async () => {
    seen = []
    site = createServer((req, res) => {
      seen.push(`${req.headers.host} ${req.url}`)
      res.end('video')
    })
    await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve))
    port = (site.address() as AddressInfo).port
  })
  afterEach(() => {
    guard.close()
    site.closeAllConnections()
    site.close()
  })

  const get = async (url: string): Promise<{ status: number; reason: string; body: string }> => {
    const proxy = new URL(await guard.url())
    return new Promise((resolve, reject) => {
      request({ host: proxy.hostname, port: proxy.port, path: url, agent: false }, (res) => {
        let body = ''
        res.on('data', (chunk) => (body += String(chunk)))
        res.on('end', () => resolve({ status: res.statusCode!, reason: res.statusMessage!, body }))
      })
        .on('error', reject)
        .end()
    })
  }
  const tunnel = async (authority: string): Promise<string> => {
    const proxy = new URL(await guard.url())
    return new Promise((resolve, reject) => {
      const socket = connect(Number(proxy.port), proxy.hostname)
      let text = ''
      socket.on('data', (chunk) => {
        text += String(chunk)
        if (text === 'HTTP/1.1 200 Connection established\r\n\r\n')
          socket.write(`GET /t HTTP/1.1\r\nHost: ${authority}\r\nConnection: close\r\n\r\n`)
      })
      socket.on('close', () => resolve(text))
      socket.on('error', reject)
      socket.write(`CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`)
    })
  }

  it('lets public sites through, plain and through a tunnel', async () => {
    make()
    expect(await get(`http://trang.vn:${port}/a?b=1`)).toMatchObject({ status: 200, body: 'video' })
    expect(await tunnel(`trang.vn:${port}`)).toMatch(/200 OK[\s\S]*video/)
    expect(seen).toEqual([`trang.vn:${port} /a?b=1`, `trang.vn:${port} /t`])
  })

  it('refuses a public name that leads into the home network', async () => {
    make()
    expect(await get(`http://trong-nha.vn:${port}/`)).toMatchObject({
      status: 403,
      reason: BLOCKED_REASON,
    })
    expect(await tunnel(`trong-nha.vn:${port}`)).toContain(`403 ${BLOCKED_REASON}`)
    expect(seen).toEqual([])
  })

  it('refuses by the written address too, and says when a name does not exist', async () => {
    make({
      allowed: (url) => !url.includes('nas.lan'),
      lookup: () => Promise.reject(new Error('ENOTFOUND')),
    })
    expect((await get('http://nas.lan/')).status).toBe(403)
    expect((await get('http://khong-co.vn/')).status).toBe(502)
  })

  it('goes on through the proxy Windows uses, still checking the address', async () => {
    const upstream = make()
    const via = (await upstream.url()).replace('http://', '')
    const first = make({
      systemProxy: () => Promise.resolve(`PROXY ${via}; DIRECT`),
      lookup: (host) =>
        host === 'trong-nha.vn'
          ? Promise.resolve(['127.0.0.2'])
          : Promise.reject(new Error('no dns here')),
    })
    expect(await get(`http://trang.vn:${port}/a`)).toMatchObject({ status: 200, body: 'video' })
    expect(await tunnel(`trang.vn:${port}`)).toMatch(/200 OK[\s\S]*video/)
    expect((await get(`http://trong-nha.vn:${port}/`)).status).toBe(403)
    upstream.close()
    first.close()
  })
})
