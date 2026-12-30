// Hộp mở, lưu file văn bản dùng chung.
import { readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type {
  FileFilter,
  OpenDialogOptions,
  OpenDialogReturnValue,
  SaveDialogOptions,
  SaveDialogReturnValue,
} from 'electron'
import { ValidationError } from '../shared/validation'

export interface FileDialogsDeps {
  open(options: OpenDialogOptions): Promise<OpenDialogReturnValue>
  save(options: SaveDialogOptions): Promise<SaveDialogReturnValue>
  documents(): string // thư mục Tài liệu
}

export interface FileDialogs {
  /** null nếu hủy. Quá cỡ: ValidationError('file', `must be at most ${maxMB} MB`), chưa đọc file. */
  readText(filter: FileFilter, maxMB: number): Promise<string | null>
  /** `content` chỉ chạy sau khi người dùng chọn chỗ lưu. Trả đường dẫn, null nếu hủy. */
  saveText(
    name: string,
    filter: FileFilter,
    content: () => string | Promise<string>,
    options?: { private?: boolean },
  ): Promise<string | null>
}

export function createFileDialogs(deps: FileDialogsDeps): FileDialogs {
  return {
    async readText(filter, maxMB) {
      const result = await deps.open({ properties: ['openFile'], filters: [filter] })
      const path = result.filePaths[0]
      if (result.canceled || !path) return null
      if ((await stat(path)).size > maxMB * 1024 * 1024)
        throw new ValidationError('file', `must be at most ${maxMB} MB`)
      return readFile(path, 'utf8')
    },
    async saveText(name, filter, content, options) {
      const result = await deps.save({
        defaultPath: join(deps.documents(), name),
        filters: [filter],
      })
      if (result.canceled || !result.filePath) return null
      await writeFile(result.filePath, await content(), {
        encoding: 'utf8',
        ...(options?.private && { mode: 0o600 }),
      })
      return result.filePath
    },
  }
}
