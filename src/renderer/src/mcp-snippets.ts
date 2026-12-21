// Đoạn cấu hình để chủ dự án dán vào Claude Code / Claude Desktop.

export interface McpSnippets {
  claudeCode: string
  claudeDesktop: string
}

/**
 * Claude Code nói chuyện HTTP trực tiếp (cần token). Claude Desktop chỉ chạy MCP kiểu stdio, nên chạy
 * cầu nối có sẵn trong app (`Tabby.exe --mcp-stdio`); cầu nối tự đọc token trên máy, nên đoạn
 * cấu hình này không chứa token.
 */
export function mcpSnippets(
  url: string,
  token: string,
  bridge: { command: string; args: string[] },
): McpSnippets {
  // --scope user: mọi thư mục trên máy (cả phiên Remote Control) đều thấy Tabby, không chỉ thư mục
  // đang đứng lúc chạy lệnh.
  const claudeCode = `claude mcp add --scope user --transport http tabby ${url} --header "Authorization: Bearer ${token}"`
  const claudeDesktop = JSON.stringify(
    {
      mcpServers: {
        tabby: { command: bridge.command, args: bridge.args },
      },
    },
    null,
    2,
  )
  return { claudeCode, claudeDesktop }
}

/** Che mã khi hiển thị (vẫn sao chép bản thật). */
export const MASKED_TOKEN = '••••••••'
