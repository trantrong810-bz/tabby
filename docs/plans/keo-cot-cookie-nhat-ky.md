# Tiêu đề cột bảng cookie và nhật ký như bảng Quản lý tài khoản

Chủ dự án 2026-12-31: "Bảng cookie và bảng nhật ký, cần có thao tác với header giống với bảng quản lý tài khoản", xác nhận "đúng" với cách hiểu dưới đây.

## Bản chốt

Bảng cookie (mọi hộp Cookie) và bảng nhật ký lệnh AI (Cài đặt › MCP):

1. Bấm chỗ nào trong ô tiêu đề cũng sắp xếp. Cột "Cờ" của bảng cookie sắp xếp được.
2. Kéo mép phải của tiêu đề để đổi độ rộng cột, nhấp đúp mép để về mặc định.
3. Độ rộng được nhớ ở máy (`localStorage`), mỗi bảng một khóa.
4. Tiêu đề đứng yên khi cuộn, sáng lên khi rê chuột.

Không thêm nút ẩn, hiện cột: nút đó ở thanh công cụ, không ở tiêu đề.

`SortableTh` dùng chung nên màn Thông báo và Thùng rác cũng bấm được cả ô tiêu đề; hai bảng này chưa kéo cột.

## Cách làm

- `hooks/useColumnWidths.ts`: kéo mép (`useColumnDrag`, tách từ `AccountsTable`) và nhớ độ rộng (`useColumnWidths`). `AccountsTable` dùng chung `useColumnDrag`, vẫn lưu theo khóa cũ.
- `SortableTh` nhận thêm `sizing`, `label` để có tay nắm kéo.
- Bảng nhật ký có khung cuộn riêng để tiêu đề đứng yên và bảng rộng hơn khung vẫn xem được.

## Ảnh hưởng MCP

Không có: chỉ đổi cách xem bảng, không có dữ liệu hay thao tác mới cho AI.

## Chia việc

| Ai | Việc |
|---|---|
| Phiên chính | Kế hoạch, test, CSS, e2e, ảnh, tài liệu |
| Sonnet (DeepSeek đang tạm dừng) | Task 1 |

## Task 1: Kéo cột

Sửa `src/renderer/src/hooks/useColumnWidths.ts` (khung có sẵn), `components/SortableTh.tsx`, `CookieTable.tsx`, `McpAuditLog.tsx`, `AccountsTable.tsx`. Làm xanh `useColumnWidths.test.tsx`, `CookieTable.test.tsx`, `McpAuditLog.test.tsx`, `AccountsTable.test.tsx`.
