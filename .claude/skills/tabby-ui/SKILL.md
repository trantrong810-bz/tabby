---
name: tabby-ui
description: Dùng khi làm hoặc sửa giao diện app Tabby (src/renderer: component React, CSS trong styles/, chữ i18n vi/en). Quy tắc thiết kế, token màu/khoảng cách, mẫu component, chữ hiển thị, trợ năng và cách tự kiểm tra bằng ảnh chụp.
---

# Giao diện Tabby

Tabby là app desktop Windows 11 để mở song song nhiều tài khoản web. Người dùng nhìn danh sách tới 1000 tài khoản và 20–40 tab cùng lúc, nên giao diện phải **gọn, dễ quét mắt, ổn định**, giống một app Windows 11 chứ không giống trang web marketing.

Đọc skill này trước khi sửa bất cứ file nào trong `src/renderer/`. Làm xong thì chạy hết mục "Tự kiểm tra" ở cuối.

## 1. Hướng thiết kế

Design system **"Navy"** với ba theme **Hiện đại** (mặc định), **Sáng**, **Tối** (chủ dự án chọn 2026-12-25, thay "Than chì"). Chi tiết và lý do: `DESIGN.md` ở gốc repo.

- **Khung app là một nền loang liền khối, trang web là tấm thẻ bo góc 14 px** nổi trên đó. Trình duyệt đang mở xếp dọc trong thanh bên; tab trang nằm cùng hàng với nút cửa sổ.
- **Màu cố định**, không đổi theo tài khoản hay loại. Gradient chỉ có ở `--shell`; không icon trang trí.
- **Mật độ:** chữ 13 px, hàng thanh bên 36 px, hàng bảng 40 px, nút/ô nhập 32 px, khoảng cách bội số 4 px.
- **Mỗi thay đổi giao diện phải xem ở cả ba theme.**
- **Tìm nhanh Ctrl+K** là đường chính để mở tài khoản, lệnh, cài đặt.
- **Nhất quán hơn sáng tạo:** dùng class dùng chung (mục 3) trước khi viết CSS mới.

## 2. Token

Token khai báo ở bốn khối ở `src/renderer/src/styles/tokens.css`: token chung ở `:root`, màu ở `[data-theme='modern'|'light'|'dark']` (token màu mới phải có ở **cả ba**), giá trị chép lại ở frontmatter `DESIGN.md`. **Mã màu chỉ được viết trong các khối đó**: test `scripts/checks/styles.test.ts` báo lỗi nếu có mã màu ở chỗ khác hoặc dùng token chưa khai báo. Code mới chỉ dùng `var(--...)`.

