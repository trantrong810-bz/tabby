import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ValidationError } from '../shared/validation'
import { createFileDialogs } from './file-dialogs'

const filter = { name: 'CSV', extensions: ['csv'] }

describe('createFileDialogs', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'tabby-dialogs-'))
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  function setup(picked: string | null) {
    const open = vi.fn(() =>
      Promise.resolve({ canceled: !picked, filePaths: picked ? [picked] : [] }),
    )
    const save = vi.fn(() => Promise.resolve({ canceled: !picked, filePath: picked ?? '' }))
    const dialogs = createFileDialogs({ open, save, documents: () => dir })
    return { dialogs, open, save }
  }

  it('đọc file đã chọn', async () => {
    const path = join(dir, 'a.csv')
    await writeFile(path, 'tên,mật', 'utf8')
    const { dialogs, open } = setup(path)
    expect(await dialogs.readText(filter, 1)).toBe('tên,mật')
    expect(open).toHaveBeenCalledWith({ properties: ['openFile'], filters: [filter] })
  })

  it('hủy hộp mở trả null', async () => {
    expect(await setup(null).dialogs.readText(filter, 1)).toBeNull()
  })

  it('file quá cỡ thì báo lỗi', async () => {
    const path = join(dir, 'big.csv')
    await writeFile(path, Buffer.alloc(1024 * 1024 + 1))
    const result = setup(path).dialogs.readText(filter, 1)
    await expect(result).rejects.toThrow(ValidationError)
    await expect(result).rejects.toThrow('file: must be at most 1 MB')
  })

  it('lưu nội dung và trả đường dẫn', async () => {
    const path = join(dir, 'out.csv')
    const { dialogs, save } = setup(path)
    expect(await dialogs.saveText('mau.csv', filter, () => 'xin chào')).toBe(path)
    expect(await readFile(path, 'utf8')).toBe('xin chào')
    expect(save).toHaveBeenCalledWith({ defaultPath: join(dir, 'mau.csv'), filters: [filter] })
  })

  it('hủy hộp lưu thì không chạy content', async () => {
    const content = vi.fn(() => 'x')
    expect(await setup(null).dialogs.saveText('mau.csv', filter, content)).toBeNull()
    expect(content).not.toHaveBeenCalled()
  })

  it.skipIf(process.platform === 'win32')('private ghi file quyền 600', async () => {
    const path = join(dir, 'secret.csv')
    await setup(path).dialogs.saveText('s.csv', filter, () => Promise.resolve('x'), {
      private: true,
    })
    expect((await stat(path)).mode & 0o777).toBe(0o600)
  })
})
