import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installBridge } from './bridge-install'

let root: string
let source: string
let dir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'bridge-install-'))
  source = join(root, 'resources', 'tabby-mcp.exe')
  dir = join(root, 'data', 'mcp')
  mkdirSync(join(root, 'resources'))
  writeFileSync(source, 'v1')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('installBridge', () => {
  it('copies the bridge into a folder that does not exist yet', () => {
    expect(installBridge(source, dir)).toBe(join(dir, 'tabby-mcp.exe'))
    expect(readFileSync(join(dir, 'tabby-mcp.exe'), 'utf8')).toBe('v1')
    expect(readdirSync(dir)).toEqual(['tabby-mcp.exe'])
  })

  it('returns null and creates nothing when the app has no bridge', () => {
    expect(installBridge(join(root, 'nope.exe'), dir)).toBeNull()
    expect(existsSync(dir)).toBe(false)
  })

  it('leaves an identical bridge untouched', () => {
    installBridge(source, dir)
    const target = join(dir, 'tabby-mcp.exe')
    utimesSync(target, 1000, 1000)
    expect(installBridge(source, dir)).toBe(target)
    expect(statSync(target).mtimeMs).toBe(1000_000)
  })

  it('replaces an older bridge and clears leftovers, but no other file', () => {
    installBridge(source, dir)
    writeFileSync(join(dir, 'tabby-mcp.1-2.old'), 'old')
    writeFileSync(join(dir, 'tabby-mcp.1-2.tmp'), 'half')
    writeFileSync(join(dir, 'notes.old'), 'keep')
    writeFileSync(source, 'v2')
    expect(installBridge(source, dir)).toBe(join(dir, 'tabby-mcp.exe'))
    expect(readFileSync(join(dir, 'tabby-mcp.exe'), 'utf8')).toBe('v2')
    expect(readdirSync(dir).sort()).toEqual(['notes.old', 'tabby-mcp.exe'])
  })

  it('returns null instead of throwing when the folder cannot be created', () => {
    writeFileSync(join(root, 'data'), 'a file, not a folder')
    expect(installBridge(source, dir)).toBeNull()
  })
})
