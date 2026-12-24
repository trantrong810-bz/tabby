import type { AiTabActivity } from '../../shared/types'

/** Tab AI đang dùng, mẫu cho test. */
export function aiTab(patch: Partial<AiTabActivity> = {}): AiTabActivity {
  return {
    browserId: 1,
    pageId: 10,
    name: '#1 (Video 1)',
    kind: 'control',
    action: 'type',
    target: 'Mô tả video',
    stopped: false,
    ...patch,
  }
}
