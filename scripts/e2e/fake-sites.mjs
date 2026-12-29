// Trang giả mang tên miền thật cho e2e: máy chủ HTTPS cục bộ, Chromium trỏ mọi tên miền về đó.
// ?u=x đăng nhập bằng x, /logout đăng xuất; tiêu đề trang là người đang đăng nhập.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { join } from 'node:path'

const IDENTITY = { 'facebook.com': 'c_user', 'google.com': 'SID' }

/** `loads`: địa chỉ các trang đã tải. `args`, `env`: đưa vào `electron.launch`. */
export async function startFakeSites(dir) {
  const pem = ['key.pem', 'cert.pem'].map((name) => join(dir, name))
  execFileSync(
    'openssl',
    `req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=test -keyout ${pem[0]} -out ${pem[1]}`.split(
      ' ',
    ),
    { stdio: 'ignore' },
  )
  const loads = []
  const server = createServer(
    { key: readFileSync(pem[0]), cert: readFileSync(pem[1]) },
    (req, res) => {
      const host = req.headers.host.replace(/:\d+$/, '')
      const url = new URL(req.url, `https://${host}`)
      if (req.headers['sec-fetch-dest'] !== 'document') return res.writeHead(404).end()
      loads.push(url.href)
      const root = host.split('.').slice(-2).join('.')
      const name = IDENTITY[root] ?? 'sid'
      let user = new RegExp(`(?:^|; )${name}=([^;]+)`).exec(req.headers.cookie ?? '')?.[1] ?? ''
      const set = (key, value, age) =>
        res.appendHeader(
          'Set-Cookie',
          `${key}=${value}; Domain=.${root}; Path=/; Secure; Max-Age=${age}`,
        )
      if (url.searchParams.has('u') || url.pathname === '/logout') {
        user = url.searchParams.get('u') ?? ''
        set(name, user, user ? 86400 : 0)
        if (root === 'facebook.com') set('xs', user, user ? 86400 : 0)
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(
        `<!doctype html><title>${host}: ${user || 'khách'}</title><h1>${user || 'khách'}</h1>` +
          `<input name="nhap">${user ? '<button>Đăng xuất</button>' : '<button>Đăng nhập</button>'}`,
      )
    },
  )
  await new Promise((r) => server.listen(0, '127.0.0.1', r))

  const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
  for (const key of Object.keys(env)) if (/proxy$/i.test(key)) delete env[key]
  delete env.ELECTRON_RENDERER_URL
  delete env.ELECTRON_RUN_AS_NODE
  const args = [
    '--no-proxy-server',
    '--ignore-certificate-errors',
    `--host-resolver-rules=MAP * 127.0.0.1:${server.address().port}`,
  ]
  return { loads, args, env, close: () => server.close() }
}
