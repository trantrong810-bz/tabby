import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO } from './source-files'

const DIR = join(REPO, 'src/renderer/src')

/** Các file mà styles.css nạp, đúng thứ tự. */
export function styleImports(): string[] {
  const entry = readFileSync(join(DIR, 'styles.css'), 'utf8')
  return [...entry.matchAll(/^@import '\.\/styles\/([\w-]+\.css)';$/gm)].map((m) => m[1]!)
}

export const styleFilesOnDisk = (): string[] => readdirSync(join(DIR, 'styles')).sort()

/** Toàn bộ CSS của app như trình duyệt thấy: các file trong styles/ nối theo thứ tự nạp. */
export function readStyles(): string {
  return styleImports()
    .map((file) => readFileSync(join(DIR, 'styles', file), 'utf8'))
    .join('\n')
}
