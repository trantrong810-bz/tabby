import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountType, TabState } from '../../../shared/types'
import { typeForUrl } from '../../../shared/type-match'
import { CheckIcon } from './icons'
import { SaveTypeDialog } from './SaveTypeDialog'

export interface SaveAccountProps {
  /** Trình duyệt "Trống" đang xem (`tab.blank` có giá trị). */
  tab: TabState
  types: AccountType[]
  /** Vừa lưu xong (có thể kèm loại mới): App tải lại dữ liệu. */
  onSaved: (accountId: number) => void
  /** Hộp hỏi loại mở/đóng (App ẩn trang web để không che). */
  onPopupChange?: (open: boolean) => void
}

type Page = TabState['pages'][number]

type SaveTarget = { typeId: number } | { name: string; homeUrl: string }

/** Nút "Lưu tài khoản" của tab đang xem trong trình duyệt "Trống"; lưu rồi thì ghi "Đã lưu #17". */
export function SaveAccount({ tab, types, onSaved, onPopupChange }: SaveAccountProps) {
  const page = tab.pages.find((item) => item.id === tab.activePageId)
  if (!page) return null
  return (
    <SaveAccountBody
      key={`${tab.id}:${page.id}`}
      tab={tab}
      page={page}
      types={types}
      onSaved={onSaved}
      onPopupChange={onPopupChange}
    />
  )
}

interface SaveAccountBodyProps {
  tab: TabState
  page: Page
  types: AccountType[]
  onSaved: (accountId: number) => void
  onPopupChange?: (open: boolean) => void
}

interface CreatedType {
  name: string
  id: number
}

function SaveAccountBody({ tab, page, types, onSaved, onPopupChange }: SaveAccountBodyProps) {
  const { t } = useTranslation()
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const createdRef = useRef<CreatedType | null>(null)
  const onPopupChangeRef = useRef(onPopupChange)
  const savedId = tab.blank?.saved[page.id]

  useEffect(() => {
    onPopupChangeRef.current = onPopupChange
  })

  useEffect(() => {
    if (!dialogOpen) return
    onPopupChangeRef.current?.(true)
    return () => {
      onPopupChangeRef.current?.(false)
    }
  }, [dialogOpen])

  const handleClick = async (): Promise<void> => {
    setFailed(false)
    const type = typeForUrl(types, page.url, tab.blank?.typeId)
    if (!type) {
      setDialogOpen(true)
      return
    }
    setSaving(true)
    try {
      const accountId = await window.api.saveAccountFromPage(tab.id, page.id, type.id)
      onSaved(accountId)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const handleDialogSave = async (target: SaveTarget): Promise<void> => {
    let typeId: number
    if ('typeId' in target) {
      typeId = target.typeId
    } else {
      const created = createdRef.current
      if (created && created.name === target.name) {
        typeId = created.id
      } else {
        const type = await window.api.createAccountType({
          name: target.name,
          homeUrl: target.homeUrl,
        })
        createdRef.current = { name: target.name, id: type.id }
        typeId = type.id
      }
    }
    const accountId = await window.api.saveAccountFromPage(tab.id, page.id, typeId)
    setDialogOpen(false)
    onSaved(accountId)
  }

  return (
    <div className="save-account">
      {savedId != null ? (
        <span className="save-account-done">
          <CheckIcon />
          <span>{t('saveAccount.saved', { id: savedId })}</span>
        </span>
      ) : (
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={saving}
          aria-busy={saving || undefined}
          onClick={() => void handleClick()}
        >
          {t('saveAccount.button')}
        </button>
      )}
      {failed && (
        <span role="alert" className="save-account-error">
          {t('saveAccount.failed')}
        </span>
      )}
      {dialogOpen && (
        <SaveTypeDialog
          types={types}
          url={page.url}
          onSave={handleDialogSave}
          onCancel={() => setDialogOpen(false)}
        />
      )}
    </div>
  )
}
