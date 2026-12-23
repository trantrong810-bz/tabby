# Trình duyệt riêng, đợt 1: thanh bên, ô chọn tài khoản, cookie

Yêu cầu và quyết định: `trinh-duyet-rieng.md` (mục 2 trừ 2.5, mục 3, mục 5). Chủ dự án duyệt ảnh mẫu ngày 2026-12-23.

## Thiết kế

- `TabManager` cấp số thứ tự (`TabState.slot`) lúc mở, số trống nhỏ nhất; `switchAccount(from, to)` tạo tab trang chủ của tài khoản mới trong partition của nó rồi mới đóng các tab cũ, giữ số.
- Cookie của partition đang mở đổi thì 3 giây sau ghi xuống đĩa, đếm lại và báo số mới cho bảng (`onCookieCount`), không để bảng tự đếm lại cả loại.
- Thanh bên chỉ vẽ tài khoản có số thứ tự. Bộ lọc trạng thái bỏ "Đang mở" vì mọi dòng đều đang mở.
- "Chọn tất cả kết quả" ở Ctrl+K mở Quản lý tài khoản với chữ đang tìm, bỏ các bộ lọc khác, và chọn sẵn các tài khoản đó.
- Thêm tài khoản bằng nút + ở thanh bên xong thì mở Quản lý tài khoản của loại đó: tài khoản mới chưa mở nên không còn hiện ở thanh bên.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, kiểu, khung, test; file chỉ Claude sửa (`shared/*`, `preload`, `main/ipc.ts`, `main/tabs.ts`); nối ở `main/index.ts`; file lớn (`Sidebar.tsx`, `App.tsx`, `AccountsScreen.tsx`, `styles.css`, `i18n/*.json`); đoạn nối ngắn ở `AddressBar.tsx`; ảnh trước/sau, tài liệu, phát hành |
| DeepSeek | Task 1: ghi cookie xuống đĩa. Task 2: danh sách cho thanh bên và ô chọn. Task 3: hộp hỏi trước khi đổi và cài đặt. Task 4: ô chọn tài khoản |

Khung kiểu, tên props và khóa i18n đã có sẵn, giữ nguyên. Đổi tên tham số bỏ dấu `_`. Chú thích tiếng Việt, ngắn, chỉ nói điều code không nói được. Không thêm thư viện, không dùng `any`, không tắt eslint.

## Task 1: Ghi cookie xuống đĩa sau khi đổi

Sửa `src/main/cookie-flush.ts`. Test: `src/main/cookie-flush.test.ts`.

- `changed(partition)`: chưa có lần ghi nào đang chờ cho partition đó thì đặt `setTimeout` `delayMs` (mặc định `COOKIE_FLUSH_DELAY_MS`); đang chờ thì bỏ qua, không đặt lại giờ (trang đổi cookie liên tục vẫn được ghi đều).
- Hết giờ: xóa khỏi danh sách chờ **trước** khi gọi `flush`, để lần đổi đến trong lúc đang ghi được hẹn lần ghi mới. Ghi xong hay lỗi đều gọi `onFlushed(partition)`; lỗi ghi thì bỏ qua.
- `stop()`: hủy mọi hẹn; từ đó `changed` không làm gì và lần ghi đang chạy dở không gọi `onFlushed`.

## Task 2: Danh sách cho thanh bên và ô chọn

Sửa `src/renderer/src/browser-list.ts`. Đọc: `src/shared/text.ts`. Test: `src/renderer/src/browser-list.test.ts`.

- `openByType`: bỏ tài khoản có `slotFor` là null, gom theo `typeId`, mỗi nhóm xếp theo số tăng dần.
- `pickerGroups`: theo thứ tự `types`; tài khoản trong nhóm giữ thứ tự của `accounts`; lọc bằng `accountMatches` (`src/shared/text.ts`), bỏ khoảng trắng hai đầu và dấu `#` đứng đầu của chữ tìm; nhóm rỗng thì bỏ.

## Task 3: Hỏi trước khi đổi tài khoản

Sửa `src/renderer/src/switch-warning.ts`, `src/renderer/src/components/SwitchAccountDialog.tsx`, `src/renderer/src/components/LanguageSwitcher.tsx`. Đọc: `src/renderer/src/components/Dialog.tsx`, `src/renderer/src/components/SettingsDirty.tsx`, `src/shared/account-name.ts`, `src/renderer/src/components/LanguageSwitcher.test.tsx`. Test: `src/renderer/src/components/SwitchAccountDialog.test.tsx`, `src/renderer/src/components/LanguageSwitcher.test.tsx`.