| Nhóm               | Token chính                                                                                                                                                                                                                                                        | Dùng cho                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Nền                | `--color-bg`, `--color-surface`, `--color-surface-muted`, `--color-surface-hover`, `--color-surface-pressed`                                                                                                                                                       | nền vùng, thẻ/ô nhập, di chuột, đang bấm                                           |
| Chữ                | `--color-text`, `--color-text-muted`, `--color-text-disabled`                                                                                                                                                                                                      | chữ chính, chú thích, chữ tắt                                                      |
| Viền               | `--color-border`, `--color-border-subtle`, `--color-border-strong`                                                                                                                                                                                                 | ô nhập/nút phụ, đường chia, viền khi hover                                         |
| Nhấn               | `--color-accent` (chữ, liên kết), `--color-accent-fill` (+ `-hover`, `-pressed`; nền nút chính), `--color-accent-soft`, `--color-accent-disabled`, `--color-accent-text`, `--color-icon-ink` (nét icon trên ô nền màu của loại)                                    | nút chính, mục chọn, focus                                                         |
| Đang chọn          | `--color-selected`                                                                                                                                                                                                                                                 | hàng/tab đang chọn                                                                 |
| Trạng thái         | `--color-danger`, `--color-danger-strong`, `--color-success`, `--color-warning` (+ `-soft`), `--color-running`                                                                                                                                                     | lỗi, nút xóa, thông báo, chấm đang chạy                                            |
| AI đang dùng tab   | `--color-ai` (+ `-soft`, `-ink`, `-text`, `-hover`), `--sidebar-ai` (icon trên nền loang), `--row-on-ai` (icon trên hàng đang xem)                                                                                                                                 | chỉ cho dấu hiệu AI, không dùng làm màu cảnh báo                                   |
| Số đỏ của chuông   | `--noti-badge`, `--noti-badge-text`                                                                                                                                                                                                                                | chỉ số thông báo mới ở nút chuông                                                  |
| Chú thích nổi      | `--tooltip-bg`, `--tooltip-text`                                                                                                                                                                                                                                   | chỉ cho `<Tooltip>`                                                                |
| Hạn mức Muse       | `--color-quota-week-low` (+ `-soft`, `-ink`), `--color-quota-extra`                                                                                                                                                                                                | tuần còn dưới 20% (vàng), thanh bổ sung; thanh đã hết dùng `--color-danger-strong` |
| Thanh bên          | `--sidebar-bg`, `--sidebar-raised`, `--sidebar-hover`, `--sidebar-input`, `--sidebar-border`, `--sidebar-text`, `--sidebar-text-secondary`, `--sidebar-text-muted`, `--sidebar-selected`, `--sidebar-focus`                                                        | chỉ dùng qua class `.theme-sidebar`                                                |
| Khung app          | `--shell` (nền loang), `--row-on`, `--row-on-text`, `--row-on-shadow` (hàng đang xem), `--field-bg`, `--field-line` (ô địa chỉ), `--tab-bg`, `--tab-shadow`, `--art-1..3` (hình màn chào)                                                                          | chỉ phần nằm trên nền loang                                                        |
| Lớp phủ/bóng       | `--color-overlay`, `--color-overlay-lock`, `--shadow-menu`, `--shadow-dialog`                                                                                                                                                                                      | sau hộp thoại, màn khóa, menu, hộp thoại                                           |
| Chữ                | `--font-family`, `--font-mono`, `--font-size-xs/sm/md/lg/xl/2xl` (11/12/13/15/18/22), `--font-weight-regular/semibold/bold`, `--line-height`, `--line-height-tight`, `--letter-spacing-caps`                                                                       |                                                                                    |
| Kích thước         | `--space-1` … `--space-6` (4…32), `--control-height-sm/md` (28/32), `--row-height` (30, hàng trong menu và danh sách), `--sidebar-row-height` (38 gồm khe 2), `--table-row-height` (40), `--radius-sm/md/lg/full` (6/9/18), `--page-radius` (14), `--border-width` |                                                                                    |
| Focus, chuyển động | `--focus-ring`, `--duration-fast`, `--ease-out`                                                                                                                                                                                                                    | `:focus-visible`, chuyển màu nút                                                   |

Vùng nằm trên nền loang (`.theme-sidebar`, `.toolbar`, `.page-strip`, `.main-intro`) gán lại token ngữ nghĩa nên thành phần bên trong tự đổi màu; menu và hộp nổi mở từ đó tự về màu thẻ. Đừng viết `[data-theme='dark'] .xxx { color: … }`: thêm token. Thêm token mới chỉ khi không token nào khớp, ghi vào bảng này và `DESIGN.md` trong cùng commit.

## 3. Mẫu component

Class dùng chung ở `styles/components.css` (bảng đầy đủ ở `DESIGN.md` › Components). Class cũ phía trên được thay dần ở UI-4; khi sửa một màn, chuyển nó sang class dùng chung.

