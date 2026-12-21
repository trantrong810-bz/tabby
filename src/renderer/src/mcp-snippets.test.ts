import { describe, expect, it } from 'vitest'
import { MCP_AGENTS, mcpSnippets } from './mcp-snippets'

const bridge = {
  command: 'C:\\Users\\u\\AppData\\Local\\Programs\\Tabby\\Tabby.exe',
  args: ['--mcp-stdio'],
}
const exe = '"C:\\Users\\u\\AppData\\Local\\Programs\\Tabby\\Tabby.exe" --mcp-stdio'

describe('mcpSnippets', () => {
  it('offers only agents that support local MCP servers', () => {
    expect(MCP_AGENTS).toEqual(['claudeCode', 'claudeDesktop', 'codex', 'grok'])
  })

  it('adds Tabby through the built-in bridge for every agent, never with the token', () => {
    const s = mcpSnippets(bridge)
    expect(s.claudeCode).toBe(`claude mcp add --scope user tabby -- ${exe}`)
    expect(s.codex).toBe(`codex mcp add tabby -- ${exe}`)
    expect(s.grok).toBe(`grok mcp add tabby -- ${exe}`)
    expect(JSON.parse(s.claudeDesktop)).toEqual({
      mcpServers: { tabby: { command: bridge.command, args: ['--mcp-stdio'] } },
    })
    expect(s.claudeDesktop).not.toContain('npx')
  })

  it('quotes every part that has spaces (running from source)', () => {
    const s = mcpSnippets({ command: 'C:\\dev\\electron.exe', args: ['D:\\my app', '--mcp-stdio'] })
    expect(s.codex).toBe('codex mcp add tabby -- "C:\\dev\\electron.exe" "D:\\my app" --mcp-stdio')
  })
})
