import { useTranslation } from 'react-i18next'
import type { AccountType, ProxyServer } from '../../../shared/types'
import type { YesNo } from '../account-import-filter'
import { HAS_FIELDS, type HasField, type ProxyFlag, type StatusFilter } from '../accounts-table'
import type { AccountsViewState } from '../hooks/useAccountsView'
import { FilterChip } from './FilterChip'
import { FilterPanel } from './FilterPanel'
import { ProxyDot } from './ProxyDot'
import { ProxyFilterSearch } from './ProxyFilterSearch'
import { TypeIcon } from './TypeIcon'

const STATUS_FILTERS: StatusFilter[] = ['open', 'sleeping', 'alwaysOn']
const STATUS_LABEL: Record<StatusFilter, string> = {
  open: 'sidebar.filterOpen',
  sleeping: 'sidebar.filterSleeping',
  alwaysOn: 'sidebar.filterAlwaysOn',
}
const PROXY_FLAGS: ProxyFlag[] = ['with', 'without', 'bad']
const PROXY_FLAG_LABEL: Record<ProxyFlag, string> = {
  with: 'proxies.flagWith',
  without: 'proxies.flagWithout',
  bad: 'proxies.flagBad',
}
/** Ba nhóm Có / Không có: chữ của chip nói rõ nhóm vì chip còn hiện ở hàng dưới ô tìm. */
const YES_NO: YesNo[] = ['yes', 'no']
const HAS_LABEL: Record<HasField, Record<YesNo, string>> = {
  cookies: { yes: 'filters.has.cookiesYes', no: 'filters.has.cookiesNo' },
  username: { yes: 'filters.has.usernameYes', no: 'filters.has.usernameNo' },
  notes: { yes: 'filters.has.notesYes', no: 'filters.has.notesNo' },
}

interface AccountsFiltersProps {
  view: AccountsViewState
  types: AccountType[]
  proxies: ProxyServer[]
}

/** Bảng lọc của màn Quản lý tài khoản: trạng thái, loại, proxy và ba nhóm Có / Không có. */
export function AccountsFilterPanel({ view, types, proxies }: AccountsFiltersProps) {
  const { t } = useTranslation()
  return (
    <FilterPanel
      label={t('sidebar.filterMenu')}
      onClearAll={view.hasChips ? view.clearChips : undefined}
      groups={[
        {
          id: 'status',
          label: t('filters.status'),
          options: STATUS_FILTERS.map((f) => ({
            key: f,
            label: t(STATUS_LABEL[f]),
            selected: view.statuses.has(f),
          })),
          onToggle: (key) => view.toggleStatus(key as StatusFilter),
        },
        {
          id: 'type',
          label: t('filters.accountType'),
          options: types.map((type) => ({
            key: String(type.id),
            label: type.name,
            selected: view.typeIds.has(type.id),
            icon: <TypeIcon type={type} />,
          })),
          onToggle: (key) => view.toggleType(Number(key)),
        },
        {
          id: 'proxy',
          label: t('proxies.filterGroup'),
          options: PROXY_FLAGS.map((f) => ({
            key: f,
            label: t(PROXY_FLAG_LABEL[f]),
            selected: view.proxyFlags.has(f),
          })),
          onToggle: (key) => view.toggleProxyFlag(key as ProxyFlag),
          extra:
            proxies.length > 0 ? (
              <ProxyFilterSearch
                proxies={proxies}
                selected={view.proxyIds}
                onToggle={view.toggleProxy}
              />
            ) : undefined,
        },
        ...HAS_FIELDS.map((field) => ({
          id: field,
          label: t(`filters.has.${field}`),
          options: YES_NO.map((value) => ({
            key: value,
            label: t(HAS_LABEL[field][value]),
            selected: view.has[field].has(value),
          })),
          onToggle: (key: string) => view.toggleHas(field, key as YesNo),
        })),
      ]}
    />
  )
}

/** Hàng chip dưới ô tìm: mỗi điều kiện đang lọc một chip, bấm X để bỏ. */
export function AccountsFilterChips({ view, types }: Omit<AccountsFiltersProps, 'proxies'>) {
  const { t } = useTranslation()
  if (!view.showChipRow) return null
  return (
    <div className="filter-chips-row accounts-chips">
      <ul className="filter-chips" aria-label={t('sidebar.activeFilters')}>
        {[...view.statuses].map((f) => (
          <FilterChip key={f} name={t(STATUS_LABEL[f])} onRemove={() => view.toggleStatus(f)} />
        ))}
        {types
          .filter((type) => view.typeIds.has(type.id))
          .map((type) => (
            <FilterChip
              key={`t${type.id}`}
              name={type.name}
              icon={<TypeIcon type={type} />}
              onRemove={() => view.toggleType(type.id)}
            />
          ))}
        {[...view.proxyFlags].map((f) => (
          <FilterChip
            key={`p-${f}`}
            name={t(PROXY_FLAG_LABEL[f])}
            onRemove={() => view.toggleProxyFlag(f)}
          />
        ))}
        {HAS_FIELDS.flatMap((field) =>
          YES_NO.filter((value) => view.has[field].has(value)).map((value) => (
            <FilterChip
              key={`h-${field}-${value}`}
              name={t(HAS_LABEL[field][value])}
              onRemove={() => view.toggleHas(field, value)}
            />
          )),
        )}
        {view.recentIds !== null && (
          <FilterChip
            name={t(view.fromNotice ? 'accounts.noticeFilter' : 'accounts.recentFilter', {
              count: view.recentIds.size,
            })}
            removeLabel={t('accounts.recentFilterClear')}
            onRemove={() => view.setRecentIds(null)}
          />
        )}
        {view.pickedProxies.length > 0 && (
          <FilterChip
            name={t('proxies.chip')}
            removeLabel={t('proxies.removeChip')}
            onRemove={view.clearProxies}
          >
            {t('proxies.chip')}{' '}
            {view.pickedProxies.map((p, i) => (
              <span key={p.id} className="proxy-chip-name">
                <ProxyDot status={p.status} />
                {i < view.pickedProxies.length - 1 ? `${p.name},` : p.name}
              </span>
            ))}
          </FilterChip>
        )}
      </ul>
      <button type="button" className="btn btn-ghost btn-sm chips-clear" onClick={view.clearChips}>
        {t('filters.clearAll')}
      </button>
    </div>
  )
}
