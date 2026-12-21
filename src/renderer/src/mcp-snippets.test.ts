import { describe, expect, it } from 'vitest'
import { mcpSnippets } from './mcp-snippets'

const bridge = {
  command: 'C:\\Users\\u\\AppData\\Local\\Programs\\Tabby\\Tabby.exe',
  args: ['--mcp-stdio'],
}

describe('mcpSnippets', () => {
  it('builds a Claude Code command with the token', () => {
    const s = mcpSnippets('http://127.0.0.1:47821/mcp', 'abc', bridge)
    expect(s.claudeCode).toBe(
      'claude mcp add --scope user --transport http tabby http://127.0.0.1:47821/mcp --header "Authorization: Bearer abc"',
    )
  })

  it('points Claude Desktop at the built-in bridge, without the token or npx', () => {
    const s = mcpSnippets('http://127.0.0.1:47821/mcp', 'secret-token', bridge)
    expect(JSON.parse(s.claudeDesktop)).toEqual({
      mcpServers: { tabby: { command: bridge.command, args: ['--mcp-stdio'] } },
    })
    expect(s.claudeDesktop).not.toContain('secret-token')
    expect(s.claudeDesktop).not.toContain('npx')
  })
})
