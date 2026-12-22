# Sửa giao diện đợt 4 (rà soát bản 0.40.0)

Chủ dự án duyệt 2026-12-22: "ok. làm theo đề xuất" (18 lỗi rà soát với 6A 7A 9A 14A; mục 19–21 với 20A, mục 21 "giống với thanh bên đang làm hiện tại"). Kết quả rà soát: `docs/ra-soat-sua-giao-dien-dot-4.md`.

## Thiết kế

- **Menu và bảng nổi** (mục 1, 2): `floating.ts` (`useFloating`) đặt menu bằng `position: fixed`, tự lật lên trên khi sát đáy, không ra khỏi thanh bên (phần bên phải bị trang web che). `MenuList` nhận `at` (tọa độ chuột) hoặc `floating` (neo vào phần tử cha); `FilterPanel` nhận `floating`.
- **Chọn hàng** (mục 21): hàm thuần `row-selection.ts` (`clickRow`, `moveRow`, `contextRow`, `toggleRow`), dùng chung cho hai bảng quản lý qua hook `useRowTable`. Thanh bên dùng `moveRow` cho ↑/↓.
- **Sửa trong ô** (mục 20): `CellEditor.tsx`. Bấm lại vào ô của hàng đang chọn (chờ 400 ms để không lẫn với nhấp đúp) hoặc F2. Enter/bấm ra ngoài lưu, Esc hủy, Tab lưu rồi sang ô kế. Sai thì giữ ô, viền đỏ, báo ngay dưới ô.
- **Chuột phải** (mục 7, 19): `account-menu.ts` nhận một hoặc nhiều tài khoản; cùng một menu cho thanh bên và bảng. Bỏ cột Thao tác, `RowActionsMenu` và cột ô chọn.
- **Thanh trạng thái ở đáy bảng**: luôn hiện, cao cố định (số dòng, hoặc "Đã chọn N" và các nút). Để ở trên thì chọn hàng làm cả bảng tụt xuống, cú nhấp đúp rơi vào hàng khác.
- **Trang lỗi mạng** (mục 3): `load-error-page.ts`, chung khung với trang lỗi proxy. Bỏ qua -3 (bị hủy).
- **Chưa lưu** (mục 9): `SettingsDirtyContext`; rời mục hoặc đóng Cài đặt khi chưa lưu thì hỏi.

## Thứ tự

1. Mục 1–9. 2. Mục 10–18. 3. Mục 19–21. 4. Kịch bản rà soát: thêm các màn mới, kiểm tra "menu/bảng nổi ra ngoài cửa sổ", "ô sai phải viền đỏ", "chữ dính viền", "hộp PIN lệch". 5. Ảnh trước/sau, tài liệu, phát hành.

## Dễ sai, phải có test

- Nhấp đúp vào hàng đang chọn chỉ mở, không vào chế độ sửa.
- Enter/Esc trong ô đang sửa không mở tài khoản, không đóng màn.
- Delete và Ctrl+A trong ô đang sửa chỉ tác dụng lên chữ, không xóa tài khoản.
- Tài khoản bị bộ lọc ẩn không bao giờ bị xóa.
- Đang sửa mà cuộn bảng (hàng bị gỡ khỏi DOM) không mất chữ đang gõ.

# Việc giao DeepSeek (test hồi quy)

Chạy bằng `scripts/ds-task.mjs`, model `deepseek-flash`. Mỗi task chỉ ghi MỘT file test mới; code đã có sẵn, không sửa code. Test đỏ vì code sai thì dừng, ghi lại, Claude sửa code.

Quy ước chung cho mọi task: Vitest + Testing Library (`render`, `screen`, `within`, `waitFor`), `userEvent.setup()`; bọc component trong `<I18nextProvider i18n={await initI18n()}>`; `window.api = createMockApi({...})` trong `beforeEach`; chữ giao diện là tiếng Việt đúng như trong component và `vi.json`; không dùng `any`, không thêm thư viện, không snapshot; `it` viết tiếng Anh.

## Task 1: PinInput

Ghi `src/renderer/src/components/PinInput.test.tsx`. Viết component thử `Harness` giữ `value` bằng `useState` và nhận prop `disabled`, luôn truyền `autoFocus` và `label="Mã PIN"`. Ô thứ n có nhãn `Mã PIN n/6`.
Các test:
1. Ô trống hết: bấm ô 5 thì `document.activeElement` là ô 1.
2. Đã gõ `12`: bấm ô 6 thì con trỏ ở ô 3; bấm ô 1 thì con trỏ ở ô 1 (ô đã có số thì vẫn vào được).
3. Gõ `123456` liền: `onChange` cuối nhận `123456`, `onComplete` gọi đúng một lần với `123456`.
4. Dán `987654` vào ô 1: `onComplete` nhận `987654`.
5. Backspace ở ô trống xóa số ở ô trước và con trỏ về ô đó.
6. Đang `disabled` rồi chuyển về không `disabled` với `value` rỗng: con trỏ về ô 1 (dùng nút trong Harness hoặc `rerender`).

## Task 2: Settings còn thay đổi chưa lưu

