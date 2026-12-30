# Refactor đợt 5: `tabs.ts` và tool MCP

Kế hoạch tổng: `docs/plans/refactor.md`. Chủ dự án 2026-12-30: "Làm xong hết tất cả phần refactoring rồi mới phát hành", mỗi đợt một thread.

**Mục tiêu:** `tabs.ts` (1.226 dòng), `mcp/tools.ts` (873) và `mcp/manage-tools.ts` (849) chia theo việc. Người dùng và AI không thấy gì đổi.

**Cách làm:** phiên chính dời code bằng script (bài học đợt 3), mỗi PR một subagent Sonnet rà soát. DeepSeek đang tạm dừng. Chỉ tăng patch, không `release: true`.

**Kiểm tra mỗi PR:** bộ chuẩn và `npm run e2e`.

## PR 5a: `refactor/tab-manager`

`TabManager` giữ nguyên mọi hàm công khai.

| File | Việc |
| --- | --- |
| `src/main/tab-security.ts` (chỉ Claude) | `secureWebContents`: popup, điều hướng, webview |
| `src/main/page-events.ts` (chỉ Claude) | `createPageView`: tạo view, khóa trang, nối sự kiện; `load` áp proxy rồi mới tải |
| `src/main/browser-strips.ts` | thứ tự tab, tên trình duyệt, tab vừa đóng, theo `slot` |
| `src/main/page-stage.ts` | trang nào hiện trên màn hình, ở vùng nào, toàn màn hình |
| `src/main/tab-pages.ts`, `tab-types.ts` | đọc và tải lại một trang; kiểu dùng chung |

`tabs.ts` không còn phần "chỉ Claude": `TabManager` chỉ nhận được view đã khóa từ `createPageView`, và chỉ tải trang đầu tiên qua `load` của nó.

## PR 5b: `refactor/mcp-tools`

1. Trước khi dời: test chốt ở `src/main/mcp/tool-list.test.ts`, so tên, mô tả, tham số (JSON Schema) và thứ tự của mọi tool với bản chụp lấy từ code cũ, kèm danh sách tool làm giao diện tải lại.
2. Mỗi vùng một file `src/main/mcp/<vùng>-tools.ts`. `tools.ts` chỉ còn ghép danh sách, chạy và đăng ký tool.
3. Cờ `changesData` đặt ngay ở từng tool, bỏ `DATA_TOOLS` và `MANAGE_DATA_TOOLS`.

Mọi file nằm trong `src/main/mcp/` nên đã được `PROTECTED` che; thêm vào danh sách ở `CLAUDE.md`.

| File | Tool |
| --- | --- |
| `account-tools.ts` | loại tài khoản, tài khoản, mật khẩu và cookie (chỉ ghi) |
| `tab-tools.ts` | tab của tài khoản, các trang trong tab |
| `page-tools.ts` | đọc trang, bấm, gõ, chờ, `run_actions`, tải file lên |
| `browser-tools.ts` | trình duyệt "Trống", tên trình duyệt, lưu tài khoản |
| `trash-tools.ts`, `proxy-tools.ts`, `download-tools.ts`, `app-tools.ts` | Thùng rác, proxy, file tải về, cài đặt và RAM |
| `tool-helpers.ts` | hàm nhỏ dùng chung |

## Kết quả

- `tabs.ts` 1.226 → 877 dòng: phần còn lại là một lớp điều phối, cắt tiếp chỉ giấu dây nối sang file khác. `tools.ts` 873 → khoảng 100, bỏ `manage-tools.ts`; file tool lớn nhất là `page-tools.ts`, dưới 470 dòng.
- PR 5a: #130 (0.75.14). DeepSeek không viết phần nào (chủ dự án tạm dừng); Sonnet rà soát 5a 112 nghìn token, 5b 73 nghìn, không thấy khác biệt hành vi.
- Bài học: soát code đã dời bằng cách so tập dòng cũ và mới (`grep -vxFf`) nhanh và chắc hơn đọc diff; dòng nào chỉ có ở một bên là chỗ phải đọc.

## Ảnh hưởng MCP

Không thêm, sửa hay bỏ tool nào: chỉ dời code, có test chốt danh sách tool.
