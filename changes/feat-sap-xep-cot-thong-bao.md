---
bump: minor
---

## User

- Màn Thông báo: bấm vào tiêu đề cột để sắp xếp theo thời gian, người làm, việc, tài khoản/proxy hoặc chi tiết; bấm lần hai để đảo chiều, lần ba để về mới nhất trước

## Developer

- NotificationsScreen: sortable columns through useTableSort and SortableTh; sorting covers every matching row before the 200-row page is cut and resets when the screen closes
- The whole header cell is clickable through CSS scoped to .notifications-table; no IPC, MCP or schema change