- `switch-warning.ts`: khóa `tabby.switchWarning`; giá trị `'off'` là không hỏi, còn lại (kể cả chưa có, đọc lỗi) là hỏi. Ghi lỗi thì bỏ qua.
- `SwitchAccountDialog`: `<Dialog>` tiêu đề `t('switchAccount.title', { name: accountShortName(account) })`, `onClose={onCancel}`, `onSubmit` (chặn mặc định) để Enter là đồng ý. Thân: `<p>` với `t('switchAccount.message', { count: subTabs })`, rồi `<label className="check">` với checkbox và `switchAccount.dontRemind`. Chân: nút Hủy (`common.cancel`, `type="button"`, `btn`) và nút chính (`type="submit"`, `btn btn-primary`, `switchAccount.confirm`). Đồng ý khi ô được tick thì `saveSwitchWarning(window.localStorage, false)` trước, rồi `onConfirm()`. Hủy thì không lưu gì.
- `LanguageSwitcher.tsx`: trong cùng form, dưới ô ngôn ngữ, thêm `<label className="check">` checkbox với `switchAccount.setting`, giá trị đầu từ `loadSwitchWarning(window.localStorage)`; nút Lưu lưu cả hai. Còn thay đổi chưa lưu ở một trong hai thì `useSettingsDirty(true)`; lưu xong thì hết. Cập nhật chú thích đầu component.

## Task 4: Ô chọn tài khoản

Sửa `src/renderer/src/components/AccountPicker.tsx`. Đọc: `src/shared/account-name.ts`, `src/renderer/src/browser-list.ts` (dùng `pickerGroups`), `src/renderer/src/components/TypeIcon.tsx`. `ChevronDownIcon` import từ `./icons`. Test: `src/renderer/src/components/AccountPicker.test.tsx`.

- `<div className="picker">` chứa nút `<button type="button" className="btn btn-sm picker-button">`: `TypeIcon` của loại của `current` (tìm không thấy loại thì không vẽ), `<span className="picker-id">#1</span>`, `<span className="picker-name">` phần còn lại của `accountShortName` sau ID (đã trim; rỗng thì không vẽ), rồi `ChevronDownIcon`. `aria-label` và `title` đều là `t('picker.button', { name: accountShortName(current) })`, `aria-haspopup="listbox"`, `aria-expanded`.
- Mở thì vẽ `<div className="picker-popup menu-list">`: ô `<input type="text" role="combobox" className="input">` (`aria-label` `picker.search`, chữ mờ `picker.searchPlaceholder`, `aria-expanded="true"`, `aria-controls`, `aria-autocomplete="list"`, `aria-activedescendant` khi có kết quả, `autoComplete="off"`, `spellCheck={false}`), được focus khi mở; rồi `<div className="picker-list" role="listbox" aria-label={t('picker.label')}>`. Mỗi loại là `<div role="group" aria-label={tên loại}>` với hàng đầu `<div className="picker-group" aria-hidden="true">` (icon loại, tên). Mỗi tài khoản là `<div role="option" className="menu-item picker-option">` có `id` riêng (dùng `useId`), `aria-selected` khi đang được chỉ tới, `title` là `accountDisplayName`, gồm `picker-id`, `picker-name` như nút, và `<span className="picker-meta">`: tài khoản đang xem là `picker.current`; có số thì `picker.openAt` với `slot`; không thì không vẽ. Không khớp gì: `role="listbox"` vẫn có, rỗng, và ngay sau nó là `<p className="picker-empty" role="status">` chữ `picker.empty`.
- Mục đang được chỉ tới: mới mở và chưa gõ là tài khoản `current`; gõ chữ thì là kết quả đầu tiên. ↑ ↓ đi qua mọi nhóm, hết thì vòng lại; Home, End để nguyên cho ô chữ. Rê chuột (khi `movementX`/`movementY` khác 0) cũng đổi mục. Mục đang chỉ tới được cuộn vào vùng nhìn thấy: `element.scrollIntoView?.({ block: 'nearest' })` (jsdom không có hàm này).
- Enter hoặc bấm vào mục: đóng, trả focus về nút, rồi gọi `onPick` nếu không phải `current`. Enter khi không có kết quả: không làm gì.
- Đóng: Esc (`preventDefault`, `stopPropagation` và `nativeEvent.stopImmediatePropagation`; sự kiện không tới được `window`; trả focus về nút), Tab (đóng, để focus đi tiếp), `pointerdown` ngoài `.picker` (nghe ở `document`, giai đoạn capture), bấm lại nút. Chữ tìm về rỗng mỗi lần mở.
- `onPopupChange(true/false)` mỗi khi mở/đóng, và `false` khi component biến mất lúc đang mở. Gọi trong `useEffect` theo trạng thái mở; giữ callback mới nhất trong ref để effect không chạy lại khi cha truyền hàm mới. Ghi ref trong `useEffect`, không ghi lúc render (eslint chặn). Không gọi `setState` thẳng trong thân effect.
