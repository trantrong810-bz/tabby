import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { accountShortName } from '../../../shared/account-name'
import type { Account, AccountType } from '../../../shared/types'
import { TYPE_SLOT, TypeText } from '../components/TypeText'
import { UndoBar } from '../components/UndoBar'

export interface UndoableTrashOptions {
  reload: () => Promise<void>
  /** Các tài khoản vừa vào Thùng rác: bỏ khỏi lựa chọn. */
  onTrashed: (ids: number[]) => void
}

/** Xóa = chuyển vào Thùng rác, không hỏi lại; thanh ở đáy thanh bên cho "Hoàn tác" (mục 5A). */
export function useUndoableTrash({ reload, onTrashed }: UndoableTrashOptions) {
  const { t } = useTranslation()
  const [undo, setUndo] = useState<{
    id: number
    message: string
    /** Câu có icon loại, hiện thay cho `message`. */
    content?: ReactNode
    restore: () => Promise<unknown>
  } | null>(null)
  const showUndo = (message: string, restore: () => Promise<unknown>, content?: ReactNode): void =>
    setUndo((prev) => ({ id: (prev?.id ?? 0) + 1, message, content, restore }))
  const trashAccounts = async (list: Account[]): Promise<void> => {
    if (list.length === 0) return
    const ids = list.map((a) => a.id)
    await window.api.removeAccounts(ids)
    onTrashed(ids)
    void reload()
    showUndo(
      list.length === 1
        ? t('undo.account', { name: accountShortName(list[0]!) })
        : t('undo.many', { count: list.length }),
      async () => {
        await window.api.restoreAccounts(ids)
        await reload()
      },
    )
  }
  const trashType = async (type: AccountType): Promise<void> => {
    await window.api.removeAccountType(type.id)
    void reload()
    showUndo(
      t('undo.type', { name: type.name }),
      async () => {
        await window.api.restoreAccountType(type.id)
        await reload()
      },
      <TypeText text={t('undo.type', { name: TYPE_SLOT })} type={type} />,
    )
  }

  const undoBar = undo && (
    <UndoBar
      key={undo.id}
      message={undo.message}
      content={undo.content}
      onUndo={undo.restore}
      onDismiss={() => setUndo(null)}
    />
  )

  return { trashAccounts, trashType, undoBar }
}
