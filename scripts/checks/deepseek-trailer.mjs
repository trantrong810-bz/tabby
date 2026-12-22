import { isProtected } from '../ds-task.mjs'

export const SMALL_LINES = 30
export const BIG_FILE_BYTES = 25 * 1024

const GUIDE = 'docs/chien-luoc-ai.md'
const EXTENSIONS = ['.ts', '.tsx', '.mjs']
const TEST_RE = /\.test\.(?:ts|tsx|mjs)$/
const PLAN_RE = /^(docs\/plans\/[^/\s]+\.md) task (\S+), (\d+) tokens$/
const SKIP_SMALL_RE = /^skip small(?::\s*(.+))?$/
const SKIP_BIG_RE = /^skip big-file(?::\s*(.+))?$/
const SKIP_DETAIL_RE = /^skip (failed|no-balance|owner)(?::\s*(.*))?$/

/**
 * File do DeepSeek được phép viết: nằm trong src/ hoặc scripts/, là mã nguồn,
 * không phải test và không nằm trong danh sách bảo vệ.
 * @param {string} path
 * @returns {boolean}
 */
export function isDelegable(path) {
  if (typeof path !== 'string') return false
  if (!path.startsWith('src/') && !path.startsWith('scripts/')) return false
  if (!EXTENSIONS.some((ext) => path.endsWith(ext))) return false
  if (TEST_RE.test(path)) return false
  return !isProtected(path)
}

/**
 * Lấy nội dung sau "DeepSeek:" của mọi dòng bắt đầu đúng bằng "DeepSeek:".
 * @param {string} message
 * @returns {string[]}
 */
export function deepseekLines(message) {
  if (typeof message !== 'string') return []
  const prefix = 'DeepSeek:'
  return message
    .split(/\r?\n/)
    .filter((line) => line.startsWith(prefix))
    .map((line) => line.slice(prefix.length).trim())
}

/**
 * Kiểm tra dòng DeepSeek của một commit. Trả về null nếu hợp lệ, ngược lại là thông báo lỗi.
 * @param {{ subject: string, message: string, files: { path: string, added: number, size: number }[] }} commit
 * @param {(path: string) => boolean} planExists
 * @returns {string | null}
 */
export function checkCommit({ subject, message, files }, planExists) {
  if (subject.startsWith('chore(release): ') || subject.startsWith('Revert "')) return null

  const kept = files.filter((f) => isDelegable(f.path) && f.added > 0)
  if (kept.length === 0) return null

  const lines = deepseekLines(message)
  if (lines.length === 0) {
    const paths = kept.map((f) => f.path).join(', ')
    return `missing "DeepSeek:" line for ${paths} (rule: ${GUIDE})`
  }

  const invalid = (line) => `not a valid DeepSeek line: "${line}"`
  const totalAdded = kept.reduce((sum, f) => sum + f.added, 0)

  for (const line of lines) {
    const plan = PLAN_RE.exec(line)
    if (plan) {
      const [, planPath, , tokenCount] = plan
      if (Number(tokenCount) <= 0) return invalid(line)
      if (!planExists(planPath)) return `plan not found: ${planPath}`
      continue
    }

    if (SKIP_SMALL_RE.test(line)) {
      if (totalAdded > SMALL_LINES) {
        return `not small: ${totalAdded} added lines across delegable files (limit ${SMALL_LINES})`
      }
      continue
    }

    if (SKIP_BIG_RE.test(line)) {
      const small = kept.find((f) => f.size <= BIG_FILE_BYTES)
      if (small) {
        return `not a big file: ${small.path} (${small.size} bytes, limit ${BIG_FILE_BYTES})`
      }
      continue
    }

    const skip = SKIP_DETAIL_RE.exec(line)
    if (skip) {
      const [, reason, detail = ''] = skip
      if (detail.trim().length < 10) {
        return `skip ${reason} needs a detail of at least 10 characters`
      }
      continue
    }

    return invalid(line)
  }

  return null
}
