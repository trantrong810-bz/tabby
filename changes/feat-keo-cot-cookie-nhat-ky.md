---
bump: minor
---

## User

- Bảng cookie và nhật ký AI: kéo mép tiêu đề để đổi độ rộng cột, nhấp đúp để về mặc định, app nhớ cho lần sau
- Bấm chỗ nào trong ô tiêu đề cũng sắp xếp được, kể cả cột Cờ của bảng cookie
- Tiêu đề của bảng nhật ký AI đứng yên khi cuộn

## Developer

- Extract column dragging from AccountsTable into hooks/useColumnWidths and use it in CookieTable and McpAuditLog
- Make the whole SortableTh cell clickable and add an optional resize handle
- Give the MCP audit log its own scroll area with a sticky header
- Add the tieu-de-cot e2e scenario
