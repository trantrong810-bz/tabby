import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_COOKIE_QUERY, belongsToSite } from '../../../shared/cookies'
import {
  EMPTY_COOKIE_FILTER,
  cookieSites,
  hasCookieFilter,
  toggleCookieFilter,
  type CookieExpiry,
  type CookieFilter,
  type CookiePage,
  type CookieValidity,
} from '../cookie-list'
import type { CookieItem } from '../cookie-source'
import { FilterPanel, type FilterGroup, type FilterOption } from './FilterPanel'
import { CloseIcon, FilterIcon } from './icons'

export interface CookieToolbarProps {
  /** Mọi cookie (chưa lọc): để đếm số trên từng chip. */
  items: readonly CookieItem[]
  filter: CookieFilter
  onFilter: (next: CookieFilter) => void
  /** Trang đang mở; rỗng thì không có nhóm Trang đang mở. */
  pages: readonly CookiePage[]
  /** Có nhóm Hợp lệ / Lỗi (hộp Cookie của dòng sắp nhập). */
  validity?: boolean
}

interface ToolbarChip {
  key: string
  label: string
  remove: () => void
}

const EXPIRY_KEYS: Record<CookieExpiry, string> = {
  session: 'cookies.expirySession',
  dated: 'cookies.expiryDated',
}
const VALIDITY_KEYS: Record<CookieValidity, string> = {
  ok: 'cookies.validityOk',
  bad: 'cookies.validityBad',
}

/** Chữ của một trang: tên trang, trống thì dùng tên miền. */
function pageText(page: CookiePage): string {
  return page.title === '' ? page.site : page.title
}

export function CookieToolbar({
  items,
  filter,
  onFilter,
  pages,
  validity = false,
}: CookieToolbarProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const hasChip = hasCookieFilter(filter)

  useEffect(() => {
    if (!open) return
    const onClickOutside = (event: Event) => {
      const target = event.target
      if (target instanceof Node && menuRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => {
      document.removeEventListener('mousedown', onClickOutside)
    }
  }, [open])

  const count = (test: (cookie: CookieItem) => boolean): number => items.filter(test).length

  const pageOptions: FilterOption[] = pages.map((page) => ({
    key: String(page.id),
    label: `${pageText(page)} ${count((c) => belongsToSite(c.domain, page.site))}`,
    selected: filter.pages.has(page.id),
  }))
  const domainOptions: FilterOption[] = cookieSites(items).map((domain) => ({
    key: domain.site,
    label: `${domain.site} ${domain.count}`,
    selected: filter.domains.has(domain.site),
  }))
  const expiryOptions: FilterOption[] = (['session', 'dated'] as const).map((kind) => ({
    key: kind,
    label: `${t(EXPIRY_KEYS[kind])} ${count((c) => c.session === (kind === 'session'))}`,
    selected: filter.expiry.has(kind),
  }))
  const validityOptions: FilterOption[] = (['ok', 'bad'] as const).map((kind) => ({
    key: kind,
    label: `${t(VALIDITY_KEYS[kind])} ${count((c) => (c.error === undefined) === (kind === 'ok'))}`,
    selected: filter.validity.has(kind),
  }))

  const groups: FilterGroup[] = [
    {
      id: 'pages',
      label: t('cookies.groupPages'),
      options: pageOptions,
      onToggle: (key) => onFilter(toggleCookieFilter(filter, 'pages', Number(key))),
    },
    {
      id: 'domains',
      label: t('cookies.groupDomains'),
      options: domainOptions,
      onToggle: (key) => onFilter(toggleCookieFilter(filter, 'domains', key)),
    },
    {
      id: 'expiry',
      label: t('cookies.groupExpiry'),
      options: expiryOptions,
      onToggle: (key) => onFilter(toggleCookieFilter(filter, 'expiry', key as CookieExpiry)),
    },
  ]
  if (validity) {
    groups.push({
      id: 'validity',
      label: t('cookies.groupValidity'),
      options: validityOptions,
      onToggle: (key) => onFilter(toggleCookieFilter(filter, 'validity', key as CookieValidity)),
    })
  }

  const chips: ToolbarChip[] = []
  for (const id of filter.pages) {
    const page = pages.find((item) => item.id === id)
    if (!page) continue
    chips.push({
      key: `pages:${id}`,
      label: t('cookies.pageChip', { name: pageText(page) }),
      remove: () => onFilter(toggleCookieFilter(filter, 'pages', id)),
    })
  }
  for (const site of filter.domains) {
    chips.push({
      key: `domains:${site}`,
      label: site,
      remove: () => onFilter(toggleCookieFilter(filter, 'domains', site)),
    })
  }
  for (const kind of filter.expiry) {
    chips.push({
      key: `expiry:${kind}`,
      label: t(EXPIRY_KEYS[kind]),
      remove: () => onFilter(toggleCookieFilter(filter, 'expiry', kind)),
    })
  }
  for (const kind of filter.validity) {
    chips.push({
      key: `validity:${kind}`,
      label: t(VALIDITY_KEYS[kind]),
      remove: () => onFilter(toggleCookieFilter(filter, 'validity', kind)),
    })
  }

  const removeLabel = (name: string): string => t('sidebar.removeFilter', { name })

  const clearChips = () => onFilter({ ...EMPTY_COOKIE_FILTER, text: filter.text })

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape' || filter.text === '') return
    event.preventDefault()
    event.stopPropagation()
    onFilter({ ...filter, text: '' })
  }

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open || event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    setOpen(false)
    buttonRef.current?.focus()
  }

  return (
    <>
      <div className="cookie-toolbar">
        <input
          type="search"
          className="input cookie-search"
          aria-label={t('cookies.search')}
          placeholder={t('cookies.searchPlaceholder')}
          maxLength={MAX_COOKIE_QUERY}
          autoComplete="off"
          spellCheck={false}
          value={filter.text}
          onChange={(event) => onFilter({ ...filter, text: event.target.value })}
          onKeyDown={onSearchKeyDown}
        />
        <div className="filter-menu" ref={menuRef} onKeyDown={onMenuKeyDown}>
          <button
            ref={buttonRef}
            type="button"
            className={`btn btn-ghost btn-icon filter-button${hasChip ? ' active' : ''}`}
            aria-label={t('cookies.filterMenu')}
            title={t('cookies.filterMenu')}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            <FilterIcon />
          </button>
          {open && (
            <FilterPanel
              floating
              label={t('cookies.filterMenu')}
              groups={groups}
              onClearAll={hasChip ? clearChips : undefined}
            />
          )}
        </div>
      </div>
      {hasChip && (
        <div className="filter-chips-row">
          <ul className="filter-chips" aria-label={t('sidebar.activeFilters')}>
            {chips.map((chip) => (
              <li key={chip.key} className="chip">
                {chip.label}
                <button
                  type="button"
                  className="chip-remove"
                  aria-label={removeLabel(chip.label)}
                  title={removeLabel(chip.label)}
                  onClick={chip.remove}
                >
                  <CloseIcon />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-ghost btn-sm chips-clear" onClick={clearChips}>
            {t('filters.clearAll')}
          </button>
        </div>
      )}
    </>
  )
}
