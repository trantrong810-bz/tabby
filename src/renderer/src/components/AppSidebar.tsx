import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  AiTabActivity,
  MetricsSample,
  TabState,
  TabStatus,
  TabsSnapshot,
} from '../../../shared/types'
import type { AppData } from '../app-data'
import type { OpenBrowser } from '../browser-list'
import { formatMemory } from '../format'
import type { BrowserActions } from '../hooks/useBrowserActions'
import type { Screens } from '../hooks/useScreens'
import { SearchIcon } from './icons'
import { Sidebar } from './Sidebar'

export interface AppSidebarProps {
  data: AppData
  snapshot: TabsSnapshot
  /** Trình duyệt "Trống" đang mở. */
  blanks: TabState[]
  browsers: OpenBrowser[]
  actions: BrowserActions
  screens: Screens
  slotFor: (accountId: number) => number | null
  tabStatusFor: (accountId: number) => TabStatus | null
  aiFor: (browserId: number) => AiTabActivity | null
  metricsSample: MetricsSample | null
  /** Tài khoản đang được chọn nhiều (Ctrl/Shift + bấm, Ctrl+A). */
  picked: ReadonlySet<number>
  onPickedChange: (ids: ReadonlySet<number>) => void
  onOpenPalette: () => void
  /** Thanh "Hoàn tác" sau khi xóa. */
  undoBar: ReactNode
}

/** Thanh bên: danh sách trình duyệt, thanh "đã chọn", hoàn tác và số RAM ở chân. */
export function AppSidebar({
  data: { types, accounts, reload },
  snapshot,
  blanks,
  browsers,
  actions,
  screens,
  slotFor,
  tabStatusFor,
  aiFor,
  metricsSample,
  picked,
  onPickedChange,
  onOpenPalette,
  undoBar,
}: AppSidebarProps) {
  const { t, i18n } = useTranslation()
  const [filter, setFilter] = useState('')
  // Tài khoản đang khớp bộ lọc thanh bên; tài khoản bị ẩn không bị đếm hay đóng theo (đợt 4, mục 6A).
  const [matching, setMatching] = useState<ReadonlySet<number> | null>(null)
  // Bỏ khỏi lựa chọn các tài khoản không còn (đã xóa, đổi từ MCP).
  const pickedIds = useMemo(
    () =>
      accounts
        .filter((a) => picked.has(a.id) && (matching === null || matching.has(a.id)))
        .map((a) => a.id),
    [accounts, picked, matching],
  )
  const pickedSet = useMemo(() => new Set(pickedIds), [pickedIds])

  return (
    <aside className="sidebar theme-sidebar">
      <Sidebar
        types={types}
        accounts={accounts}
        selectedAccountId={snapshot.activeId}
        slotFor={slotFor}
        tabStatusFor={tabStatusFor}
        aiFor={aiFor}
        onCloseBrowsers={(list) => {
          for (const a of list) void window.api.closeTab(a.id)
        }}
        onManageAccounts={(list) => screens.manageAccounts(list.map((a) => a.id))}
        onSetAlwaysOn={(list, alwaysOn) => {
          void window.api
            .updateAccounts(
              list.map((a) => a.id),
              { alwaysOn },
            )
            .then(() => reload())
            .catch(() => undefined)
        }}
        onSelectAccount={(account) => {
          // = "Bật" + "Đi tới": mở và chuyển sang; rời màn Quản lý tài khoản/proxy nếu đang mở.
          screens.close()
          void window.api.openTab(account.id)
        }}
        blanks={blanks}
        onOpenBlank={(type) => {
          screens.close()
          void window.api.openBlankBrowser(type.id).catch(() => undefined)
        }}
        onSelectBlank={(tab) => {
          screens.close()
          void window.api.activateTab(tab.id)
        }}
        onCloseBlank={(tab) => actions.askCloseTabs([tab.id])}
        browsers={browsers}
        onSelectBrowser={actions.selectBrowser}
        onCloseBrowser={(browser) => actions.askCloseTabs(browser.ids)}
        onOpenHere={actions.openHere}
        onRenameBrowser={(id, name) => window.api.renameBrowser(id, name)}
        filter={filter}
        onFilterChange={setFilter}
        selectedIds={pickedSet}
        onSelectionChange={onPickedChange}
        onMatchingChange={setMatching}
      >
        <button
          type="button"
          className="btn palette-trigger"
          aria-keyshortcuts="Control+K"
          onClick={onOpenPalette}
        >
          <SearchIcon />
          <span className="palette-trigger-label">{t('palette.trigger')}</span>
          <kbd className="kbd">Ctrl K</kbd>
        </button>
      </Sidebar>
      {pickedIds.length > 0 && (
        <div className="selection-bar" role="region" aria-label={t('selection.label')}>
          <span className="selection-bar-count" role="status">
            {t('selection.count', { count: pickedIds.length })}
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => {
              for (const id of pickedIds) void window.api.closeTab(id)
            }}
          >
            {t('sidebar.menu.close')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onPickedChange(new Set())}>
            {t('selection.clear')}
          </button>
        </div>
      )}
      {undoBar}
      <div className="sidebar-footer">
        <span className="sidebar-ram">
          {metricsSample
            ? t('sidebar.ram', {
                value: formatMemory(metricsSample.appMemoryKB, i18n.language),
              })
            : ''}
        </span>
      </div>
    </aside>
  )
}
