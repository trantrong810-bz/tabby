import { useTranslation } from 'react-i18next'
import { accountShortName } from '../../../shared/account-name'
import type { Account, PageState } from '../../../shared/types'
import { Dialog } from './Dialog'

export interface UnsavedTabsDialogProps {
  /** Các tab chưa lưu (từ 1). */
  pages: PageState[]
  /** Tài khoản sắp đổi sang; null là đang đóng trình duyệt. */
  switchTo: Account | null
  onConfirm: () => void
  onCancel: () => void
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

function tabLabel(page: PageState): string {
  const title = page.title.trim()
  const hostname = hostnameOf(page.url)
  if (title !== '' && hostname !== '') return `${title} (${hostname})`
  return title !== '' ? title : hostname
}

/** Hỏi trước khi đóng hoặc đổi tài khoản của trình duyệt "Trống" còn tab chưa lưu. */
export function UnsavedTabsDialog({
  pages,
  switchTo,
  onConfirm,
  onCancel,
}: UnsavedTabsDialogProps) {
  const { t } = useTranslation()
  const title =
    switchTo === null
      ? t('unsavedTabs.closeTitle')
      : t('unsavedTabs.switchTitle', { name: accountShortName(switchTo) })

  return (
    <Dialog
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm}>
            {t(switchTo === null ? 'unsavedTabs.close' : 'unsavedTabs.switch')}
          </button>
        </>
      }
    >
      <p>{t('unsavedTabs.message')}</p>
      <ul className="unsaved-tabs">
        {pages.map((page) => (
          <li key={page.id}>{tabLabel(page)}</li>
        ))}
      </ul>
    </Dialog>
  )
}
