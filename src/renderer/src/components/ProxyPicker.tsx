import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProxyServer } from '../../../shared/types'
import { proxyAddress } from '../../../shared/proxies'
import { normalizeText } from '../../../shared/text'
import { usePicker, type PickerValue } from '../hooks/usePicker'
import { GlobeIcon } from './icons'
import { PickerFrame, PickerOption } from './PickerFrame'
import { ProxyDot } from './ProxyDot'

export interface ProxyPickerProps {
  proxies: ProxyServer[]
  /** Proxy của trình duyệt đang xem; null = không dùng. */
  current: number | null
  /** Chọn mục khác mục đang dùng; null = không dùng proxy. */
  onPick: (proxyId: number | null) => void
  /** Mở màn Quản lý proxy. */
  onManage: () => void
}

/**
 * Nút chọn proxy ở thanh công cụ: nút ghi proxy của trình duyệt đang xem, bấm thì hiện danh sách
 * phẳng kèm ô tìm và nút mở Quản lý proxy. Dùng được chỉ bằng phím: ↑ ↓ chọn, Enter đổi, Esc đóng.
 */
export function ProxyPicker({ proxies, current, onPick, onManage }: ProxyPickerProps) {
  const { t } = useTranslation()
  const picker = usePicker()
  const { open, query, pointed } = picker

  const currentProxy = proxies.find((proxy) => proxy.id === current) ?? null
  const currentId = currentProxy === null ? null : currentProxy.id

  const search = normalizeText(query.trim())
  const items = useMemo<(ProxyServer | null)[]>(() => {
    if (!open) return []
    if (search === '') return [null, ...proxies]
    return proxies.filter((proxy) =>
      normalizeText(`#${proxy.id} ${proxy.name} ${proxyAddress(proxy)}`).includes(search),
    )
  }, [open, search, proxies])

  const valueOf = (item: ProxyServer | null): number | null => (item === null ? null : item.id)
  const wanted = pointed !== undefined ? pointed : search === '' ? currentId : undefined
  const active = items.find((item) => valueOf(item) === wanted) ?? items[0]
  const activeValue = active === undefined ? undefined : valueOf(active)

  const pick = (proxyId: PickerValue): void => {
    picker.closeToButton()
    if (proxyId !== currentId) onPick(proxyId)
  }

  const buttonLabel = t('proxyPicker.button', {
    name: currentProxy
      ? currentProxy.status === 'bad'
        ? `${currentProxy.name} (${t('proxyPicker.bad')})`
        : currentProxy.name
      : t('proxyPicker.none'),
  })
  const metaFor = (proxy: ProxyServer): string | null => {
    if (proxy.id === currentId) return t('proxyPicker.current')
    if (proxy.status === 'bad') return t('proxyPicker.bad')
    if (proxy.latencyMs != null) return t('proxies.ms', { ms: proxy.latencyMs })
    return null
  }

  return (
    <PickerFrame
      picker={picker}
      className="proxy-picker"
      label={buttonLabel}
      face={
        <>
          <GlobeIcon />
          {currentProxy && <ProxyDot status={currentProxy.status} decorative />}
          <span className="picker-name">
            {currentProxy ? currentProxy.name : t('proxyPicker.none')}
          </span>
        </>
      }
      searchLabel={t('proxyPicker.search')}
      searchPlaceholder={t('proxyPicker.searchPlaceholder')}
      listLabel={t('proxyPicker.label')}
      emptyText={t('proxies.noMatch')}
      values={items.map(valueOf)}
      active={activeValue}
      onPick={pick}
      footer={
        <button
          type="button"
          className="proxy-picker-manage"
          onClick={() => {
            picker.closeToButton()
            onManage()
          }}
        >
          {t('proxyPicker.manage')}
        </button>
      }
    >
      {items.map((item) => {
        const value = valueOf(item)
        const meta = item === null ? null : metaFor(item)
        return (
          <PickerOption
            key={value ?? 'none'}
            picker={picker}
            value={value}
            selected={value === activeValue}
            title={item === null ? undefined : `${item.name} ${proxyAddress(item)}`}
            onPick={pick}
          >
            {item === null ? (
              <>
                <span className="proxy-dot-gap" aria-hidden="true" />
                <span className="picker-name">{t('proxies.none')}</span>
              </>
            ) : (
              <>
                <ProxyDot status={item.status} decorative />
                <span className="picker-id">#{item.id}</span>
                <span className="picker-name">{item.name}</span>
                {meta !== null && <span className="picker-meta">{meta}</span>}
              </>
            )}
          </PickerOption>
        )
      })}
    </PickerFrame>
  )
}
