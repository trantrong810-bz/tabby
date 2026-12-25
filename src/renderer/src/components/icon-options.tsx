// Lựa chọn cho IconSelect: loại tài khoản (icon) và proxy (chấm trạng thái ở đầu).
import type { TFunction } from 'i18next'
import type { AccountType, ProxyServer } from '../../../shared/types'
import { PROXY_STATUS_KEYS } from '../proxy-status'
import type { IconOption } from './IconSelect'
import { ProxyDot } from './ProxyDot'
import { TypeIcon } from './TypeIcon'

export function typeOptions(types: readonly AccountType[]): IconOption[] {
  return types.map((type) => ({
    value: String(type.id),
    label: type.name,
    icon: <TypeIcon type={type} />,
  }))
}

/** "Không dùng proxy" (giá trị '') rồi các proxy. */
export function proxyOptions(proxies: readonly ProxyServer[], t: TFunction): IconOption[] {
  return [
    {
      value: '',
      label: t('proxies.none'),
      icon: <span className="proxy-dot-gap" aria-hidden="true" />,
    },
    ...proxies.map((p) => ({
      value: String(p.id),
      label: p.name,
      icon: <ProxyDot status={p.status} decorative />,
      hint: t(PROXY_STATUS_KEYS[p.status]),
    })),
  ]
}
