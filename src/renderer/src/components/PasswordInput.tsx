import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type InputHTMLAttributes,
} from 'react'
import { useTranslation } from 'react-i18next'
import { EyeIcon, EyeOffIcon } from './icons'

/** Chấm hiện thay cho mật khẩu đã lưu (không phải độ dài thật). */
export const SAVED_DOTS = '••••••••'

export interface PasswordInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue' | 'onChange'
> {
  /** null = đã có mật khẩu lưu và chưa ai sửa. */
  value: string | null
  onChange: (value: string) => void
  /** Lấy mật khẩu đã lưu, chỉ gọi khi bấm nút mắt lúc `value` null. */
  onReveal?: () => Promise<string | null>
}

/** Ô mật khẩu dùng ở mọi nơi: che bằng chấm, nút mắt để hiện/ẩn. */
export function PasswordInput({ value, onChange, onReveal, onFocus, ...rest }: PasswordInputProps) {
  const { t } = useTranslation()
  const [revealed, setRevealed] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)

  const mountedRef = useRef(false)
  const valueRef = useRef(value)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    valueRef.current = value
  }, [value])

  const canShow = value !== null || saved !== null
  const showing = revealed && canShow
  const displayed = value ?? saved ?? SAVED_DOTS
  const label = showing ? t('password.hide') : t('password.show')

  async function revealSaved(reveal: () => Promise<string | null>) {
    setLoading(true)
    setError(false)
    try {
      const result = await reveal()
      if (!mountedRef.current) return
      setLoading(false)
      if (valueRef.current !== null) return
      if (result === null) {
        setError(true)
        return
      }
      setSaved(result)
      setRevealed(true)
    } catch {
      if (!mountedRef.current) return
      setLoading(false)
      if (valueRef.current !== null) return
      setError(true)
    }
  }

  function handleEyeClick() {
    if (showing) {
      setRevealed(false)
      return
    }
    if (value !== null || saved !== null) {
      setRevealed(true)
      return
    }
    if (loading || !onReveal) return
    void revealSaved(onReveal)
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setError(false)
    const raw = event.target.value
    if (value === null && saved === null) {
      onChange(raw.split('•').join(''))
    } else {
      onChange(raw)
    }
  }

  function handleFocus(event: FocusEvent<HTMLInputElement>) {
    if (value === null && saved === null) event.currentTarget.select()
    onFocus?.(event)
  }

  return (
    <div className="password-field">
      <input
        {...rest}
        type={showing ? 'text' : 'password'}
        value={displayed}
        onChange={handleChange}
        onFocus={handleFocus}
        autoComplete="new-password"
        spellCheck={false}
      />
      <button
        type="button"
        className="btn btn-icon btn-sm password-eye"
        aria-label={label}
        title={label}
        disabled={loading}
        onClick={handleEyeClick}
      >
        {showing ? <EyeOffIcon /> : <EyeIcon />}
      </button>
      {error && (
        <p className="field-error" role="alert">
          {t('password.failed')}
        </p>
      )}
    </div>
  )
}
