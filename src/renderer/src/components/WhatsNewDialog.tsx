import { useTranslation } from 'react-i18next'
import type { WhatsNew } from '../../../shared/types'
import { Dialog } from './Dialog'

interface WhatsNewDialogProps {
  whatsNew: WhatsNew
  onClose: () => void
}

/** Màn "Có gì mới": hiện một lần sau khi cập nhật lên version mới. */
export function WhatsNewDialog({ whatsNew, onClose }: WhatsNewDialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog
      title={t('whatsNew.title', { version: whatsNew.version })}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="primary" onClick={onClose}>
            {t('whatsNew.close')}
          </button>
        </>
      }
    >
      <ul className="release-notes">
        {whatsNew.notes.map((note, i) => (
          <li key={i}>{note}</li>
        ))}
      </ul>
    </Dialog>
  )
}
