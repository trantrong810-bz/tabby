import { useTranslation } from 'react-i18next'
import { DEFAULT_ACCOUNT_COLUMNS } from '../../../shared/account-columns'
import type { AccountColumnKey, AccountType, ProxyServer } from '../../../shared/types'
import type { AccountsViewState } from '../hooks/useAccountsView'
import { AccountsFilterPanel } from './AccountsFilters'
import { ColumnPicker, withFixedColumn } from './ColumnPicker'
import { ChevronDownIcon, FilterIcon, ReloadIcon } from './icons'
import { MenuList } from './MenuList'

/** Bảng đang thả xuống từ thanh công cụ. */
export type AccountsMenu = 'filter' | 'columns' | 'io' | null

export interface AccountsToolbarProps {
  view: AccountsViewState
  types: AccountType[]
  proxies: ProxyServer[]
  menu: AccountsMenu
  onMenu: (menu: AccountsMenu) => void
  columns: AccountColumnKey[]
  onColumns: (keys: AccountColumnKey[]) => void
  onReloadCookies: () => void
  onManageTypes: () => void
  onImport: () => void
  onExport: () => void
  /** Có hàng đang hiện để xuất. */
  canExport: boolean
  /** Loại chọn sẵn cho hộp thêm; null = loại đầu. */
  onAddAccount: (typeId: number | null) => void
}

/** Thanh công cụ của màn Quản lý tài khoản: ô tìm, lọc, loại, nhập xuất, cột, thêm tài khoản. */
export function AccountsToolbar({
  view,
  types,
  proxies,
  menu,
  onMenu,
  columns,
  onColumns,
  onReloadCookies,
  onManageTypes,
  onImport,
  onExport,
  canExport,
  onAddAccount,
}: AccountsToolbarProps) {
  const { t } = useTranslation()
  return (
    <div className="accounts-toolbar">
      <input
        className="input accounts-filter"
        type="search"
        aria-label={t('sidebar.filter')}
        placeholder={t('sidebar.filterPlaceholder')}
        value={view.text}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => view.setText(e.target.value)}
      />
      <div className="accounts-popover">
        <button
          type="button"
          className={`btn btn-icon${view.hasChips ? ' active' : ''}`}
          aria-label={t('sidebar.filterMenu')}
          title={t('sidebar.filterMenu')}
          aria-expanded={menu === 'filter'}
          onClick={() => onMenu(menu === 'filter' ? null : 'filter')}
        >
          <FilterIcon />
        </button>
        {menu === 'filter' && <AccountsFilterPanel view={view} types={types} proxies={proxies} />}
      </div>
      {columns.includes('cookies') && (
        <button
          type="button"
          className="btn btn-icon accounts-columns"
          aria-label={t('accounts.refreshCookies')}
          title={t('accounts.refreshCookies')}
          onClick={onReloadCookies}
        >
          <ReloadIcon />
        </button>
      )}
      <button type="button" className="btn accounts-columns" onClick={onManageTypes}>
        {t('accountTypes.title')}
      </button>
      <div className="accounts-popover accounts-columns io-popover">
        <button
          type="button"
          className="btn"
          aria-haspopup="menu"
          aria-expanded={menu === 'io'}
          onClick={() => onMenu(menu === 'io' ? null : 'io')}
        >
          {t('accounts.importExport')}
          <ChevronDownIcon />
        </button>
        {menu === 'io' && (
          <MenuList
            className="menu io-menu"
            onClose={() => onMenu(null)}
            items={[
              { label: t('accountImport.button'), onSelect: onImport },
              {
                label: t('accountExport.button'),
                onSelect: onExport,
                disabled: !canExport,
              },
            ]}
          />
        )}
      </div>
      <div className="accounts-popover accounts-columns">
        <button
          type="button"
          className="btn"
          aria-haspopup="dialog"
          aria-expanded={menu === 'columns'}
          onClick={() => onMenu(menu === 'columns' ? null : 'columns')}
        >
          {t('accounts.columnsButton')}
        </button>
        {menu === 'columns' && (
          <div className="menu accounts-columns-panel">
            <ColumnPicker
              columns={columns}
              onChange={onColumns}
              onReset={() => onColumns(withFixedColumn(DEFAULT_ACCOUNT_COLUMNS))}
            />
          </div>
        )}
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => onAddAccount(view.typeIds.size === 1 ? [...view.typeIds][0]! : null)}
      >
        {t('accounts.add')}
      </button>
    </div>
  )
}