- **Nút**: `.btn` (phụ), `.btn-primary`, `.btn-danger` (chỉ cho xóa), `.btn-ghost`, `.btn-icon`, `.btn-sm`. Mỗi màn tối đa một nút chính. Đang lưu: `aria-busy="true"` (tự hiện vòng xoay). Nút chỉ có icon phải có `aria-label` và `title`.
- **Component dùng chung (đợt 3, bắt buộc, test `scripts/checks/ui-patterns.test.ts` chặn mẫu cũ)**:
  - Ô nhập trong form: `<Field id label optional hint error>` (`components/Field.tsx`) bọc một `input`/`select`/`textarea`. Thân form trong hộp thoại: `bodyClassName="form-fields"`. Không viết `<label>chữ<input/></label>` và không dùng `.form` cũ trong hộp thoại (nhãn đậm làm chữ trong ô đậm theo, ô chọn mất mũi tên).
  - Báo lỗi: hiện **mọi** ô sai cùng lúc. Hàm kiểm tra dừng ở lỗi đầu thì dùng `collectFieldErrors` (`field-errors.ts`).
  - Menu lệnh: `<MenuList>` (`components/MenuList.tsx`): mở là focus mục đầu, ↑/↓/Home/End, Esc đóng và trả focus về nút mở. Trong vùng cuộn thêm `floating`, mở bằng chuột phải thêm `at` (tự lật lên, không bị cắt). Menu tài khoản ở thanh bên và bảng lấy cùng danh sách mục từ `account-menu.ts`. Menu dài thì chia nhóm bằng `separator`, mục ít dùng để trong `children` của "Hiện thêm lựa chọn" (bảng con bên cạnh, chỉ một tầng), Xóa luôn đứng cuối. Không tự vẽ `role="menu"`.
  - Chú thích: `<InfoTip>` (chữ (i)), hoặc `<Tooltip>` đặt trong phần tử được chú thích: hộp nền tối có mũi nhọn (chủ dự án chốt 2026-12-30). Mục menu cần giải thích thì dùng `info` của `MenuEntry`.
  - Ô mật khẩu: `<PasswordInput>` (`components/PasswordInput.tsx`), không viết `type="password"` tay (ô PIN dùng `PinInput`). `value` null là đã có mật khẩu lưu; `onReveal` lấy mật khẩu khi bấm nút mắt.
  - Ô chọn loại hoặc proxy: `<IconSelect>` với `typeOptions` / `proxyOptions` (`components/icon-options.tsx`): icon loại, chấm trạng thái proxy đứng đầu.
  - Trống: `<EmptyState title hint action>` ở giữa vùng trống, không để chữ nhỏ ở góc.
  - Menu/khối nổi đè lên vùng trang web phải ẩn trang (WebContentsView vẽ trên HTML): gọi `useCoversPage(open)` (`hooks/usePageCovers.tsx`) ngay trong component đó; hộp dùng `Dialog` thì đã có sẵn. `TabArea` tự chiếu trực tiếp trang vào chỗ đó, không để ô trắng.
  - Bảng nổi mở từ vùng nền loang (thanh bên, thanh địa chỉ) phải có class nằm trong ba danh sách `:is(dialog, .menu-list, …)` (ở `styles/base.css`, `components.css`, `type-icons.css`), không thì nền trong suốt.
  - CSS cho form của một màn (`.xxx-screen form`) phải loại form của hộp thoại: `form:not(.dialog-form)`.
  - Phần tử nổi (`position: absolute`) không dùng `transform` để căn giữa nếu bên trong có menu: `transform` tạo lớp xếp chồng riêng, menu bị các hàng sau đè.
