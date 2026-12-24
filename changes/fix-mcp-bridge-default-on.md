---
bump: patch
release: true
---

## User

- Sửa lỗi Claude Desktop báo MCP đang tắt dù Tabby đã bật sẵn MCP

## Developer

- Stdio bridge treats a missing `mcp.enabled` as on, like `McpController`; only `'0'` means off
