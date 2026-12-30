# Refactor đợt 4: `App.tsx` và các màn lớn

Kế hoạch tổng: `docs/plans/refactor.md`. Chủ dự án 2026-12-30: "Làm xong hết tất cả phần refactoring rồi mới phát hành", mỗi đợt một thread.

**Mục tiêu:** `App.tsx` (1.112 dòng) còn dưới 350; `AccountsScreen.tsx` (1.028) và `Sidebar.tsx` (933) dưới 600. Người dùng không thấy gì đổi.

**Không đụng** `NotificationsScreen.tsx`, `NotificationPanel.tsx`: dành cho thread sắp xếp cột, merge sau khi refactor xong.

**Cách làm:** theo bài học đợt 3 (`refactor-dot-3.md`), phiên chính dời code bằng script, mỗi PR một subagent Sonnet rà soát. DeepSeek đang tạm dừng.

**Kiểm tra mỗi PR:** bộ chuẩn, `npm run e2e`, và `scripts/e2e/ui-audit-full.mjs` chạy trên bản cũ và bản mới rồi so từng ảnh (63 ảnh, cỡ 1280 và 900). Hai lần chạy cùng một bản cũng lệch ở số RAM và vòng xoay, nên chỉ xét chỗ lệch khác hai thứ đó.

## PR 4a: `refactor/app-screens`

| File | Việc |
| --- | --- |
| `hooks/useScreens.ts` | một biến `Screen` thay ba biến "đang ở màn nào", kèm việc nâng bảng nổi của AI |
| `hooks/usePageCovers.tsx` | hộp thoại, bảng, menu tự khai báo đang che trang bằng `useCoversPage(open, kind)`, thay phép HOẶC 15 điều kiện và 5 `onPopupChange` |

- `Dialog`, `SettingsScreen`, `CommandPalette`, `DownloadsDialog`, `TrashDialog`, `AccountPicker`, `ProxyPicker`, `CredentialBar` khai báo `dialog` (ẩn trang và chặn phím tắt). `AddressBar` khai báo `popup` (chỉ ẩn trang). Bảng chuông được khai báo hộ bằng `<CoversPage />` ở `App.tsx`.
- Hộp thoại mới dùng `Dialog` thì không phải làm gì thêm.

## PR 4b: `refactor/app-parts`

`BrowserView` (dải tab, thanh công cụ, thanh tìm, vùng trang), `AppDialogs`, `useAppShortcuts`, `useNotifications` và phần thanh bên tách khỏi `App.tsx`.

## PR 4c: `refactor/big-screens`

- `AccountsScreen`: `useAccountsView` (bộ lọc, sắp xếp, nhớ trạng thái), bảng lọc và hàng chip.
- `Sidebar`: từng loại hàng, bộ lọc, phần bàn phím.
- Phần trùng: `useNotice`, khung ô chọn của `AccountPicker` và `ProxyPicker`, hai hộp xuất file.

## Ảnh hưởng MCP

Không tool nào đổi: chỉ dời code của giao diện.
