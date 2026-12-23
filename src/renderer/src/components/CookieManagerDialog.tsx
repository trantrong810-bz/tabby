import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { CookieImportResult, CookieRecord } from '../../../shared/types'
import { cookieExportItems, type OnCookieExport } from '../cookie-export'
import {
  EMPTY_COOKIE_FILTER,
  filterCookies,
  type CookieFilter,
  type CookiePage,
} from '../cookie-list'
import type { CookieItem, CookieSource } from '../cookie-source'
import { EMPTY_SELECTION, type RowSelection } from '../row-selection'
import { CookieFormDialog } from './CookieFormDialog'
import { CookieImportDialog } from './CookieImportDialog'
import { CookieTable } from './CookieTable'
import { CookieToolbar } from './CookieToolbar'
import { Dialog } from './Dialog'
import { EmptyState } from './EmptyState'
import { MenuList } from './MenuList'
import { TableStatusBar } from './TableStatusBar'
import { UndoBar } from './UndoBar'

export interface CookieManagerDialogProps {
  title: string
  /** Giữ nguyên tham chiếu trong lúc hộp mở (đổi thì tải lại danh sách). */
  source: CookieSource
  /** Trang đang mở của tài khoản. */
  pages?: readonly CookiePage[]
  /** Trang được chọn sẵn ở bộ lọc. */
  activePageId?: number
  /** Địa chỉ trang đang xem, cho form thêm cookie. */
  pageUrl?: string
  /** Chỉ xem, chọn và xuất. */
  readOnly?: boolean
  /** Có nhóm lọc Hợp lệ / Lỗi. */
  validity?: boolean
  /** Dòng nhắc trên bảng. */
  note?: ReactNode
  /** Nút thêm ở đáy hộp, đứng trước các nút khác. */
  extraActions?: ReactNode
  onClose: () => void
}

interface Notice {
  kind: 'success' | 'error'
  text: string
}

/** Form đang mở trên danh sách: thêm, nhập, hoặc sửa một cookie. */
type OpenForm = 'add' | 'import' | CookieItem

const NO_PAGES: readonly CookiePage[] = []

/**
 * Hộp Cookie dùng chung cho cookie của tài khoản và cookie của một dòng sắp nhập
 * (docs/plans/hop-cookie-chon-dong.md). Hàng bị bộ lọc giấu thì không còn được chọn, để không xóa
 * nhầm thứ không thấy.
 */
