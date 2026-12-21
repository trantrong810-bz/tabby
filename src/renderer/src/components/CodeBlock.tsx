import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckIcon, CopyIcon } from './icons'

/** Báo "Đã sao chép" trong bấy nhiêu ms rồi trở lại. */
export const COPIED_MS = 2000

export interface CodeBlockProps {
  /** Tên khối (vd "Claude Code"), hiện phía trên và làm nhãn cho trình đọc màn hình. */
  label: string
  /** Chữ hiện trong khối (có thể đã che, vd token). */
  code: string
  /** Chữ được chép; mặc định là `code`. */
  copyText?: string
  onCopy: (text: string) => Promise<void> | void
}

/** Khối mã chỉ đọc, nút sao chép nằm trong khối (góc trên phải). Dòng dài cuộn ngang. */
export function CodeBlock({ label, code, copyText, onCopy }: CodeBlockProps) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async (): Promise<void> => {
    try {
      await onCopy(copyText ?? code)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const name = `${copied ? t('mcp.copied') : t('mcp.copy')}: ${label}`
  return (
    <figure className="code-block" aria-label={label}>
      <figcaption className="code-block-label">{label}</figcaption>
      <div className="code-block-body">
        <pre tabIndex={0} aria-label={label}>
          {code}
        </pre>
        <button
          type="button"
          className={`btn btn-sm code-block-copy${copied ? ' copied' : ''}`}
          aria-label={name}
          title={name}
          onClick={() => void copy()}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
          {copied && <span>{t('mcp.copied')}</span>}
        </button>
      </div>
      <span role="status" className="sr-only">
        {copied ? t('mcp.copied') : ''}
      </span>
    </figure>
  )
}
