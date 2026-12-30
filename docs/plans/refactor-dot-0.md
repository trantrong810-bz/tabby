# Refactor đợt 0: lưới an toàn

Kế hoạch tổng: `docs/plans/refactor.md` (chủ dự án duyệt 2026-12-30: "Ok. Làm đi", làm đợt 0 và 1 trước). Nhánh `test/e2e-ci`, một PR, bản patch.

**Mục tiêu:** CI chạy app thật ở mọi PR, và file lớn không phình thêm.

## Quy tắc chung cho mọi task

- Không sửa gì trong `src/`. Kịch bản hỏng vì app sai thật thì **dừng và báo**, không sửa kịch bản cho qua, không xóa mục kiểm tra.
- Giữ nguyên ý của từng mục kiểm tra; chỉ đổi cách đi tới nút, tên nút, chuỗi hiển thị cho khớp giao diện hiện tại.
- Dữ liệu chuẩn bị (loại, tài khoản) tạo bằng `window.api` rồi `page.reload()`, không bấm qua form, trừ khi mục kiểm tra chính là cái form.
- Không ghi ảnh vào `docs/screenshots` khi chạy bình thường: chỉ chụp khi có biến môi trường `SHOTS=<thư mục>`.
- `out/` đã build sẵn. Subagent không build lại, không `git commit`, không chạy cả bộ test.

## Chia việc

| Task | Ai | File |
|---|---|---|
| 1 | Phiên chính (Opus) | `scripts/e2e/run.mjs`, `scripts/checks/*`, `package.json`, `.github/workflows/ci.yml`, `proxy-dot-1.mjs` (ảnh) |
| 2 | Subagent Sonnet | `gd1-dot3-isolation.mjs`, `gd2-dot1-vault.mjs`, `gd1-dot6-mcp.mjs` |
| 3 | Subagent Sonnet | `gd2-dot2-pin.mjs`, `pin-tuy-chon.mjs`, `hop-cookie.mjs`, `gd2-dot6-downloads.mjs`, `gd1-dot9-single-instance.mjs` |
| 4 | Subagent review | Đọc cả diff trước khi merge |

Task 2 và 3 không chung file nên chạy song song.

## Task 1: bộ chạy e2e, CI, các chốt

- `npm run e2e [tên…]`: chạy danh sách trong `run.mjs`, mỗi kịch bản một `xvfb-run` và một mạng riêng (`unshare -rn`), số app cùng lúc theo số CPU. Trượt thì in đuôi log và thoát mã 1. Không tự chạy lại kịch bản trượt.
- CI thêm job `e2e` trên `ubuntu-latest`, cần `Check` hay không thì không chặn nhau.
- `scripts/checks/file-size.test.ts`: file code tối đa 600 dòng; file đang vượt có mức riêng, vượt mức thì đỏ, giảm nhiều mà chưa hạ mức cũng đỏ.
- `scripts/checks/import-cycles.test.ts`: không có vòng import lúc chạy trong `src/` (vòng `activity.ts`, `scope.ts` ở kế hoạch tổng chỉ là `import type`, vô hại, nên không phải sửa code).
- `scripts/checks/ipc-contract.test.ts`: mọi kênh `IPC` có đúng một `handle` và được preload gọi.

## Task 2: kịch bản cách ly, kho, MCP

Các nút "Thêm loại tài khoản" và "Thêm tài khoản vào loại" không còn ở thanh bên. Thanh bên giờ chỉ hiện trình duyệt đang mở (`docs/plans/thanh-ben-danh-sach.md`). Mục "Facebook tải được" ở kịch bản cách ly cần internet: thay bằng một trang thử thứ hai trên 127.0.0.1. Mọi mục cách ly cookie, popup, quyền, user agent phải còn nguyên. Kịch bản cách ly phải thoát mã 1 khi có mục trượt (hiện luôn thoát 0).

## Task 3: kịch bản PIN, cookie, tải file, một app

- PIN, Bảo mật: ô "Dùng mã PIN" giờ là công tắc (`src/renderer/src/components/SecurityScreen.tsx`).
- `accountLabel` giờ có dạng `#1 (Shop) - a@x.vn`.
- `gd1-dot9`: bấm X giờ thu xuống khay (`docs/plans/khay-he-thong.md`). Kiểm cả hai: bật khay thì app còn sống; tắt "thu xuống khay" bằng `window.api.setAppBehavior({ closeToTray: false })` rồi đóng thì popup đóng và app thoát.

## Ảnh hưởng MCP

Không đổi tool nào: chỉ có kịch bản thử và CI.
