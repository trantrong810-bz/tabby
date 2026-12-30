// Cookie cho giao diện: đếm, chép, nhập, xuất file. CHỈ CLAUDE sửa: cookie là phiên đăng nhập.
import { formatCookies, parseCookieImport } from '../shared/cookies'
import { NotFoundError } from '../shared/ipc-contract'
import type { Repository } from '../shared/repository-contract'
import type { CookieExportFormat, CookieRecord } from '../shared/types'
import type { BrowserLookup } from './browser-lookup'
import type { createCookieEditor, createCookieReader } from './cookies'
import type { FileDialogs } from './file-dialogs'
import type { CookiesController } from './ipc/types'

/** File cookie nhập vào tối đa 2 MB. */
const MAX_FILE_MB = 2

export interface CookiesControllerDeps {
  repo: Pick<Repository, 'getAccountType' | 'listAccounts'>
  browsers: BrowserLookup
  reader: ReturnType<typeof createCookieReader>
  editor: ReturnType<typeof createCookieEditor>
  files: FileDialogs
  /** Chép vào clipboard, không tự xóa (chủ dự án chọn, 2026-12-20). */
  copy(text: string): void | Promise<void>
}

type CookieText = { text: string; count: number }

export interface CookieFiles {
  /** Hộp lưu file rồi mới đọc cookie và ghi; trả số cookie, null nếu hủy. */
  saveFile(
    name: string,
    format: CookieExportFormat,
    read: () => Promise<CookieText>,
  ): Promise<number | null>
}

export function createCookiesController(
  deps: CookiesControllerDeps,
): CookiesController & CookieFiles {
  const { repo, browsers, reader, editor, files } = deps
  /** Phiên và trang chủ của tài khoản (nút chép ở cột Cookie chỉ lấy cookie của trang chủ). */
  const homeOf = (accountId: number): { uid: string; homeUrl: string } => {
    const home = browsers.resolve(accountId)
    if (accountId < 0 || !home) throw new NotFoundError()
    return home
  }
  const pickFile = async (): Promise<CookieRecord[] | null> => {
    const text = await files.readText(
      { name: 'Cookie (JSON, cookies.txt)', extensions: ['json', 'txt'] },
      MAX_FILE_MB,
    )
    return text === null ? null : parseCookieImport(text)
  }
  const saveFile: CookieFiles['saveFile'] = async (name, format, read) => {
    const ext = format === 'json' ? 'json' : 'txt'
    let saved = 0
    const path = await files.saveText(
      `${name}.${ext}`,
      { name: format === 'json' ? 'JSON' : 'Text', extensions: [ext] },
      async () => {
        const { text, count } = await read()
        saved = count
        return text
      },
    )
    return path === null ? null : saved
  }
  const copy = async ({ text, count }: CookieText): Promise<number> => {
    await deps.copy(text)
    return count
  }
  return {
    pickFile,
    saveFile,
    counts: async (typeId) => {
      const type = repo.getAccountType(typeId)
      if (!type) throw new NotFoundError()
      const out: Record<number, number> = {}
      await Promise.all(
        repo.listAccounts(typeId).map(async (account) => {
          out[account.id] = await reader.count(account.uid, type.homeUrl).catch(() => 0)
        }),
      )
      return out
    },
    copy: async (accountId, format) => {
      const { uid, homeUrl } = homeOf(accountId)
      return copy(await reader.read(uid, homeUrl, format))
    },
    copyToFile: async (accountId, format) => {
      const { uid, homeUrl } = homeOf(accountId)
      return saveFile(`tabby-cookies-${accountId}`, format, () => reader.read(uid, homeUrl, format))
    },
    list: async (id) => editor.list(browsers.uidOf(id)),
    save: async (id, cookie, original) => editor.save(browsers.uidOf(id), cookie, original),
    remove: async (id, keys) => editor.remove(browsers.uidOf(id), keys),
    undoRemove: async (id) => editor.undoRemove(browsers.uidOf(id)),
    importRecords: async (id, records) => editor.importRecords(browsers.uidOf(id), records),
    importFile: async (id) => {
      const uid = browsers.uidOf(id)
      const records = await pickFile()
      return records === null ? null : editor.importRecords(uid, records)
    },
    exportText: async (id, keys, format) =>
      copy(await editor.exportText(browsers.uidOf(id), keys, format)),
    saveRecords: (records, format) =>
      saveFile('tabby-cookies', format, () =>
        Promise.resolve({ text: formatCookies(records, format), count: records.length }),
      ),
    exportFile: async (id, keys, format) => {
      const uid = browsers.uidOf(id)
      return saveFile(`tabby-cookies-${id}`, format, () => editor.exportText(uid, keys, format))
    },
  }
}