- **Ô nhập**: `.field` > `label.field-label` + `.input` (cả `select`, `textarea`) + `.field-hint` hoặc `.field-error` (`role="alert"`, ô có `aria-invalid="true"` và `aria-describedby`). "(không bắt buộc)" đặt trong `span.optional`. Viền ô nhập dùng `--color-border-strong` (≥ 3:1). Ô tên đăng nhập, mã 2FA, URL, nhãn: `spellCheck={false}`; ô không phải mật khẩu của chính Tabby: `autoComplete="off"`. Thông báo thành công dùng `.notice-success` với `role="status"`. Không dùng `alert()`/`confirm()`: dùng `ConfirmDialog`.
- **Hộp thoại**: dùng `Dialog.tsx` (thẻ `<dialog>` modal: tiêu đề, focus vào ô đầu tiên, Esc để đóng). Khi hộp thoại mở, trang web của tab bị ẩn (main làm sẵn).
- **Cài đặt**: hộp modal `SettingsScreen.tsx` (`<dialog class="settings-dialog">`, 880×620, co lại ở 900×600): đầu hộp có tiêu đề và nút X (`settings.close`), menu mục bên trái (`.settings-nav`, mục đang xem `aria-current="page"`), nội dung cuộn bên phải. Chỉ đóng bằng X hoặc Esc, bấm ra ngoài không đóng. Màn cài đặt mới thêm thành một mục ở đây, không làm trang riêng.
- **Thanh bên**: `.theme-sidebar`; hàng dùng `.nav-row` (cao 36 px) với `.type-mark` (màu loại), `.nav-row-label` (cắt "…"), `.nav-row-meta`; tab đang xem `aria-current="true"`; tab ngủ thêm `.sleeping` và chữ "ngủ". Nhãn nhóm `.nav-heading`. Thanh bên là **danh sách phẳng các trình duyệt riêng đang mở**, xếp theo số (0.49.0), không có dòng loại: số thứ tự `.row-slot` mờ ở đầu hàng, icon loại (dòng "Trống" lấy icon của loại chọn ở nút +), rồi `ID (tên hiển thị) - tên đăng nhập`; tài khoản chưa mở chỉ ở màn Quản lý tài khoản, loại quản lý ở hộp `AccountTypesDialog` của màn đó. Trình duyệt có từ hai tài khoản (0.71.0): một dòng cho trình duyệt mang tên tab đầu tiên, các tài khoản thụt vào dưới (`.account-item.child`), tab trong dải có icon loại và `#ID` (`.page-tab-owner`). Nút + cạnh tiêu đề mở menu loại. **Đang mở** ở khung phải: nền đặc `--row-on` (trắng ở Hiện đại, navy ở Sáng và Tối), chữ đậm (`.viewing`); **đang chọn**: chỉ viền xanh (`.focused`, `.picked` thêm ✓). Trong hàng **không có nút**: thao tác bằng nhấp đúp, Enter, chuột phải hoặc Shift+F10; di chuột chỉ đổi nền, không được thêm hay đẩy phần tử nào. Trình duyệt được đặt tên thì hàng mang tên đó (chuột phải hoặc F2, sửa ngay tại hàng bằng `<CellEditor>` trong `.renaming`); tab mới chưa có loại dùng `<BlankIcon>`.
- **Dấu hiệu AI** (`AiMark`, `AiPill`, `AiPanel`): chỉ dùng **một icon robot** và **một màu cam** cho mọi trạng thái, từ icon tới khung khoanh (chủ dự án chốt); đã dừng thì icon mờ, không viền trang. Điều khiển hay chỉ xem thì đọc ở chữ, chỗ chỉ có icon thì có `title`. Dòng báo và bảng nổi là trang riêng vẽ trên trang web (`src/main/ai-overlay.ts`), không đẩy trang. Màu viền trang ở `src/shared/ai-colors.ts` phải khớp token (có test).
- **Chuông thông báo** (`NotificationPanel`, `NotificationsScreen`, `NotificationIcon`): bảng thả từ nút chuông, không dùng cho báo lỗi của form. Dòng chưa đọc có chấm và chữ rõ hơn; việc AI làm có robot cam ở góc icon. Câu chữ lấy từ `activity-text.ts`, không ghép chuỗi trong component. Nhóm "Cần xử lý" (`AlertGroup`, chữ ở `alert-text.ts`) ghim trên cùng: đỏ là đang lỗi, vàng (`.noti-alert-warning`) là sắp tới.
- **Tiện ích** (`UtilityMenu`, `UtilitiesScreen`, CSS `styles/utilities.css`): bảng thả 3 cột từ nút Tiện ích, mỗi tiện ích một icon trong ô `.utility-icon`; hàng tab là các tiện ích đang mở, không bỏ hàng tab dù chỉ có một (chủ dự án chốt 2027-01-02). Lần đầu mở mà phải tải thì hiện `.utility-loader`, không hỏi trước.
- **Danh sách tải** (`TransferTable`, CSS `styles/trash-downloads.css`): hộp Tải về và cột phải của tiện ích Tải video dùng chung: ô tìm, bấm tiêu đề để sắp xếp, mặc định mới nhất trước, nhấp đúp mở file, chuột phải xem thao tác, nút lọc cạnh ô tìm (`TransferFilters`; đang tìm hoặc lọc thì “Bỏ các mục đã xong” chỉ bỏ mục đang hiện); nút của hàng chỉ ở ô Trạng thái. Cột ẩn dần theo bề rộng của bảng (`@container transfer`).
- **Tên trang video** luôn có `<VideoSiteIcon>` đứng trước. **Không hiện tên công cụ bên trong** (yt-dlp, ffmpeg, Deno) ở giao diện, lỗi hay lời AI (chủ dự án, 2027-01-02).
- **Chọn một trong vài ô** (`ChoiceGroup`): `.choices` > `.choice` (`role="radio"`, mũi tên để chuyển, ô không dùng được thì `disabled` và viền đứt).
- **Ô chọn tài khoản** (`AccountPicker`): cạnh nút Tải lại, `.picker-button` + `.picker-popup` (ô tìm `combobox`, danh sách `listbox` theo nhóm loại). Chỗ hẹp chỉ cắt `.picker-name`, không cắt `.picker-id`. Trình duyệt chưa có tài khoản ghi "Trống" (chữ nghiêng `.blank-label` ở thanh bên). Ô này theo **tab đang xem**: tab đã lưu thành tài khoản nào thì hiện tài khoản đó.
- **Nút Lưu tài khoản** (`SaveAccount`): cuối thanh công cụ của **mọi** trình duyệt, chỉ khi tab chưa thuộc tài khoản nào; lúc đó ẩn nút Đăng nhập. Câu hỏi khi lưu là `SaveTypeDialog`, `SaveQuestionDialog`; thứ tự hỏi ở `src/shared/save-steps.ts`.
- **Tên loại tài khoản luôn có icon loại đứng ngay trước** (chủ dự án, 2026-12-29), ở mọi nơi, kể cả trong câu: `<TypeText text={t(khóa, { type: TYPE_SLOT })} type={…}>` khi có loại, `<TypeName name>` khi chỉ biết tên. Chỉ chừa chỗ không vẽ được icon: tooltip, `aria-label`, thông báo và hộp hỏi của Windows.
- **Tên proxy** ở mọi bảng, chip, danh sách có `<ProxyDot status>` ngay trước; thêm `decorative` khi chữ trạng thái đã ở cạnh. Không tự viết class `proxy-dot` (test `ui-patterns.test.ts` chặn). Tên trong câu chữ thì không có chấm.
- **Nút proxy** (`ProxyPicker`) và nút Cookie: có ở **mọi** trình duyệt riêng, kể cả "Trống"; proxy và cookie là của tài khoản ở tab đang xem, không phải của riêng một tab trang. Nút có chấm `.proxy-dot` khi đang dùng proxy; cửa sổ ≤ 1000 px thì bỏ chữ "Không proxy", và bỏ cả tên khi có nút Lưu tài khoản (tên vẫn ở `title`).
- **Thanh tìm trong trang** (`FindBar`, Ctrl+F): hàng `.toolbar.find-bar` cao 40 px dưới thanh địa chỉ, căn phải, đẩy trang xuống (không nổi trên trang vì trang web vẽ đè lên HTML). Phím tắt mới của app đi qua `app:shortcut`, không làm gì khi có hộp thoại đang mở; nút có phím tắt thì ghi phím trong `title`.
- **Tìm nhanh Ctrl+K**: `<dialog class="palette theme-sidebar">` với `.palette-search`, `.palette-results` (`role="listbox"`, mục `role="option"` + `aria-selected`), `.palette-footer`.
- **Menu, bảng, thông báo**: `.menu-list`/`.menu-item`, `table.table` (cột số `.num`), `.notice` (+ `-success`, `-error`, `-warning`).
- **Bảng quản lý** (quyết định 2026-12-22, đợt 4): dùng hook `useRowTable`, **không có cột Thao tác, không có cột ô chọn**. Chọn hàng như thanh bên và Windows Explorer (bấm, Ctrl, Shift, ↑/↓, Ctrl+A, Delete, Esc); hàng chọn có nền + ✓ trong cột ID (ghim trái). Chuột phải mở `MenuList at=…` cho cả nhóm đang chọn. Sửa trong ô bằng `<CellEditor>` (bấm lại vào ô của hàng đang chọn hoặc F2). Đếm và nút hàng loạt ở `<TableStatusBar>` dưới đáy, cao cố định: không đặt trên bảng vì làm hàng nhảy dưới con trỏ. Bảng proxy: nhấp đúp vào ô là sửa ô (`doubleClick: 'edit'`), Enter không làm gì, hộp sửa đầy đủ chỉ mở từ chuột phải › Sửa. Cột có/không là ô tick `.table-check` sửa ngay. Bộ lọc có chip thì có nút "Xóa bộ lọc". Ctrl + phím di chuyển chỉ đổi hàng đang đứng, Space chọn / bỏ chọn. Bảng trong hộp thoại (mẫu: `CookieManagerDialog`) theo đúng các luật này; tin "đã xong" đặt ở `message` của `TableStatusBar`, vừa xóa thì thay thanh đáy bằng `UndoBar`; form sửa là `<Dialog>` anh em, không lồng.
- **Form báo lỗi**: mọi ô sai cùng lúc, viền đỏ, con trỏ nhảy tới ô sai đầu tiên (`Dialog` tự làm; form khác dùng `useFocusInvalid`). **Cài đặt không có nút Lưu**: ô tick, ô chọn áp ngay; ô nhập lưu khi rời ô hoặc Enter, sai thì báo lỗi và giữ giá trị cũ, Esc trả lại giá trị đang lưu (lần nữa mới đóng hộp). Ô PIN chỉ dùng `PinInput`: con trỏ không đứng sau ô trống.
- **Mục gập "Nâng cao"**: `<details>` + `summary.disclosure` có `ChevronRightIcon` (xoay khi mở), không dùng tam giác mặc định. Nội dung trong `<details>` không nhận `gap` của form: tự đặt margin.
- **Hộp thoại trống**: hộp cao cố định (Thùng rác, Tải về) khi trống dùng `height: fit-content`, không dùng `auto` (dialog modal có inset 0 nên `auto` giãn kín màn).
- **Tự kiểm tra**: luôn chụp ảnh cặp **trước/sau** ở 1280×860 **và** 900×600, cả tiếng Anh (chữ dài hơn); kịch bản chụp không được bấm bằng locator vào ô trong cột ghim nếu cần ảnh không cuộn (Playwright tự cuộn).
- **Trạng thái trống / đang tải / lỗi**: `.empty-state` (+ `.empty-state-title`, một câu nói làm gì tiếp, tối đa một nút), `.spinner`, `.notice-error`.
- **Vùng chính không có tab đang xem**: luôn là `IntroScreen` (`.main-intro`, nhãn `.main-intro-status`), không làm màn trống khác.
- **Icon**: SVG nội tuyến 16 px, nét 1.4–1.6, `stroke="currentColor"`; không thêm thư viện icon (file cài phải nhỏ), không dùng emoji/ký tự Unicode làm icon ở màn mới.