export function CookieManagerDialog({
  title,
  source,
  pages = NO_PAGES,
  activePageId,
  pageUrl = '',
  readOnly = false,
  validity = false,
  note,
  extraActions,
  onClose,
}: CookieManagerDialogProps) {
  const { t } = useTranslation()
  /** null = đang đọc. */
  const [items, setItems] = useState<CookieItem[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [filter, setFilter] = useState<CookieFilter>(() => ({
    ...EMPTY_COOKIE_FILTER,
    pages: new Set(pages.filter((p) => p.id === activePageId).map((p) => p.id)),
  }))
  const [selection, setSelection] = useState<RowSelection>(EMPTY_SELECTION)
  const [form, setForm] = useState<OpenForm | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  /** Số cookie vừa xóa, còn hoàn tác được. */
  const [removed, setRemoved] = useState<number | null>(null)
  const [exporting, setExporting] = useState(false)
  /** Đang xóa: chặn bấm Delete lần nữa khi danh sách chưa tải lại. */
  const [removing, setRemoving] = useState(false)

  const reload = useCallback(async (): Promise<void> => {
    try {
      setItems(await source.list())
      setLoadFailed(false)
    } catch {
      setLoadFailed(true)
    }
  }, [source])

  useEffect(() => {
    let live = true
    source.list().then(
      (list) => live && setItems(list),
      () => live && setLoadFailed(true),
    )
    return () => {
      live = false
    }
  }, [source])

  // Nút Hoàn tác hay hàng vừa bấm biến mất thì bàn phím vẫn ở trong hộp: về bảng, bảng trống thì về ô tìm.
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (document.activeElement !== document.body) return
    const list = listRef.current
    const target =
      list?.querySelector('table') ??
      list?.closest('dialog')?.querySelector<HTMLElement>('input[type="search"]')
    target?.focus({ preventScroll: true })
  }, [items, removed])

  const shown = useMemo(() => filterCookies(items ?? [], filter, pages), [items, filter, pages])

  // Bỏ chọn hẳn những hàng không còn hiện (hiện lại cũng không tự chọn lại).
  const [pruned, setPruned] = useState(shown)
  if (pruned !== shown) {
    setPruned(shown)
    const ids = new Set(shown.filter((c) => selection.ids.has(c.id)).map((c) => c.id))
    if (ids.size !== selection.ids.size) setSelection({ ...selection, ids })
  }
  const picked = shown.filter((c) => selection.ids.has(c.id))

  /** Mỗi thao tác mới xóa thông báo và lượt hoàn tác của thao tác trước. */
  const begin = (): void => {
    setNotice(null)
    setRemoved(null)
  }
  const select = (next: RowSelection): void => {
    begin()
    setSelection(next)
  }
  const openForm = (next: OpenForm): void => {
    begin()
    setForm(next)
  }
  const clearFilter = (): void => setFilter(EMPTY_COOKIE_FILTER)

  const save = async (cookie: CookieRecord): Promise<void> => {
    await source.save(cookie, typeof form === 'object' ? form : null)
    setForm(null)
    setNotice({ kind: 'success', text: t('cookies.saved') })
    await reload()
  }

  const imported = (result: CookieImportResult): void => {
    setForm(null)
    setNotice({
      kind: result.imported > 0 ? 'success' : 'error',
      text:
        result.failed > 0
          ? t('cookies.importedSome', { count: result.imported, failed: result.failed })
          : t('cookies.imported', { count: result.imported }),
    })
    void reload()
  }

  const remove = async (list: CookieItem[], next: number | null): Promise<void> => {
    if (removing) return
    begin()
    setRemoving(true)
    try {
      await source.remove(list)
      setSelection({ ids: new Set(), anchor: null, cursor: next })
      setRemoved(list.length)
      await reload()
    } catch {
      setNotice({ kind: 'error', text: t('cookies.removeFailed') })
    } finally {
      setRemoving(false)
    }
  }
  const exportTo = async (
    list: CookieItem[],
    ...args: Parameters<OnCookieExport>
  ): Promise<void> => {
    const [target, format] = args
    setNotice(null)
    try {
      const count =
        target === 'copy'
          ? await source.exportText(list, format)
          : await source.exportFile(list, format)
      if (count !== null)
        setNotice({
          kind: 'success',
          text: t(target === 'copy' ? 'cookies.copied' : 'cookies.savedFile', { count }),
        })
    } catch {
      setNotice({ kind: 'error', text: t('cookies.exportFailed') })
    }
  }

  const copyValue = (item: CookieItem): void => {
    setNotice(null)
    navigator.clipboard.writeText(item.value).then(
      () => setNotice({ kind: 'success', text: t('cookies.valueCopied') }),
      () => setNotice({ kind: 'error', text: t('cookies.copyFailed') }),
    )
  }

  const list =
    items === null ? (
      loadFailed ? null : (
        <p className="hint">{t('cookies.loading')}</p>
      )
    ) : items.length === 0 ? (
      <EmptyState title={t('cookies.emptyTitle')} hint={t('cookies.emptyHint')} />
    ) : shown.length === 0 ? (
      <div className="cookie-none">
        <p className="hint">{t('cookies.none')}</p>
        <button type="button" className="btn btn-sm" onClick={clearFilter}>
          {t('filters.clearAll')}
        </button>
      </div>
    ) : (
      <CookieTable
        items={shown}
        selection={selection}
        onSelection={select}
        onCopyValue={copyValue}
        onExport={(...args) => void exportTo(picked, ...args)}
        {...(readOnly
          ? {}
          : {
              onEdit: openForm,
              onRemove: (...args: [CookieItem[], number | null]) => void remove(...args),
            })}
      />
    )

  return (
    <>
      <Dialog
        title={title}
        onClose={onClose}
        bodyClassName="cookie-body"
        onEscape={() => (picked.length > 0 ? setSelection(EMPTY_SELECTION) : onClose())}
        footer={
          <>
            {extraActions}
            {!readOnly && (
              <>
                <button type="button" className="btn" onClick={() => openForm('add')}>
                  {t('cookies.add')}
                </button>
                <button type="button" className="btn" onClick={() => openForm('import')}>
                  {t('cookies.import')}
                </button>
              </>
            )}
            <div className="cookie-export">
              <button
                type="button"
                className="btn"
                aria-haspopup="menu"
                aria-expanded={exporting}
                disabled={shown.length === 0}
                onClick={() => setExporting((open) => !open)}
              >
                {picked.length > 0
                  ? t('cookies.exportCount', { count: picked.length })
                  : t('cookies.export')}
              </button>
              {exporting && (
                <MenuList
                  className="menu cookie-export-menu"
                  onClose={() => setExporting(false)}
                  items={cookieExportItems(
                    t,
                    (...args) => void exportTo(picked.length > 0 ? picked : shown, ...args),
                  )}
                />
              )}
            </div>
            <button type="button" className="btn" onClick={onClose}>
              {t('cookies.close')}
            </button>
          </>
        }
      >
        <CookieToolbar
          items={items ?? []}
          filter={filter}
          onFilter={setFilter}
          pages={pages}
          validity={validity}
        />
        {note !== undefined && <p className="hint">{note}</p>}
        {loadFailed ? (
          <p className="notice notice-error cookie-notice" role="alert">
            {t('cookies.loadFailed')}
          </p>
        ) : (
          notice?.kind === 'error' && (
            <p className="notice notice-error cookie-notice" role="alert">
              {notice.text}
            </p>
          )
        )}
        <div className="cookie-list" ref={listRef}>
          {list}
        </div>
        {removed !== null ? (
          <UndoBar
            message={t('cookies.removed', { count: removed })}
            hint=""
            failedText={t('cookies.undoFailed')}
            onUndo={async () => {
              await source.undoRemove()
              await reload()
            }}
            onDismiss={() => setRemoved(null)}
          />
        ) : (
          <TableStatusBar
            total={t('cookies.count', { count: shown.length })}
            selected={picked.length}
            hint={t(readOnly ? 'selection.hintReadOnly' : 'selection.hintRows')}
            message={notice?.kind === 'success' ? notice.text : null}
            onClear={() => setSelection(EMPTY_SELECTION)}
          />
        )}
      </Dialog>
      {(form === 'add' || typeof form === 'object') && form !== null && (
        <CookieFormDialog
          item={form === 'add' ? null : form}
          pageUrl={pageUrl}
          onSave={save}
          onClose={() => setForm(null)}
        />
      )}
      {form === 'import' && (
        <CookieImportDialog
          onText={(text) => source.importText(text)}
          onFile={() => source.importFile()}
          onDone={imported}
          onClose={() => setForm(null)}
        />
      )}
    </>
  )
}
