// Kênh IPC: Hành vi app, tải về, đo RAM, cập nhật, ngôn ngữ, theme. CHỈ CLAUDE sửa file này.
import { IPC } from '../../shared/ipc-contract'
import {
  ValidationError,
  validateAppBehaviorPatch,
  validateBoolean,
  validateId,
  validateIdList,
} from '../../shared/validation'
import { THEME_CHOICES, isThemeChoice } from '../../shared/theme'
import type { Handle, IpcDeps } from './types'

export function registerApp(
  handle: Handle,
  { metrics, updates, downloads, theme, background }: IpcDeps,
): void {
  handle(IPC.appBehaviorGet, () => background.behavior())
  handle(IPC.appBehaviorSet, (patch) => background.set(validateAppBehaviorPatch(patch)))
  handle(IPC.downloadsList, () => downloads.list())
  handle(IPC.downloadsPause, (id) => downloads.pause(validateId(id)))
  handle(IPC.downloadsResume, (id) => downloads.resume(validateId(id)))
  handle(IPC.downloadsCancel, (id) => downloads.cancel(validateId(id)))
  handle(IPC.downloadsOpen, (id, confirmed) =>
    downloads.open(validateId(id), validateBoolean(confirmed, 'confirmed')),
  )
  handle(IPC.downloadsShowInFolder, (id) => downloads.showInFolder(validateId(id)))
  handle(IPC.downloadsRemove, (ids) => downloads.remove(validateIdList(ids)))
  handle(IPC.downloadsClear, () => downloads.clearFinished())
  handle(IPC.metricsLatest, () => metrics.latest())
  handle(IPC.metricsExportCsv, () => metrics.exportCsv())
  handle(IPC.updatesState, () => updates.state())
  handle(IPC.updatesDownload, () => updates.download())
  handle(IPC.updatesInstall, () => updates.install())
  handle(IPC.updatesCheck, () => updates.check())
  handle(IPC.appVersion, () => updates.version())
  handle(IPC.appSetLanguage, (lang) => {
    if (lang !== 'vi' && lang !== 'en') throw new ValidationError('lang', "must be 'vi' or 'en'")
    updates.setLanguage(lang)
  })
  handle(IPC.themeGet, () => theme.state())
  handle(IPC.themeSet, (choice) => {
    if (!isThemeChoice(choice))
      throw new ValidationError('theme', `must be one of ${THEME_CHOICES.join(', ')}`)
    return theme.set(choice)
  })
  handle(IPC.whatsNewGet, () => updates.whatsNew())
  handle(IPC.whatsNewDismiss, () => updates.dismissWhatsNew())
}
