// Lựa chọn cho IconSelect: loại tài khoản (icon) và proxy (chấm trạng thái ở đầu).
import type { TFunction } from 'i18next'
import type { AccountType, ProxyServer } from '../../../shared/types'
import type { IconOption } from './IconSelect'
import { TypeIcon } from './TypeIcon'

export function typeOptions(types: readonly AccountType[]): IconOption[] {
  return types.map((type) => ({
    value: String(type.id),
    label: type.name,
    icon: <TypeIcon type={type} />,
  }))
}

const STATUS_KEYS = {
  ok: 'proxies.statusOk',
  bad: 'proxies.statusBad',
  unknown: 'proxies.statusUnknown',
} as const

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
      icon: <span className={`proxy-dot ${p.status}`} aria-hidden="true" />,
      hint: t(STATUS_KEYS[p.status]),
    })),
  ]
}
