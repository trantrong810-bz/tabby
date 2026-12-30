import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REPO, sourceFiles } from './source-files'

// Chặn file lớn thêm (docs/plans/refactor.md). File mới tối đa LIMIT dòng. File vượt sẵn có mức riêng ở
// BASELINE: chỉ được giảm. Đỏ vì vượt mức: tách file, đừng nâng số. Đỏ vì đã giảm nhiều: hạ số xuống.
const LIMIT = 600
/** Được thấp hơn mức chừng này dòng mà chưa phải hạ mức, để sửa vặt không phải đụng file này. */
const SLACK = 50

const BASELINE: Record<string, number> = {
  'scripts/e2e/theo-doi-muse.mjs': 665,
  'src/main/index.ts': 1838,
  'src/main/ipc.ts': 874,
  'src/main/mcp/manage-tools.ts': 849,
  'src/main/mcp/tools.ts': 873,
  'src/main/repository.ts': 682,
  'src/main/tabs.ts': 1226,
  'src/renderer/src/App.tsx': 1113,
  'src/renderer/src/components/AccountsScreen.tsx': 1028,
  'src/renderer/src/components/ProxiesScreen.tsx': 713,
  'src/renderer/src/components/Sidebar.tsx': 933,
  'src/renderer/src/styles.css': 6358,
  'src/shared/ipc-contract.ts': 827,
  'src/shared/types.ts': 783,
  'src/shared/validation.ts': 708,
}

const sizes = new Map(
  sourceFiles(['src', 'scripts', 'native']).map((file) => [
    file,
    readFileSync(join(REPO, file), 'utf8').trimEnd().split('\n').length,
  ]),
)

describe('file size', () => {
  it('no file grows past its limit', () => {
    const over = [...sizes]
      .filter(([file, lines]) => lines > (BASELINE[file] ?? LIMIT))
      .map(([file, lines]) => `${file}: ${lines} dòng, tối đa ${BASELINE[file] ?? LIMIT}`)
    expect(over).toEqual([])
  })

  it('the baseline follows files down', () => {
    const stale = Object.entries(BASELINE)
      .filter(([file, max]) => {
        const lines = sizes.get(file) ?? 0
        return lines <= LIMIT || lines < max - SLACK
      })
      .map(
        ([file]) => `${file}: giờ ${sizes.get(file) ?? 0} dòng, hạ hoặc bỏ mức ${BASELINE[file]}`,
      )
    expect(stale).toEqual([])
  })
})
