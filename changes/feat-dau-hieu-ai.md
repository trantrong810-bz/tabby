---
bump: minor
---

## User

- Khi AI đang dùng một tab, app hiện rõ ở mọi màn: bảng nổi góc dưới phải ghi AI đang dùng tab nào và đang làm gì, có thể thu nhỏ, kéo đi chỗ khác, bấm tên để tới tab đó
- Danh sách trình duyệt riêng có biểu tượng AI đứng trước chấm xanh; tab trang AI đang dùng được khoanh lại
- Trong trang AI đang dùng có viền bao quanh và dòng báo ở giữa phía trên, ghi rõ AI đang điều khiển hay chỉ xem; mọi dấu hiệu AI đều dùng một hình robot và màu cam
- Có nút Dừng AI cho từng tab hoặc mọi tab: AI không đọc hay bấm được gì ở tab đó cho tới khi bạn bấm "Cho AI tiếp tục" hoặc mở lại app

## Developer

- Add `AiActivity` (`src/main/mcp/activity.ts`): per-tab activity with 10 s linger, `guard` in `callTool` refuses and interrupts tools on stopped tabs; `list_tabs` returns `stopped_by_user`, `MCP_INSTRUCTIONS` explains the refusal
- Add `AiOverlay` (`src/main/ai-overlay.ts`): border views plus `#ai-pill` and `#ai-panel` pages above the web page and below the lock overlay, closed after 60 s idle
- Add `ai:*` IPC channels, `AiPanel`, `AiPill`, `AiMark`, AI colour tokens and `scripts/e2e/dau-hieu-ai.mjs` (checks real border pixels)
