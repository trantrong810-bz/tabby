import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import beforePack, { BRIDGE_OUT, compileBridge, cscPath } from './bridge.mjs'

describe('bridge build', () => {
  it('points at the compiler that ships with Windows', () => {
    expect(cscPath()).toMatch(/Microsoft\.NET[\\/]Framework64[\\/]v4\.0\.30319[\\/]csc\.exe$/)
    expect(BRIDGE_OUT).toMatch(/out[\\/]bridge[\\/]tabby-mcp\.exe$/)
    expect(typeof beforePack).toBe('function')
  })

  it.runIf(process.platform === 'win32')('compiles a Windows program into a new folder', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bridge-build-'))
    try {
      const out = compileBridge(join(dir, 'new', 'tabby-mcp.exe'))
      expect(readFileSync(out).subarray(0, 2).toString()).toBe('MZ')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it.runIf(process.platform === 'win32')('explains a failed build', () => {
    // Đường dẫn ra là một thư mục có sẵn: csc không ghi được.
    expect(() => compileBridge(tmpdir())).toThrow(/csc failed/)
  })
})