## 4. Chữ hiển thị

- Mọi chữ qua i18next, thêm khóa **cùng lúc** vào `src/renderer/src/i18n/vi.json` và `en.json` (cùng tên khóa, test kiểm tra hai file khớp nhau).
- Tiếng Việt là bản chính: câu ngắn, viết hoa chữ đầu câu, không thuật ngữ kỹ thuật (không "partition", "IPC", "token" trừ màn MCP dành cho người dùng nâng cao).
- Dấu ngoặc kép cong “…”, dấu ba chấm `…` (một ký tự). Câu có số đếm dùng số nhiều i18next (`_zero`, `_one`, `_other`) để không ra câu kiểu "cả 0 tài khoản".
- Nút là động từ: "Lưu", "Thêm tài khoản", "Xóa vĩnh viễn". Lỗi nói chuyện gì sai và cách sửa: "Mật khẩu chính phải gồm đúng 6 chữ số."
- Nếu có skill `design:ux-copy` thì dùng nó để rà chữ của màn hình mới.

## 5. Trợ năng

- Đi được toàn bộ bằng bàn phím: Tab theo thứ tự đọc, Enter gửi form, Esc đóng hộp thoại, `:focus-visible` luôn thấy rõ (`--focus-ring`).
- Tương phản chữ thường ≥ 4.5:1 với nền (token đã đạt, kể cả trong `.theme-sidebar`; đừng làm nhạt thêm `--color-text-muted`).
- Không dùng màu là cách duy nhất để báo trạng thái (thêm chữ hoặc icon).
- Test component tìm phần tử theo vai trò và nhãn (`getByRole`, `getByLabelText`), như các file `*.test.tsx` hiện có. Nếu có skill `design:accessibility-review` thì chạy cho màn hình mới.

