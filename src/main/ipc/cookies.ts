// Kênh IPC: Cookie của tài khoản và của trình duyệt "Trống". CHỈ CLAUDE sửa file này.
import { IPC } from '../../shared/ipc-contract'
import { validateBrowserId, validateId } from '../../shared/validation'
import {
  parseCookieImport,
  validateCookieExportFormat,
  validateCookieKey,
  validateCookieKeys,
  validateCookieRecord,
  validateCookieRecords,
} from '../../shared/cookies'
import type { Handle, IpcDeps } from './types'

export function registerCookies(handle: Handle, { cookies }: IpcDeps): void {
  handle(IPC.accountsCookieCounts, (typeId) => cookies.counts(validateId(typeId, 'typeId')))
  handle(IPC.accountsCopyCookies, (id, format) =>
    cookies.copy(validateId(id), validateCookieExportFormat(format)),
  )
  handle(IPC.accountsSaveCookies, (id, format) =>
    cookies.copyToFile(validateId(id), validateCookieExportFormat(format)),
  )
  // Hộp Cookie mở được cả ở trình duyệt "Trống" (id âm).
  handle(IPC.cookiesList, (id) => cookies.list(validateBrowserId(id)))
  handle(IPC.cookiesSave, (id, cookie, original) =>
    cookies.save(
      validateBrowserId(id),
      validateCookieRecord(cookie),
      original === null || original === undefined ? null : validateCookieKey(original),
    ),
  )
  handle(IPC.cookiesRemove, (id, keys) =>
    cookies.remove(validateBrowserId(id), validateCookieKeys(keys)),
  )
  handle(IPC.cookiesUndoRemove, (id) => cookies.undoRemove(validateBrowserId(id)))
  handle(IPC.cookiesImportText, (id, text) =>
    cookies.importRecords(validateBrowserId(id), parseCookieImport(text)),
  )
  handle(IPC.cookiesImportFile, (id) => cookies.importFile(validateBrowserId(id)))
  handle(IPC.cookiesExportText, (id, keys, format) =>
    cookies.exportText(
      validateBrowserId(id),
      validateCookieKeys(keys),
      validateCookieExportFormat(format),
    ),
  )
  handle(IPC.cookiesExportFile, (id, keys, format) =>
    cookies.exportFile(
      validateBrowserId(id),
      validateCookieKeys(keys),
      validateCookieExportFormat(format),
    ),
  )
  handle(IPC.cookiesPickFile, () => cookies.pickFile())
  handle(IPC.cookiesSaveRecordsFile, (records, format) =>
    cookies.saveRecords(validateCookieRecords(records), validateCookieExportFormat(format)),
  )
}
