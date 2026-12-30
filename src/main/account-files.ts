// Nhập và xuất tài khoản bằng file CSV: nối với hộp chọn file, clipboard, cookie của phiên.
// CHỈ CLAUDE sửa: đi qua mật khẩu chữ thường và cookie.
import { clipboard, session } from 'electron'
import { randomUUID } from 'node:crypto'
import { MAX_IMPORT_FILE_BYTES } from '../shared/account-import'
import type { Repository } from '../shared/repository-contract'
import { createAccountExporter } from './account-export'
import { createAccountImporter, type AccountImporter } from './account-import'
import type { ClipboardGuard } from './clipboard'
import type { createCookiesController } from './cookies-controller'
import type { createCookieEditor } from './cookies'
import type { FileDialogs } from './file-dialogs'
import type { AccountExportController } from './ipc/types'
import { partitionFor } from './partitions'
import type { AccountSecrets } from './secrets'
import type { Security } from './security'
import type { Vault } from './vault'

const IMPORT_MB = MAX_IMPORT_FILE_BYTES / 1024 / 1024
const CSV = { name: 'CSV', extensions: ['csv'] }

export interface AccountFilesDeps {
  repo: Repository
  files: FileDialogs
  security: Pick<Security, 'setSecrets' | 'verifyPin'>
  vault: Pick<Vault, 'retryAfterMs'>
  secrets: Pick<AccountSecrets, 'reveal'>
  clipboardGuard: ClipboardGuard
  cookies: Pick<ReturnType<typeof createCookiesController>, 'pickFile' | 'saveFile'>
  editor: Pick<ReturnType<typeof createCookieEditor>, 'importRecords'>
  /** Bỏ hẳn tài khoản vừa tạo dở, không để lại trong Thùng rác hay nhật ký. */
  discardAccount(accountId: number): void
  language(): 'vi' | 'en'
  changed(): void
}

export function setupAccountFiles(deps: AccountFilesDeps): {
  importer: AccountImporter
  exporter: AccountExportController
} {
  const { repo, files, security, cookies } = deps
  const importer = createAccountImporter({
    listTypes: () => repo.listAccountTypes(),
    listAccounts: () => repo.listAccounts(),
    readCookies: async (uid) =>
      (await session.fromPartition(partitionFor(uid)).cookies.get({})).map((c) => ({
        name: c.name,
        value: c.value,
        domain: c.domain ?? '',
      })),
    createAccount: (input) => repo.createAccount(input),
    setPassword: (accountId, password) => {
      security.setSecrets(accountId, { password })
    },
    discardAccount: (accountId) => deps.discardAccount(accountId),
    importCookies: (uid, records) => deps.editor.importRecords(uid, records),
    readImportFile: () =>
      files.readText({ name: 'CSV, TSV', extensions: ['csv', 'tsv', 'txt'] }, IMPORT_MB),
    saveSampleFile: async (text) => {
      const name =
        deps.language() === 'vi'
          ? 'tabby-mau-nhap-tai-khoan.csv'
          : 'tabby-account-import-sample.csv'
      return (await files.saveText(name, CSV, () => text)) !== null
    },
    // Dòng lỗi có mật khẩu: chép như bí mật, tự xóa sau 30 giây (như chép mật khẩu).
    writeClipboard: (text) => deps.clipboardGuard.copy(text),
    // Cookie của dòng: như hộp Cookie của tài khoản, clipboard không tự xóa.
    copyCookieText: (text) => clipboard.writeText(text),
    readCookieFile: () => cookies.pickFile(),
    saveCookieFile: (name, format, read) => cookies.saveFile(name, format, read),
    language: () => deps.language(),
    newSessionId: () => randomUUID(),
    changed: () => deps.changed(),
  })
  const exporter = createAccountExporter({
    listTypes: () => repo.listAccountTypes(),
    listAccounts: () => repo.listAccounts(),
    readPassword: (accountId) => deps.secrets.reveal(accountId, 'password'),
    readCookies: async (uid) => session.fromPartition(partitionFor(uid)).cookies.get({}),
    verifyPin: (pin) => security.verifyPin(pin),
    retryAfterMs: () => deps.vault.retryAfterMs(),
    writeExportFile: async (text) => {
      const stamp = new Date().toISOString().slice(0, 10)
      const name =
        deps.language() === 'vi' ? `tabby-tai-khoan-${stamp}.csv` : `tabby-accounts-${stamp}.csv`
      // Có mật khẩu chữ thường: chỉ người dùng hiện tại đọc được (như file proxy).
      return (await files.saveText(name, CSV, () => text, { private: true })) !== null
    },
    language: () => deps.language(),
  })
  return { importer, exporter }
}
