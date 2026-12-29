---
bump: minor
---

## User

- Claude và các AI agent không còn mất kết nối mỗi khi Tabby cập nhật; mở Claude trước hay mở Tabby trước đều được
- Để dùng cách kết nối mới, vào Cài đặt › MCP cho AI, chép lại lệnh kết nối cho agent của bạn một lần

## Developer

- Add native/tabby-mcp.cs, a standalone stdio bridge compiled with the csc.exe that ships with Windows in the electron-builder beforePack hook (scripts/build/bridge.mjs) and packed as resources/tabby-mcp.exe
- Copy it to <userData>/mcp/ on start (src/main/bridge-install.ts), outside the install folder, so the NSIS updater no longer kills it; a running copy is renamed and replaced
- Answer initialize, tools/list and ping while Tabby is closed and send notifications/tools/list_changed when it opens; hold unsent requests up to 45 seconds during an update
- Keep `Tabby.exe --mcp-stdio` for existing configurations
