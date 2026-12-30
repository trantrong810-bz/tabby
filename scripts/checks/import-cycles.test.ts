import { readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { REPO, sourceFiles } from './source-files'

// Vòng import lúc chạy làm thứ tự nạp module khó đoán (biến còn undefined). `import type` không tính:
// nó biến mất sau khi biên dịch.

const files = sourceFiles(['src']).filter((file) => /\.tsx?$/.test(file))
const known = new Set(files)

/** Các file mà `source` nạp lúc chạy (bỏ thư viện và import chỉ để lấy kiểu). */
function runtimeImports(file: string, source: string): string[] {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest)
  const found: string[] = []
  for (const node of ast.statements) {
    const isImport = ts.isImportDeclaration(node)
    if (!isImport && !ts.isExportDeclaration(node)) continue
    if (!node.moduleSpecifier || !ts.isStringLiteral(node.moduleSpecifier)) continue
    const clause = isImport ? node.importClause : node
    const named = isImport ? node.importClause?.namedBindings : node.exportClause
    const onlyTypes =
      (isImport ? node.importClause?.isTypeOnly : node.isTypeOnly) ||
      (!(isImport && node.importClause?.name) &&
        !!named &&
        (ts.isNamedImports(named) || ts.isNamedExports(named)) &&
        named.elements.length > 0 &&
        named.elements.every((element) => element.isTypeOnly))
    if (clause && onlyTypes) continue
    const target = node.moduleSpecifier.text
    if (!target.startsWith('.')) continue
    const base = posix.join(posix.dirname(file), target)
    const hit = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((p) => known.has(p))
    if (hit) found.push(hit)
  }
  return found
}

function findCycle(graph: Map<string, string[]>): string[] | null {
  const done = new Set<string>()
  const path: string[] = []
  const visit = (file: string): string[] | null => {
    if (path.includes(file)) return [...path.slice(path.indexOf(file)), file]
    if (done.has(file)) return null
    path.push(file)
    for (const next of graph.get(file) ?? []) {
      const cycle = visit(next)
      if (cycle) return cycle
    }
    path.pop()
    done.add(file)
    return null
  }
  for (const file of graph.keys()) {
    const cycle = visit(file)
    if (cycle) return cycle
  }
  return null
}

describe('import cycles', () => {
  const graph = new Map(
    files.map((file) => [file, runtimeImports(file, readFileSync(join(REPO, file), 'utf8'))]),
  )

  it('reads the real imports', () => {
    expect(graph.get('src/main/index.ts')).toContain('src/main/ipc.ts')
    const sample = (code: string): string[] => runtimeImports('src/main/x.ts', code)
    expect(sample("import type { A } from './ipc'")).toEqual([])
    expect(sample("import { type A } from './ipc'")).toEqual([])
    expect(sample("import { type A, b } from './ipc'")).toEqual(['src/main/ipc.ts'])
    expect(sample("import './ipc'")).toEqual(['src/main/ipc.ts'])
    expect(sample("export * from './ipc'")).toEqual(['src/main/ipc.ts'])
  })

  it('finds a cycle when there is one', () => {
    expect(
      findCycle(
        new Map([
          ['a', ['b']],
          ['b', ['c']],
          ['c', ['b']],
        ]),
      ),
    ).toEqual(['b', 'c', 'b'])
  })

  it('src/ has none', () => {
    expect(findCycle(graph)).toBeNull()
  })
})
