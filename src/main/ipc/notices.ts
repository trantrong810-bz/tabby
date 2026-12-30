// Kênh IPC: Chuông thông báo, cảnh báo, theo dõi Muse. CHỈ CLAUDE sửa file này.
import { IPC } from '../../shared/ipc-contract'
import {
  validateActivityIds,
  validateActivityQuery,
  validateAlertKind,
  validateBoolean,
  validateId,
  validateIdList,
} from '../../shared/validation'
import type { Handle, IpcDeps } from './types'

export function registerNotices(handle: Handle, { muse, activity, alerts }: IpcDeps): void {
  handle(IPC.activityList, (query) => activity.list(validateActivityQuery(query)))
  handle(IPC.activitySeen, () => activity.markSeen())
  handle(IPC.activitySetRead, (ids, read) =>
    activity.setRead(validateActivityIds(ids), validateBoolean(read)),
  )
  handle(IPC.activityRemove, (id) => activity.remove(validateId(id)))
  handle(IPC.alertsList, () => alerts.page())
  handle(IPC.alertsDismiss, (kind, id) => alerts.dismiss(validateAlertKind(kind), validateId(id)))
  handle(IPC.alertsToastGet, () => alerts.toasts())
  handle(IPC.alertsToastSet, (enabled) => alerts.setToasts(validateBoolean(enabled)))
  handle(IPC.museList, () => muse.list())
  handle(IPC.museRead, (ids) => muse.request(validateIdList(ids), ['quota', 'chats']))
}
