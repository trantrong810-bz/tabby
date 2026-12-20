---
bump: minor
---

## User

- Ô địa chỉ của trang phụ: gõ chữ không phải địa chỉ (ví dụ `giá vàng`) thì tìm trên Google
- Ô địa chỉ giống Chrome: bấm vào là chọn hết, Esc trả lại địa chỉ cũ, Ctrl+L, F6 hoặc Alt+D để nhảy vào ô
- Gõ tới đâu gợi ý tới đó: trang đã vào của chính tài khoản đó và gợi ý tìm kiếm của Google; mũi tên lên/xuống để chọn
- Ổ khóa khi trang dùng https, chữ "Không an toàn" khi không; tên miền in đậm, phần còn lại mờ
- Alt+Enter mở kết quả thành trang mới của tài khoản; chuột phải có "Dán và đi tới"
- Trang chủ vẫn khóa ô địa chỉ, chỉ chọn và chép được

## Developer

- resolveAddressInput turns non-address text into a Google search URL (IPC only; MCP keeps validateNavUrl)
- Per-account page_history table (migration 9, ON DELETE CASCADE, max 1000 rows per account) fed by did-navigate / title updates
- Google suggestions fetched through the account session (session.fetch), 2.5 s timeout, max 6
- New IPC: tabs:suggest, tabs:openPageInput, tabs:pasteAndGo (clipboard read in main); shortcut 'address' (Ctrl+L, F6, Alt+D)
- The web page is hidden while the suggestion list or the context menu is open, since the page view draws above the app UI
