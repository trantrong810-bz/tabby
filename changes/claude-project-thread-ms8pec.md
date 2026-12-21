---
bump: minor
---

## User

- Lần đầu mở app có màn chào giới thiệu Tabby và 3 bước bắt đầu.
- Kết nối cho AI (MCP) bật sẵn; loại tài khoản Muse được bật sẵn cho AI thấy và thao tác trên trang. Nếu bạn đã tự tắt kết nối cho AI thì app giữ nguyên.
- Các chip loại tài khoản trong bộ lọc có icon của loại đứng trước tên, giống thanh bên.
- Chọn được màu cho icon của loại tài khoản (9 màu có sẵn hoặc màu tùy ý), hiển thị giống avatar chữ của Microsoft Teams: nền nhạt, nét đậm cùng màu; ở thanh bên tối thì ngược lại.
- Loại Gmail hiện đúng icon Gmail thay cho chữ G của Google; icon tự động của các loại được lấy lại một lần.

## Developer

- McpController: `mcp.enabled` defaults to on when unset; an explicit '0' stays off.
- Migration 14: Muse type gets `mcp_enabled = 1`, `mcp_page_control = 1`; `migrate()` runs `ensureColumns` before migrations from 13 on (user_version drift from other branches).
- Renderer: `IntroScreen` + `src/renderer/src/assets/intro.svg`, shown when no tab is open during the first launch only (`takeFirstLaunch`, localStorage `tabby.introSeen`).
- FilterPanel: optional `icon` per option; account type filter chips and active type chips (Sidebar, AccountsScreen) show `TypeIcon` before the name.
- Icon color: `account_types.icon_bg` (migration 15), `setAccountTypeIconBg` IPC (`validateIconBg`, `#rrggbb` lower-cased), Teams/Fluent-style tile in `TypeIcon` (CSS vars `--tile-light-*`/`--tile-dark-*`, `.theme-sidebar` uses the dark pair), tones from `tileTones` in `icon-colors.ts` (contrast ≥ 4.5:1); custom color saves debounced 250 ms.
- Favicons: `fetchText` returns the final URL; when the home page redirects to another host, try the home host `/favicon.ico` first (Gmail); `pngFromIco` decodes PNG-in-ICO favicons directly. Migration 16 clears `auto_icon` once to refetch.
