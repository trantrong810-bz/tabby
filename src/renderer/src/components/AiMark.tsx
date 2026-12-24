import { useTranslation } from 'react-i18next'
import type { AiState } from '../ai-text'
import { RobotIcon } from './icons'

/** Icon AI duy nhất: một hình robot, màu cam; đã dừng thì mờ, trạng thái đọc ở nhãn. */
export function AiMark({ state }: { state: AiState }) {
  const { t } = useTranslation()
  const label = t(`ai.state.${state}`)
  return (
    <span className={'ai-mark ' + state} role="img" aria-label={label} title={label}>
      <RobotIcon />
    </span>
  )
}
