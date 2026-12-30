// Tool MCP về proxy. Tên đăng nhập và mật khẩu của proxy: chỉ ghi, không trả. CHỈ CLAUDE sửa file này.
import { z } from 'zod'
import { NotFoundError } from '../../shared/ipc-contract'
import {
  MAX_PROXY_NAME,
  MAX_PROXY_NOTES,
  MAX_PROXY_PASSWORD,
  MAX_PROXY_USER,
  validateProxyInput,
} from '../../shared/proxies'
import type { ProxyServer } from '../../shared/types'
import { validateIdList } from '../../shared/validation'
import { agentProxy } from '../agent-views'
import { browserId, browserType, id, requireApproval, type ToolDef, type ToolDeps } from './scope'
import { idList, nameList } from './tool-helpers'

export function proxyOf(d: ToolDeps, proxyId: number): ProxyServer {
  const proxy = d.manage.proxies.list().find((p) => p.id === proxyId)
  if (!proxy) throw new NotFoundError(`proxy ${proxyId} not found`)
  return proxy
}

function proxyList(d: ToolDeps, value: unknown): ProxyServer[] {
  return validateIdList(value, 'proxy_ids').map((proxyId) => proxyOf(d, proxyId))
}

const proxyInput = {
  name: z.string().max(MAX_PROXY_NAME).optional(),
  username: z.string().max(MAX_PROXY_USER).optional(),
  password: z.string().max(MAX_PROXY_PASSWORD).nullable().optional(),
  notes: z.string().max(MAX_PROXY_NOTES).optional(),
  expires_on: z
    .string()
    .max(10)
    .nullable()
    .optional()
    .describe('YYYY-MM-DD; the user is warned 3 days and 1 day before. null = no date'),
}
const protocol = z.enum(['http', 'https', 'socks5'])
const port = z.number().int().min(1).max(65535)

/** Tên trường của tool (`expires_on`) sang tên trong app. */
function proxyFields({ expires_on: expiresOn, ...rest }: Record<string, unknown>) {
  return { ...rest, ...(expiresOn === undefined ? {} : { expiresOn }) }
}

export const PROXY_TOOLS: ToolDef[] = [
  {
    name: 'list_proxies',
    description:
      'List proxies with their last check result, expiry date and how many accounts use each. Usernames and passwords are never returned.',
    input: {},
    run: (_a, d) => d.manage.proxies.list().map(agentProxy),
  },
  {
    name: 'create_proxy',
    description:
      'Add a proxy. username and password are write-only. Use check_proxies to test it, then set_proxy.',
    input: { protocol, host: z.string().max(255), port, ...proxyInput },
    run: (a, d) => agentProxy(d.manage.proxies.create(validateProxyInput(proxyFields(a)))),
  },
  {
    name: 'update_proxy',
    description:
      'Change a proxy; open tabs that use it reload. Changing protocol, host or port drops the saved login: give username and password again.',
    input: {
      proxy_id: id,
      protocol: protocol.optional(),
      host: z.string().max(255).optional(),
      port: port.optional(),
      ...proxyInput,
    },
    run: async (a, d) => {
      const old = proxyOf(d, a.proxy_id as number)
      const { proxy_id: proxyId, ...given } = a
      const next = validateProxyInput({
        name: old.name,
        protocol: old.protocol,
        host: old.host,
        port: old.port,
        username: old.username,
        notes: old.notes,
        ...proxyFields(given),
      })
      // Không gửi đăng nhập đã lưu tới máy chủ khác, để AI không lấy được mật khẩu bằng cách đổi địa chỉ.
      if (next.protocol !== old.protocol || next.host !== old.host || next.port !== old.port) {
        if (a.username === undefined) next.username = ''
        if (a.password === undefined) next.password = null
      }
      return agentProxy(await d.manage.proxies.update(proxyId as number, next))
    },
  },
  {
    name: 'delete_proxies',
    changesData: true,
    description:
      'Delete proxies for good; accounts that used them go back to the real IP. The user must approve in the app.',
    input: { proxy_ids: idList },
    run: async (a, d) => {
      const proxies = proxyList(d, a.proxy_ids)
      const used = proxies.reduce((sum, p) => sum + p.accountCount, 0)
      await requireApproval(
        d,
        `Agent muốn xóa ${proxies.length} proxy: ${nameList(proxies.map((p) => p.name))}. ${used} tài khoản đang dùng sẽ chạy bằng IP thật.`,
      )
      return { deleted: await d.manage.proxies.remove(proxies.map((p) => p.id)) }
    },
  },
  {
    name: 'check_proxies',
    description: 'Test proxies (all when proxy_ids is left out): status, exit IP and latency.',
    input: { proxy_ids: idList.optional() },
    run: async (a, d) => {
      const wanted = a.proxy_ids === undefined ? d.manage.proxies.list() : proxyList(d, a.proxy_ids)
      const wantedIds = wanted.map((p) => p.id)
      if (wantedIds.length === 0) return []
      const checked = await d.manage.proxies.check(wantedIds)
      return checked.filter((p) => wantedIds.includes(p.id)).map(agentProxy)
    },
  },
  {
    name: 'set_proxy',
    changesData: true,
    description:
      'Choose the proxy of an account or blank browser and reload its open tab. proxy_id null = no proxy, uses the real IP.',
    input: { account_id: browserId, proxy_id: id.nullable() },
    run: async (a, d) => {
      const browser = a.account_id as number
      browserType(d, browser)
      const proxyId = a.proxy_id as number | null
      if (proxyId !== null) proxyOf(d, proxyId)
      if (browser > 0) d.manage.updateAccounts([browser], { proxyId })
      else await d.manage.setBlankProxy(browser, proxyId)
      return { account_id: browser, proxy_id: proxyId }
    },
  },
]
