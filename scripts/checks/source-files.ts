import { readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

export const REPO = resolve(import.meta.dirname, '../..')

/** Mọi file code viết tay (không tính file test), đường dẫn tính từ gốc repo, dùng dấu /. */
export function sourceFiles(dirs: string[]): string[] {
  return dirs
    .flatMap((dir) =>
      readdirSync(join(REPO, dir), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(REPO, join(entry.parentPath, entry.name)).replaceAll('\\', '/')),
    )
    .filter((file) => /\.(ts|tsx|mjs|css|cs)$/.test(file) && !/\.test\.\w+$/.test(file))
    .sort()
}