## 6. Giới hạn kỹ thuật

- React 19 + CSS thuần trong `src/renderer/src/styles/`, mỗi vùng một file, nạp theo thứ tự ở `styles.css` (đừng xếp lại); không thêm framework CSS hay thư viện UI (giữ file cài nhỏ).
- Cửa sổ nhỏ nhất 900×600 (`src/main/window-options.ts`): giao diện không được tràn hay chồng chữ ở kích thước này.
- `src/renderer/src/env.d.ts` và `src/preload/index.ts` là file chỉ Claude sửa (xem `CLAUDE.md`). DeepSeek làm UI thì dán mục 2–5 của skill này vào đề bài.

## 7. Skill hỗ trợ trong repo

Bốn skill ngoài nằm cạnh skill này (nguồn và quy tắc ở `.claude/skills/README.md`). Skill này đứng trên hết khi chúng gợi ý khác.

- `frontend-design`: khi dựng màn mới, để bố cục và chữ có chủ đích.
- `ui-ux-pro-max`: tra quy tắc UX, màu, chữ, trợ năng; không dùng để đổi phong cách Navy.
- `impeccable`: critique và polish màn đã làm.
- `web-design-guidelines`: rà code giao diện theo quy tắc trợ năng và tương tác.

## 8. Tự kiểm tra

