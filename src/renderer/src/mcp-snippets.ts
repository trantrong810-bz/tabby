// Lệnh/cấu hình để thêm Tabby vào các AI agent có hỗ trợ MCP cục bộ.

/** Agent có hỗ trợ MCP chạy trên máy (chủ dự án: chỉ liệt kê agent hỗ trợ MCP). */
export const MCP_AGENTS = ['claudeCode', 'claudeDesktop', 'codex', 'grok'] as const
export type McpAgent = (typeof MCP_AGENTS)[number]

export type McpSnippets = Record<McpAgent, string>

/** Phần có khoảng trắng hoặc đường dẫn Windows thì bọc ngoặc kép; cờ như `--mcp-stdio` để nguyên. */
function shellPart(part: string): string {
  return /^[\w.:=/-]+$/.test(part) && !part.includes('\\') ? part : `"${part}"`
}

/**
 * Mọi agent chạy cầu nối có sẵn trong app (`Tabby.exe --mcp-stdio`). Cầu nối tự đọc token trên máy,
 * nên lệnh không chứa token: đổi token không phải chạy lại, chép ra cũng không lộ token.
 */
export function mcpSnippets(bridge: { command: string; args: string[] }): McpSnippets {
  const run = [bridge.command, ...bridge.args].map(shellPart).join(' ')
  return {
    // --scope user: mọi thư mục trên máy (cả phiên Remote Control) đều thấy Tabby.
    claudeCode: `claude mcp add --scope user tabby -- ${run}`,
    claudeDesktop: JSON.stringify(
      { mcpServers: { tabby: { command: bridge.command, args: bridge.args } } },
      null,
      2,
    ),
    // Codex CLI, app desktop và tiện ích IDE của OpenAI dùng chung ~/.codex/config.toml.
    codex: `codex mcp add tabby -- ${run}`,
    // Grok Build (xAI), ghi vào ~/.grok/config.toml.
    grok: `grok mcp add tabby -- ${run}`,
  }
}

/** Che mã khi hiển thị (vẫn sao chép bản thật). */
export const MASKED_TOKEN = '••••••••'
