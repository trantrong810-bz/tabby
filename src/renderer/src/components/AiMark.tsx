import { useTranslation } from 'react-i18next'
import type { AiState } from '../ai-text'
import { EyeIcon, RobotIcon, StopIcon } from './icons'

const ICONS = { control: RobotIcon, view: EyeIcon, stopped: StopIcon }

/** Icon trạng thái AI: robot (điều khiển), mắt (chỉ xem), vòng gạch chéo (đã dừng). */
export function AiMark({ state }: { state: AiState }) {
  const { t } = useTranslation()
  const label = t(`ai.state.${state}`)
  const Icon = ICONS[state]
  return (
    <span className={'ai-mark ' + state} role="img" aria-label={label} title={label}>
      <Icon />
    </span>
  )
}