1. `npm run lint && npm run typecheck && npm test && npm run build` xanh.
2. **Rà soát cả app trước và sau khi sửa** bằng `scripts/e2e/ui-audit-full.mjs` (đi qua mọi màn chính ở 1280×860 và 900×600, `LANG_UI=en` cho tiếng Anh, `THEME=light|dark|modern`; `theme.mjs` chụp cả ba theme; chạy cùng kịch bản trên bản cũ để có ảnh trước). Kịch bản chạy `layout-checks.mjs` ở mỗi ảnh: thanh địa chỉ bị bóp, phần tử đè nhau, cuộn ngang, tab trang quá hẹp, tên bị cắt khi còn chỗ, ô nhập chữ đậm, khoảng trống lạ trong hộp thoại, menu bị đè. Có lỗi thì thoát mã 1. Mỗi lỗi giao diện mới sửa xong: thêm một kiểm tra vào `layout-checks.mjs` hoặc `ui-patterns.test.ts` để lỗi đó không quay lại.
3. Chụp ảnh màn hình đã sửa: chạy app bằng Playwright `_electron` dưới `xvfb-run -a` như `scripts/e2e/*.mjs`, chụp ở 1280×860 và 900×600, xem ảnh và so với mục 1–5. Ảnh cho chủ dự án xem dùng `deviceScaleFactor: 2`.
4. Xem cả hai ngôn ngữ (chữ tiếng Anh thường dài hơn) và trạng thái trống/lỗi.
5. Nếu e2e ghi đè `docs/screenshots/`, chạy `git checkout docs/screenshots` trừ khi cố ý cập nhật ảnh.
