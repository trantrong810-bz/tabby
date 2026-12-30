// Kênh IPC: Nhập tài khoản từ CSV, xuất tài khoản ra CSV. CHỈ CLAUDE sửa file này.
import { ValidationError, validateId, validatePinAttempt } from '../../shared/validation'
import {
  MAX_IMPORT_ROWS,
  validateImportReasons,
  validateImportSessionId,
} from '../../shared/account-import'
import { IPC } from '../../shared/ipc-contract'
import {
  parseCookieImport,
  validateCookieExportFormat,
  validateCookieIds,
  validateCookieRecord,
} from '../../shared/cookies'
import { validateExportIds } from '../../shared/account-export'
import type { Handle, IpcDeps } from './types'

/** Số thứ tự dòng của phiên nhập: 1–5000. */
function validateImportIndex(v: unknown): number {
  const index = validateId(v, 'index')
  if (index > MAX_IMPORT_ROWS) throw new ValidationError('index', 'is out of range')
  return index
}

export function registerAccountFiles(
  handle: Handle,
  { accountImport, accountExport }: IpcDeps,
): void {
  // Nhập tài khoản: chữ dán vào kiểm tra cỡ trong parser (≤ 20 MB); dòng là số thứ tự 1–5000.
  handle(IPC.accountImportPreviewText, (text) => {
    if (typeof text !== 'string') throw new ValidationError('text', 'must be a string')
    return accountImport.previewText(text)
  })
  handle(IPC.accountImportPreviewFile, () => accountImport.previewFile())
  handle(IPC.accountImportCookies, (sessionId, index) =>
    accountImport.cookies(validateImportSessionId(sessionId), validateImportIndex(index)),
  )
  // Hộp Cookie của một dòng chưa nhập: cookie kiểm tra như ở hộp Cookie của tài khoản.
  handle(IPC.accountImportCookieSave, (sessionId, index, cookie, id) =>
    accountImport.saveCookie(
      validateImportSessionId(sessionId),
      validateImportIndex(index),
      validateCookieRecord(cookie),
      id === null || id === undefined ? null : validateId(id),
    ),
  )
  handle(IPC.accountImportCookiesRemove, (sessionId, index, ids) =>
    accountImport.removeCookies(
      validateImportSessionId(sessionId),
      validateImportIndex(index),
      validateCookieIds(ids),
    ),
  )
  handle(IPC.accountImportCookiesUndoRemove, (sessionId, index) =>
    accountImport.undoRemoveCookies(validateImportSessionId(sessionId), validateImportIndex(index)),
  )
  handle(IPC.accountImportCookiesImportText, (sessionId, index, text) =>
    accountImport.addCookies(
      validateImportSessionId(sessionId),
      validateImportIndex(index),
      parseCookieImport(text),
    ),
  )
  handle(IPC.accountImportCookiesImportFile, (sessionId, index) =>
    accountImport.addCookiesFile(validateImportSessionId(sessionId), validateImportIndex(index)),
  )
  handle(IPC.accountImportCookiesExportText, (sessionId, index, ids, format) =>
    accountImport.exportCookiesText(
      validateImportSessionId(sessionId),
      validateImportIndex(index),
      validateCookieIds(ids),
      validateCookieExportFormat(format),
    ),
  )
  handle(IPC.accountImportCookiesExportFile, (sessionId, index, ids, format) =>
    accountImport.exportCookiesFile(
      validateImportSessionId(sessionId),
      validateImportIndex(index),
      validateCookieIds(ids),
      validateCookieExportFormat(format),
    ),
  )
  handle(IPC.accountImportRow, (sessionId, index) =>
    accountImport.importRow(validateImportSessionId(sessionId), validateImportIndex(index)),
  )
  handle(IPC.accountImportCopyErrors, (sessionId, reasons) =>
    accountImport.copyErrors(validateImportSessionId(sessionId), validateImportReasons(reasons)),
  )
  handle(IPC.accountImportSaveSample, () => accountImport.saveSample())
  handle(IPC.accountImportDiscard, (sessionId) =>
    accountImport.discard(validateImportSessionId(sessionId)),
  )
  handle(IPC.accountsExportFile, (ids, pin) =>
    accountExport.exportFile(validateExportIds(ids), pin === null ? null : validatePinAttempt(pin)),
  )
}
