import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProxyServer } from '../../../shared/types'
import { proxyAddress } from '../../../shared/proxies'
import { normalizeText } from '../../../shared/text'
import { CheckIcon, CloseIcon } from './icons'
import { ProxyDot } from './ProxyDot'

export interface ProxyFilterSearchProps {
  proxies: ProxyServer[]
  selected: ReadonlySet<number>
  onToggle: (id: number) => void
}

/**
 * Phần tìm proxy của nhóm Proxy trong bảng lọc (chủ dự án chốt 2026-12-21): gõ vào ô thì danh sách
 * thả xuống đè lên nội dung bên dưới (dấu ✓ ở proxy đã chọn, số tài khoản bên phải); bên dưới ô chỉ
 * có chip của proxy đã chọn.
 */
export function ProxyFilterSearch({ proxies, selected, onToggle }: ProxyFilterSearchProps) {
  const { t } = useTranslation()
  const listId = useId()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const matches = useMemo(() => {
    const q = normalizeText(text.trim())
    if (q === '') return proxies
    return proxies.filter((p) => normalizeText(`${p.name} ${proxyAddress(p)}`).includes(q))
  }, [proxies, text])
  const picked = proxies.filter((p) => selected.has(p.id))
  const current = Math.min(active, Math.max(0, matches.length - 1))

  const onKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      if (matches.length === 0) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((current + step + matches.length) % matches.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const proxy = matches[current]
      if (open && proxy) onToggle(proxy.id)
    } else if (event.key === 'Escape' && open) {
      // Chỉ đóng danh sách, không đóng cả bảng lọc.
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    }
  }

  return (
    <>
      <div className="proxy-filter-search">
        <input
          className="input"
          type="search"
          role="combobox"
          aria-label={t('proxies.filterSearch')}
          placeholder={t('proxies.filterSearchPlaceholder')}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && matches[current] ? `${listId}-${current}` : undefined}
          value={text}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            setText(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
        />
        {open && (
          <ul className="proxy-filter-options" id={listId} role="listbox" aria-multiselectable>
            {matches.length === 0 ? (
              <li className="proxy-filter-empty" role="presentation">
                {proxies.length === 0 ? t('proxies.noProxies') : t('proxies.noMatch')}
              </li>
            ) : (
              matches.map((p, i) => (
                <li
                  key={p.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={selected.has(p.id)}
                  className={`proxy-filter-option${i === current ? ' highlighted' : ''}`}
                  // Giữ focus ở ô tìm để danh sách không đóng khi bấm.
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => onToggle(p.id)}
                >
                  <span className="proxy-filter-option-name">
                    <span className="proxy-filter-check">
                      {selected.has(p.id) && <CheckIcon />}
                    </span>
                    <ProxyDot status={p.status} decorative />
                    {p.name}
                  </span>
                  <span className="proxy-filter-option-meta">
                    {t('proxies.accountCount', { count: p.accountCount })}
                  </span>
                </li>
              ))
            )}
          </ul>
        )}
      </div>
      {picked.length > 0 && (
        <ul
          className="filter-group-chips proxy-filter-picked"
          aria-label={t('proxies.pickedLabel')}
        >
          {picked.map((p) => (
            <li key={p.id} className="chip">
              <ProxyDot status={p.status} />
              {p.name}
              <button
                type="button"
                className="chip-remove"
                aria-label={t('sidebar.removeFilter', { name: p.name })}
                title={t('sidebar.removeFilter', { name: p.name })}
                onClick={() => onToggle(p.id)}
              >
                <CloseIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
