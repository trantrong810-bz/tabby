# Nút proxy và cookie ở mọi trình duyệt riêng, phân biệt đang mở / đang chọn

Chủ dự án giao và duyệt ảnh mẫu ngày 2026-12-24 (chọn 1A 2A 3A, "Làm đi"). Một PR, bản minor. Claude tự làm trong phiên này, không dùng subagent.

## Yêu cầu

1. Trình duyệt "Trống" có icon loại đã chọn lúc bấm nút +, đứng trước chữ "Trống" (thay "Trống không có icon", 2026-12-23).
2. Thanh bên: trình duyệt **đang mở** (hiện ở khung phải) nền xanh đặc, chữ trắng đậm; dòng **đang chọn** chỉ có viền xanh, chọn nhiều thì thêm ✓. Bấm một lần vẫn là chọn, nhấp đúp mới mở (1A).
3. Rê chuột không làm chữ, ghim, chấm xanh xê dịch. Bỏ nút Mở và nút ⋯ (3A); menu chỉ còn ở chuột phải, phím Menu, Shift+F10.
4. Mọi tab đều có nút proxy và nút cookie, kể cả ở trình duyệt "Trống". Proxy áp cho cả trình duyệt; có tài khoản thì đổi luôn proxy của tài khoản. "Trống" nhớ proxy qua các lần tắt mở app; Lưu tài khoản thì tài khoản nhận proxy đó. Nút + mở ngay rồi mới chọn proxy, lần tải đầu đi bằng IP thật (2A).
5. Quản lý proxy: nhấp đúp sửa ô như bảng tài khoản, Enter trên dòng không làm gì. Hộp sửa cả proxy chỉ mở từ chuột phải › Sửa. "Mở proxy" ở bảng tài khoản chọn sẵn và cuộn tới dòng đó.

## Thiết kế

- `BlankRecord.proxyId` lưu cùng trình duyệt "Trống". `ProxyManager` không đổi: `index.ts` ghép `forAccount`, `accountIds`, `accountOf`, `partitionOf` để id âm là trình duyệt "Trống". Proxy chết vẫn chặn trang, không đi IP thật.
- IPC mới `tabs:setBlankProxy`; tài khoản dùng `updateAccounts` sẵn có. Kênh hộp Cookie nhận id âm.
- Xóa proxy đang dùng ở trình duyệt "Trống": về không dùng proxy như tài khoản, hộp xác nhận liệt kê cả các trình duyệt đó.

## Dễ sai, phải có test

- Bản lưu cũ chưa có `proxyId`; proxy đã xóa; proxy đổi địa chỉ khi trình duyệt "Trống" đang dùng; proxy đòi đăng nhập ở trình duyệt "Trống"; tên proxy dài ở cửa sổ 900.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, khung; file chỉ Claude được sửa (`src/shared/*`, `preload`, `ipc.ts`, `proxy-service.ts`); file lớn (`index.ts`, `App.tsx`, `Sidebar.tsx`, `ProxiesScreen.tsx`, `styles.css`, i18n); e2e, ảnh, tài liệu, phát hành |
| DeepSeek | Task 1: nút chọn proxy. Task 2: proxy của trình duyệt "Trống" |

Khung kiểu, tên props và khóa i18n đã có sẵn, giữ nguyên. Chú thích tiếng Việt, ngắn, chỉ nói điều code không nói được. Không thêm thư viện, không dùng `any`, không tắt eslint.

## Task 1: Nút chọn proxy

Sửa `src/renderer/src/components/ProxyPicker.tsx`. Đọc: `src/renderer/src/components/AccountPicker.tsx`, `.claude/skills/tabby-ui/SKILL.md`. Test: `src/renderer/src/components/ProxyPicker.test.tsx`.

Làm theo đúng cấu trúc, cách đóng mở, focus, phím và class của `AccountPicker` (giữ cả các chú thích lý do), khác ở các điểm sau:

- Gốc là `<div className="picker proxy-picker" ref={rootRef}>`. Nút `btn btn-sm picker-button`: `GlobeIcon` (từ `./icons`), chấm `<span className="proxy-dot bad" aria-hidden="true" />` chỉ khi proxy đang dùng có `status === 'bad'` (sau khi chạy thật, Claude đổi: có chấm mỗi khi đang dùng proxy, vì cửa sổ hẹp bỏ tên), `<span className="picker-name">` tên proxy hoặc `t('proxyPicker.none')`, `ChevronDownIcon`. `aria-label` = `title` = `t('proxyPicker.button', { name })`; proxy lỗi thì `name` là `` `${proxy.name} (${t('proxyPicker.bad')})` ``. `current` không có trong `proxies` thì coi như không dùng.
- Danh sách không chia nhóm: mục đầu `t('proxies.none')` (giá trị null) chỉ hiện khi ô tìm trống, rồi mọi proxy theo thứ tự nhận được. Lọc bằng `normalizeText` (`../../../shared/text`) trên `` `#${p.id} ${p.name} ${proxyAddress(p)}` `` (`proxyAddress` từ `../../../shared/proxies`).
- Mỗi proxy: `<span className={`proxy-dot ${p.status}`} aria-hidden="true" />`, `<span className="picker-id">#1</span>`, `<span className="picker-name">tên</span>`, rồi `picker-meta` nếu có: đang dùng → `t('proxyPicker.current')`; lỗi → `t('proxyPicker.bad')`; có `latencyMs` → `t('proxies.ms', { ms })`. `title` là `` `${p.name} ${proxyAddress(p)}` ``. Mục "không dùng" có `<span className="proxy-dot-gap" aria-hidden="true" />` thay chấm (không mang class `proxy-dot`) và chữ trong `picker-name`.
- Con trỏ (`pointed`) cần phân biệt "chưa chỉ" với mục null: dùng `undefined` cho "chưa chỉ". Mặc định chỉ vào mục đang dùng; có chữ tìm thì mục đầu kết quả.
- Dưới danh sách: `<button type="button" className="proxy-picker-manage">` chữ `t('proxyPicker.manage')`; bấm thì đóng rồi gọi `onManage`. Phím Tab ở ô tìm đi tới nút này, KHÔNG đóng danh sách. Esc xử lý ở `onKeyDown` của khung `picker-popup` để có tác dụng ở cả ô tìm lẫn nút này.
- Không có kết quả khi tìm: `<p className="picker-empty" role="status">` chữ `t('proxies.noMatch')`.
- Nhãn: ô tìm `proxyPicker.search` và `proxyPicker.searchPlaceholder`; danh sách `proxyPicker.label`.

## Task 2: Proxy của trình duyệt "Trống"

Sửa `src/main/blank-browsers.ts`. Test: `src/main/blank-browsers.test.ts`.

- Viết thân `setProxy`, `usingProxy`, `dropProxies` theo chú thích đã có. Mỗi lần gọi ghi (`store()`) tối đa một lần và chỉ khi có thay đổi.
- `load`: bản lưu cũ không có `proxyId`, hoặc `proxyId` không phải số nguyên dương, thì thành `null`; không loại bỏ bản ghi.
- Không đổi hành vi khác, giữ nguyên các chú thích đang có.
