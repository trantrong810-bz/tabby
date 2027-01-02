import { useTranslation } from 'react-i18next'

const DATE = { day: '2-digit', month: '2-digit', year: 'numeric' } as const
const TIME = { hour: '2-digit', minute: '2-digit' } as const

const known = new Map<string, readonly Intl.DateTimeFormat[]>()
function formatsOf(locale: string): readonly Intl.DateTimeFormat[] {
  const formats = known.get(locale) ?? [DATE, TIME].map((o) => new Intl.DateTimeFormat(locale, o))
  known.set(locale, formats)
  return formats
}

/** Ngày giờ ở cột Ngày của các bảng tải. */
export function TransferDate({ at }: { at: string }) {
  const { i18n } = useTranslation()
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return null
  return (
    <time dateTime={at}>
      {formatsOf(i18n.language)
        .map((format) => format.format(date))
        .join(' ')}
    </time>
  )
}
