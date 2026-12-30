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

`App.tsx` 1.046 → 317 dòng: chỉ còn dựng các hook, nối chúng với nhau và chọn màn để hiện.

| File | Nhận phần nào của `App.tsx` |
| --- | --- |
| `components/BrowserView.tsx`, `BrowserToolbar.tsx` | dải tab, thanh công cụ, thanh tìm, vùng trang |
| `components/AppDialogs.tsx` | mọi hộp thoại, lệnh của Ctrl+K, hộp cập nhật và "Có gì mới" |
| `components/AppSidebar.tsx` | thanh bên, thanh "đã chọn", số RAM |
| `hooks/useAppDialogs.ts` | hộp nào đang mở |
| `hooks/useAppShortcuts.ts` | Ctrl+K, Ctrl+L, Ctrl+F và phím tab như Chrome |
| `hooks/useNotifications.ts` | chuông, thông báo Windows |
| `hooks/useBrowserActions.ts` | đóng, đổi, mở tài khoản trong trình duyệt, hỏi khi còn tab chưa lưu |
| `hooks/useUndoableTrash.tsx`, `useTabLookups.ts`, `app-data.ts` | xóa và hoàn tác, tra theo tài khoản, kiểu dữ liệu chung |

`usePageFocus` ở lại `App.tsx`: lúc lưu tài khoản có khoảnh khắc không có tab nào đang xem, `BrowserView` bị gỡ rồi dựng lại, trạng thái để trong đó sẽ mất và con trỏ không về trang. E2E ở CI bắt được một lần, giờ có test ở `App.test.tsx`.

Thêm một hộp thoại chỉ mở/đóng: thêm tên vào `DialogName`, vẽ nó ở `AppDialogs`.

## PR 4c: `refactor/big-screens`

`AccountsScreen.tsx` 1.028 → 563 dòng, `Sidebar.tsx` 933 → khoảng 500, `ProxiesScreen.tsx` 713 → 693.

| File | Việc |
| --- | --- |
| `hooks/useAccountsView.ts`, `useCookieCounts.ts` | bộ lọc, sắp xếp, nhớ trạng thái của màn Quản lý tài khoản; số cookie |
| `components/AccountsFilters.tsx`, `AccountsToolbar.tsx`, `FilterChip.tsx` | bảng lọc, hàng chip, thanh công cụ; chip dùng chung với thanh bên |
| `hooks/useNotice.ts`, `components/FloatingNotice.tsx` | tin báo tự mất, dùng ở hai màn quản lý |
| `components/SidebarRow.tsx` | khung của một hàng ở thanh bên (bấm, bấm đúp, Enter, menu chuột phải) cho ba loại hàng |
| `components/SidebarFilters.tsx`, `hooks/useSidebarFilters.ts` | ô lọc, chip, trình duyệt đang khớp |
| `hooks/useSidebarSelection.ts`, `useVisibleRows.ts` | chọn và duyệt bằng chuột, bàn phím; chỉ vẽ hàng đang thấy |
| `hooks/usePicker.ts`, `components/PickerFrame.tsx` | ô chọn có ô tìm, dùng ở `AccountPicker` và `ProxyPicker` |
| `components/PinExportDialog.tsx` | hộp xuất file hỏi PIN, dùng ở `AccountExportDialog` và `ProxyExportDialog` |

## Kết quả

- Ba PR: #126 (0.75.10), #127 (0.75.11), 4c (0.75.12). DeepSeek không viết phần nào (chủ dự án tạm dừng); mỗi PR một lượt rà soát bằng Sonnet, tổng khoảng 340 nghìn token.
- Lỗi có sẵn, sửa ở PR riêng `fix/reopen-management-screen`: đang ở màn quản lý mà mở lại chính màn đó với mục chọn sẵn thì bảng giữ lựa chọn cũ. Nay `useScreens` đếm số lần mở kèm mục chọn (`picks`) để dựng lại màn.
- Bài học: trạng thái phải sống qua lúc không có tab nào đang xem thì để ở `App.tsx`, đừng đưa vào `BrowserView`.

## Ảnh hưởng MCP

Không tool nào đổi: chỉ dời code của giao diện.
