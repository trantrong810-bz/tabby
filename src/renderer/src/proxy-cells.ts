import type { ProxyInput, ProxyServer } from '../../shared/types'
import { proxyAddress, validateProxyInput } from '../../shared/proxies'
import { errorField } from './field-errors'

const EDITABLE = ['name', 'protocol', 'address', 'username', 'expiresOn'] as const
export type EditableProxyColumn = (typeof EDITABLE)[number]
export const isEditableProxyColumn = (key: string): key is EditableProxyColumn =>
  (EDITABLE as readonly string[]).includes(key)

export function proxyCellText(p: ProxyServer, key: EditableProxyColumn): string {
  if (key === 'address') return proxyAddress(p)
  if (key === 'expiresOn') return p.expiresOn ?? ''
  return p[key] ?? ''
}

/**
 * Dữ liệu gửi main khi sửa một ô: các mục khác giữ nguyên, không kèm mật khẩu (= giữ mật khẩu cũ). Địa
 * chỉ dạng `host:cổng`, IPv6 trong ngoặc vuông. Sai thì ném ValidationError.
 */
export function proxyInputWith(p: ProxyServer, key: EditableProxyColumn, text: string): ProxyInput {
  const raw: Record<string, unknown> = {
    name: p.name,
    protocol: p.protocol,
    host: p.host,
    port: p.port,
    username: p.username,
    notes: p.notes,
  }
  if (key === 'address') {
    const m = /^(.*):(\d+)$/.exec(text.trim())
    raw.host = m ? m[1] : text.trim()
    raw.port = m ? Number(m[2]) : NaN
  } else if (key === 'protocol') raw.protocol = text
  else if (key === 'expiresOn') raw.expiresOn = text === '' ? null : text
  else raw[key] = text
  return validateProxyInput(raw)
}

/** Khóa i18n của câu lỗi, hoặc null nếu hợp lệ. */
export function proxyCellError(
  p: ProxyServer,
  key: EditableProxyColumn,
  text: string,
): string | null {
  try {
    proxyInputWith(p, key, text)
    return null
  } catch (err) {
    const field = errorField(err)
    if (key === 'address') return 'proxies.form.errors.address'
    if (key === 'expiresOn') return 'proxies.form.errors.expiresOn'
    if (field === 'username') return 'proxies.form.errors.credentials'
    if (field === 'name') return 'proxies.form.errors.name'
    return 'form.errorGeneric'
  }
}