Ghi `src/renderer/src/components/SettingsScreen.dirty.test.tsx`. Render `SettingsScreen` với `tabs={<TabSettings totalSystemKB={null} />}`, các mục khác là thẻ `<p>`; Harness giữ `section` bằng `useState`, bắt đầu ở `'tabs'`; `onClose` là `vi.fn()`. Mock `getTabLifecycle` trả `{ sleepAfterMinutes: 20, closeAfterMinutes: 60, ramCapPercent: 50, rotationMinutes: 5 }`, `setTabLifecycle` trả lại đúng đối số. Dùng `hidden: true` khi tìm nút theo role nếu cần.
Các test:
1. Chưa sửa gì: bấm mục "Bảo mật" thì đổi mục ngay, không hỏi.
2. Sửa ô "Tab ngủ sau (phút không dùng)" thành 10 rồi bấm "Bảo mật": hiện hộp thoại tên "Có thay đổi chưa lưu"; bấm "Ở lại" thì hộp đóng, vẫn ở mục Tab và ô vẫn là 10.
3. Như trên nhưng bấm "Bỏ thay đổi": sang mục Bảo mật.
4. Sửa rồi bấm nút "Đóng Cài đặt" (nhãn `settings.close`): `onClose` chưa gọi; bấm "Bỏ thay đổi" thì gọi một lần.
5. Sửa rồi bấm "Lưu": thấy "Đã lưu" nằm trong `.settings-footer`; sau đó đổi mục không hỏi nữa.
6. Hai ô cùng sai (ngủ = 0, RAM = 95), bấm "Lưu": có đúng 2 `alert`, `document.activeElement` là ô ngủ, `setTabLifecycle` không được gọi.

## Task 3: CookieDialog lùi về danh sách

Ghi `src/renderer/src/components/CookieDialog.back.test.tsx`. Chép cách dựng từ `CookieDialog.test.tsx`.
Các test:
1. Bấm "Thêm cookie", bấm nút X (nhãn "Đóng", trong `.dialog-header`): về danh sách (thấy lại tiêu đề `Cookie: #7 (Shop A)`), `onClose` không gọi.
2. Như trên nhưng bằng sự kiện `cancel` trên phần tử `dialog` (`fireEvent(dialog, new Event('cancel', { cancelable: true }))`, vì jsdom không tự phát khi bấm Esc).
3. Bấm "Nhập", bấm X: về danh sách, `onClose` không gọi.
4. Ở danh sách, bấm X: `onClose` gọi một lần.
5. `saveCookie` bị từ chối: thấy `alert` trong form; bấm "Hủy" về danh sách thì không còn `alert`.

## Task 4: Sidebar bằng bàn phím và menu nhiều tài khoản

Ghi `src/renderer/src/components/Sidebar.keys.test.tsx`. Chép cách dựng (`TYPES`, `accounts`, `Harness`, `row`) từ `Sidebar.select.test.tsx`; thêm vào `spies`: `onDeleteAccount`, `onEditAccount`, `onTurnOnAccount`, `onSetAlwaysOn`, `onMatchingChange` và truyền cho `Sidebar`. Thứ tự tài khoản: 11 An, 12 Bình, 13 Chi (loại 1), 21 Dũng (loại 2).
Các test:
1. Focus hàng An, ↓: focus ở hàng Bình; Enter mở Bình (`onSelectAccount` nhận id 12).
2. Focus An, Shift+↓ hai lần: lựa chọn cuối là `[11, 12, 13]`.
3. Bấm hàng Bình rồi phím Delete: `onDeleteAccount` nhận mảng một tài khoản id 12.
4. Ctrl+bấm An và Chi, chuột phải (`fireEvent.contextMenu`) hàng Chi: menu có mục "Xóa 2 tài khoản"; bấm thì `onDeleteAccount` nhận id 11 và 13.
5. Ctrl+bấm An và Chi, chuột phải hàng Bình (không được chọn): menu có "Xóa" (không có số), bấm thì `onDeleteAccount` chỉ nhận id 12.
6. Gõ "khach si" vào ô lọc: `onMatchingChange` lần cuối nhận Set gồm 11 và 21.
7. Hàng tài khoản có `title` bằng tên đầy đủ (`accountDisplayName`).

## Task 5: CommandPalette với chuột đứng yên

Ghi `src/renderer/src/components/CommandPalette.mouse.test.tsx`. Chép cách dựng từ `CommandPalette.test.tsx`, truyền 3 lệnh có `run` là `vi.fn()`. jsdom không có `movementX`: tạo sự kiện bằng `const e = createEvent.mouseMove(el); Object.defineProperty(e, 'movementX', { value: n }); Object.defineProperty(e, 'movementY', { value: n }); fireEvent(el, e)`.
Các test:
1. `mousemove` với movement 0 trên lệnh thứ ba: mục đang chọn (`aria-selected="true"`) không đổi, Enter chạy mục đang chọn ban đầu.
2. `mousemove` với movement 3 trên lệnh thứ ba: mục đó được chọn.

## Task 6: Hàm sửa trong ô

Ghi `src/renderer/src/cells.test.ts`, test `account-cells.ts` và `proxy-cells.ts`.
Các test:
1. `accountCellText`: nhãn `['a','b']` thành `a, b`; `proxyId` null thành chuỗi rỗng; `username` null thành chuỗi rỗng.
2. `checkAccountCell`: nhãn dài 41 ký tự là false; tên 101 ký tự là false; `type` luôn true.
3. `saveAccountCell`: `tags` với chữ `x, y` gọi `updateAccount(id, { tags: ['x', 'y'] })`; `proxy` với `''` gọi `updateAccounts([id], { proxyId: null })`; `type` với `'2'` gọi `updateAccounts([id], { typeId: 2 })`.
4. `proxyInputWith`: địa chỉ `10.0.0.1:1080` đổi `host` và `port`, giữ nguyên `name`, `protocol`, `username`, `notes`; kết quả không có khóa `password`. Hoặc nếu `validateProxyInput` trả khóa đó thì giá trị phải là `undefined`.
5. `proxyCellError`: địa chỉ không có cổng, cổng 0, cổng 99999 đều trả `proxies.form.errors.address`; địa chỉ đúng trả null; tên 101 ký tự trả `proxies.form.errors.name`.
