import type { TFunction } from 'i18next'
import type { AiTabActivity } from '../../shared/types'

export type AiState = 'control' | 'view' | 'stopped'

export function aiState(tab: Pick<AiTabActivity, 'kind' | 'stopped'>): AiState {
  if (tab.stopped) return 'stopped'
  return tab.kind
}

export function aiName(t: TFunction, tab: Pick<AiTabActivity, 'name'>): string {
  return tab.name.trim() ? tab.name : t('sidebar.blank')
}

/** Câu "AI đang làm gì"; `long` kèm tên ô/nút hoặc chữ đang chờ. */
export function aiActionText(t: TFunction, tab: AiTabActivity, long: boolean): string {
  if (tab.stopped) return t('ai.stopped')
  const action = tab.action
  const nameable = action === 'type' || action === 'click' || action === 'wait'
  if (long && tab.target && nameable) {
    return t(`ai.actionOn.${action}`, { target: tab.target })
  }
  return t(`ai.action.${action}`)
}
