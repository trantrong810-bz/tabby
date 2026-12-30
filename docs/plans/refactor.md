# Refactor Tabby: kế hoạch tổng

Chủ dự án yêu cầu 2026-12-30: "Là một techlead, em lên kế hoạch refactoring". Trạng thái: chủ dự án duyệt 2026-12-30 ("Ok. Làm đi"), **cả 6 đợt xong** cùng ngày (kèm hai lỗi ở `sua-esc-con-tro.md`). Đã thử trên Windows 2026-12-30 (16 trong 20 kịch bản xanh, 4 đỏ do kịch bản, xem `docs/to-do.md`) và phát hành ở 0.75.18. Đây là kế hoạch tổng. Mỗi đợt có file kế hoạch riêng (`docs/plans/refactor-dot-N.md`, có `## Task N` cho từng subagent) viết ngay trước khi làm đợt đó, vì code thay đổi mỗi ngày.

**Mục tiêu:** thêm một tính năng thì sửa ít file hơn, file nhỏ để model rẻ viết được, không đổi gì người dùng nhìn thấy.

## 1. Hiện trạng (đo trên 0.75.0, 2026-12-30)

Phần đang tốt, giữ nguyên:

- 217 file test, 2.215 test xanh trong 55 giây. TypeScript strict, ESLint có kiểm kiểu.
- Code trùng lặp chỉ 0,46% (`jscpd`), một vòng import (`mcp/activity.ts` và `mcp/scope.ts`, một chiều chỉ là `import type` nên vô hại lúc chạy).
- Phần lớn module trong `src/main` nhỏ, nhận phụ thuộc qua tham số và có test riêng.

Vấn đề nằm ở **vài file nối mọi thứ với nhau**, và chúng phình nhanh:

| File | 22-12 | 25-12 | 30-12 | Số commit đã sửa |
|---|---|---|---|---|
| `src/main/index.ts` | 832 | 1.445 | **1.838** dòng | 28 |
| `src/renderer/src/App.tsx` | 664 | 903 | **1.113** | 22 |
| `src/renderer/src/styles.css` | 4.076 | 5.638 | **6.358** | 32 |
| `src/main/tabs.ts` | 685 | 926 | **1.226** | 16 |

| Mã | Vấn đề | Hậu quả |
|---|---|---|
| V1 | `index.ts`: gần như toàn bộ nằm trong một hàm `whenReady` dài khoảng 1.600 dòng, hơn 100 biến dùng chung. Tám biến khai báo `null` rồi gán sau (`proxyManager`, `alerts`, `typeIcons`...) vì các phần cần nhau | Không có test đơn vị nào. Đổi thứ tự khởi tạo có thể hỏng mà TypeScript không báo |
| V2 | Thêm một hàm IPC phải sửa nhiều nơi: hợp đồng, preload, `ipc.ts`, `index.ts`, `test-api.ts`, test. Từ 22-12, đa số commit đụng `ipc-contract.ts` sửa 6 đến 8 file lõi. `registerIpc` nhận **26 tham số theo thứ tự** | Tốn token, dễ xung đột khi hai thread chạy song song |
| V3 | `App.tsx`: 28 `useState`, 14 `useEffect`. Ba biến riêng cho một việc "đang ở màn nào". "Có hộp nào che trang không" là phép HOẶC của 15 điều kiện | Thêm hộp thoại mà quên một biến thì trang không ẩn, hoặc phím tắt chạy xuyên hộp thoại |
| V4 | 21 chỗ trong `src/main` tìm một tài khoản hay một loại bằng `list…().find(…)`. Với 1.000 tài khoản: đọc cả danh sách 3,2 ms, đọc một dòng 0,017 ms | Phí CPU của tiến trình chính, tăng theo số tài khoản |
| V5 | 9 file DeepSeek được phép viết nhưng quá 20 KB; năm file trong đó trên 25 KB nên phải bỏ qua DeepSeek (`big-file`) | Phần hay sửa nhất rơi về Claude, đắt hơn |
| V6 | E2E là lưới an toàn duy nhất của `index.ts` nhưng CI không chạy, và `playwright-core` không khai báo trong `package.json`. Chạy thử 27 kịch bản: **16 xanh, 11 không xanh** (mục 6) | Refactor `index.ts` lúc này là làm không có lưới |
| V7 | `CLAUDE.md` 22,5 KB, một nửa là nhật ký các đợt cũ, nạp vào mọi phiên | Tốn token ở mọi thread |

V4 đếm bằng `grep`; số ở V6 đo trên cloud, mạng cách ly.

## 2. Nguyên tắc

1. **Không đổi hành vi, không đổi dữ liệu.** Gặp lỗi thì ghi vào `docs/to-do.md` và sửa ở PR riêng.
2. **Không dừng làm tính năng.** Mỗi đợt là 1 đến 3 PR nhỏ, mỗi PR bấm merge là app chạy được. Đợt nào dừng ở đâu cũng không để lại code dở.
3. **Chuyển code và sửa code ở hai commit khác nhau.** Commit chuyển chỉ cắt dán, đọc bằng `git diff --color-moved`.
4. **Không viết lại**, không đổi thư viện, không thêm thư viện quản lý trạng thái hay DI.
5. **File bảo mật tách ra vẫn là file bảo mật.** File mới sinh ra từ file "chỉ Claude được sửa" phải vào `PROTECTED` (`scripts/ds-task.mjs`) và danh sách ở `CLAUDE.md` trong chính commit đó. `scripts/ds-task.test.mjs` chỉ giữ hai danh sách khớp nhau, không biết có file mới bị sót, nên đây là mục phải soát tay ở mọi PR.

## 3. Các đợt

Thứ tự theo rủi ro và lợi ích: có lưới trước, rồi tới phần chắc chắn an toàn, phần khó nhất làm sau khi lưới đã chạy ổn.

### Đợt 0. Lưới an toàn (1 PR, nền của mọi đợt sau)

- Khai báo `playwright-core` ở `devDependencies`. Thêm `npm run e2e`: chạy bộ kịch bản chọn lọc, song song, mỗi app một mạng riêng (trên Linux dùng `unshare -n`, nhờ vậy các kịch bản có MCP không tranh cổng như ghi ở `docs/quy-tac-lam-viec.md`).
- Bộ chọn lọc ban đầu: `trinh-duyet-rieng`, `trinh-duyet-trong`, `nhieu-tai-khoan-mot-trinh-duyet`, `khi-khoi-dong`, `proxy-moi-trinh-duyet`, `proxy-dot-1`, `mcp-toan-quyen`, `luu-tai-khoan-moi-tab`, `khay-he-thong`, `trang-phia-sau`. Mỗi kịch bản mất 6 đến 22 giây.
- Sửa kịch bản cũ theo giao diện hiện tại: `gd1-dot3-isolation` (cách ly phiên, quan trọng nhất), `gd2-dot1-vault`, `gd2-dot2-pin`, `pin-tuy-chon`, `hop-cookie`. Các kịch bản khác hỏng: sửa hoặc xóa, không để kịch bản chết.
- Thêm job `e2e` trên `ubuntu-latest` vào CI cho mọi PR. Chạy ổn 10 PR liên tiếp thì mới đặt thành bắt buộc.
- Chốt kích thước: test ở `scripts/checks/` cho mỗi file code tối đa 600 dòng; file đang vượt ghi mức hiện tại, **chỉ được giảm**. Thêm kiểm tra không có vòng import lúc chạy.
- Test hợp đồng IPC: mọi kênh trong `IPC` có đúng một `handle`, và mọi hàm của `AppApi` có trong preload.

**Xong khi:** bộ chọn lọc và năm kịch bản trên xanh ở CI. Cố ý làm hỏng một chỗ nối trong `index.ts` thì `e2e` phải đỏ.

### Đợt 1. Tách `styles.css` (1 PR, rủi ro gần bằng 0)

- `src/renderer/src/styles/`: `tokens.css`, `base.css`, rồi mỗi vùng một file (thanh bên, thanh công cụ, hộp thoại, Cài đặt, các bảng, PIN, Thùng rác...). `styles.css` chỉ còn các dòng `@import` **đúng thứ tự cũ**.
- Bốn test đọc `styles.css` chuyển sang một hàm chung ghép các file. Sửa đường dẫn ở `DESIGN.md` và skill `tabby-ui`.
- Bằng chứng: đã thử ngày 2026-12-30, CSS sau build **giống hệt** bản cũ (cùng mã băm sau khi định dạng lại). Dùng phép so này làm điều kiện xong.
- Dọn riêng, commit khác: khoảng 40 class có vẻ không còn dùng (phải soát tay, vì một số tên được ghép lúc chạy như `import-status-…`).

### Đợt 2. Đường ống IPC (2 PR)

1. `registerIpc(ipcMain, deps)` nhận **một đối tượng** thay cho 26 tham số. Tách thành `src/main/ipc/<vùng>.ts` (tài khoản, tab, cookie, nhập tài khoản, proxy, kho và PIN, MCP, thông báo, app); `ipc.ts` giữ phần kiểm tra người gửi, khóa app và `asUser`, đúng một chỗ như hiện nay.
2. Preload dựng từ bảng `tên hàm → kênh` ở `src/shared`, viết tay phần sự kiện `on…`. `createMockApi` có giá trị mặc định cho hàm chưa khai báo. Preload vẫn chỉ gọi được các kênh cố định trong bảng.

**Xong khi:** thêm một hàm IPC chỉ còn sửa 3 nơi: hợp đồng, handler, chỗ dùng. Thêm `src/main/ipc/` vào `PROTECTED`. Claude làm hết, vì đây đều là file bảo mật.

### Đợt 3. Chia `src/main/index.ts` (3 PR)

Theo mẫu đã có `type-icons-setup.ts`: mỗi phần là một hàm `setupX(deps)` trả về đối tượng, có test với phụ thuộc giả.

| PR | Tách ra | Ghi chú |
|---|---|---|
| 3a, phần lá | `updates-setup.ts`, `tray-setup.ts`, `file-dialogs.ts` (3 hộp mở file, 5 hộp lưu file đang lặp cùng một kiểu), `shell.ts` (một hàm `send` thay 17 chỗ `webContents.send`, phần lớn kèm kiểm `isDestroyed`), `e2e-env.ts` | Không phụ thuộc vòng, làm trước |
| 3b, dữ liệu | `repo.getAccount(id)`, `getAccountByUid(uid)`, `getAccountType(id)` thay `list…().find(…)` (V4); `cookies-controller.ts`; `muse-setup.ts`; `alerts-setup.ts` | Có đo trước và sau |
| 3c, lõi | `ai-overlay-setup.ts`, `lock-setup.ts`, `proxy-setup.ts`, `tabs-setup.ts`, `mcp-setup.ts` | Khó nhất. Phần nào cần nhau thì nối bằng sự kiện hoặc hàm truyền vào, bỏ dần tám biến `null` gán sau |

**Xong khi:** `index.ts` dưới 400 dòng, chỉ còn thứ tự khởi tạo và thứ tự đóng app. Thứ tự `close` và `will-quit` giữ nguyên từng bước. Phần khóa, proxy, quyền do Claude làm và vào `PROTECTED`.

### Đợt 4. `App.tsx` và các màn lớn (3 PR)

Kế hoạch: `refactor-dot-4.md`. Làm trước thread "Thêm sắp xếp cột ở màn thông báo" (bản minor, merge là tự phát hành), nên không đụng `NotificationsScreen.tsx` và `NotificationPanel.tsx`.

1. `useScreens` (một biến cho màn đang mở thay ba biến); `useCoversPage()`: bảng hay hộp nào che trang thì **tự khai báo** khi hiện, thay phép HOẶC đó và 5 `onPopupChange`. Vẫn phân biệt "che trang" với "chặn phím tắt", vì gợi ý của ô địa chỉ chỉ ẩn trang.
2. Tách `BrowserView` (dải tab, thanh công cụ, thanh tìm, vùng trang), `AppDialogs`, `useAppShortcuts`, `useNotifications`. `App.tsx` còn dưới 350 dòng.
3. `AccountsScreen`: tách `useAccountsView` (bộ lọc, sắp xếp, nhớ trạng thái) và bảng lọc. `Sidebar`: tách từng loại hàng và phần bàn phím. Gộp phần trùng: `useNotice`, khung ô chọn của `AccountPicker` và `ProxyPicker`, hai hộp xuất file.

Đợt này giao được cho subagent nhiều nhất. Chụp ảnh trước và sau ở 1280 và 900 như thường lệ, ảnh phải giống nhau.

### Đợt 5. `tabs.ts` và tool MCP (2 PR)

Kế hoạch và kết quả: `refactor-dot-5.md`.

- `TabManager` giữ nguyên hàm công khai. Tách `browser-strips.ts` (thứ tự tab, tên trình duyệt, tab vừa đóng), `page-events.ts` (nối sự kiện của trang), và `tab-security.ts` (`secureWebContents`, vào `PROTECTED`). Nhờ đó `tabs.ts` không còn là file "một phần chỉ Claude".
- `mcp/tools.ts` chia theo vùng như `manage-tools.ts`. Cờ `changesData` đặt ngay ở từng tool, bỏ hai danh sách tên `DATA_TOOLS`, `MANAGE_DATA_TOOLS` (quên thêm tên thì giao diện không tải lại). Test chốt: 67 tool, tên, mô tả và tham số không đổi một chữ.

### Đợt 6. Tài liệu (1 PR, làm lúc nào cũng được)

Merge xong đợt này, thử app một lượt trên Windows rồi mới phát hành (`docs/to-do.md`).

Chuyển nhật ký các đợt trong `CLAUDE.md` sang `docs/lich-su.md`, để lại khoảng 10 dòng "đang ở đâu". Thêm sơ đồ module ngắn sau đợt 3. `CLAUDE.md` giảm khoảng một nửa.

Kế hoạch và kết quả: `refactor-dot-6.md`.

## 4. Cố ý không làm

- Tách `i18n/vi.json`, `en.json`: hay sửa nhưng chỉ thêm dòng, tách ra không giảm lỗi.
- Chia `src/shared/types.ts`, `validation.ts`: chưa gây lỗi. Xem lại sau đợt 2 nếu token mỗi task vẫn cao.
- Xếp lại thư mục `src/main`: đổi đường dẫn hàng loạt làm mất dấu `git blame`, và dễ làm sót file trong danh sách bảo vệ.
- Sửa migration cũ trong `db.ts`.

## 5. Chia việc: subagent dùng model rẻ

Chủ dự án 2026-12-30: "Hiện tại đang tạm thời không dùng deepseek. Em sẽ dùng subagent là các model rẻ hơn chứ?" Và về các đợt tốn token trước đây: lỗi là do cách chia việc.

| Ai | Việc |
|---|---|
| Opus (phiên chính) | Chia task, chữ ký hàm, test chốt hành vi viết trước, mọi file "chỉ Claude được sửa", đợt 0, 2, 3c, nối các phần vào `index.ts` và `App.tsx`, review, commit |
| Sonnet (subagent) | File mới và component có test sẵn: các hàm của 3a, 3b, phần lớn đợt 4, `browser-strips.ts` ở đợt 5 |
| Haiku (subagent) | Việc máy móc: cắt dán nguyên văn sang file mới, sửa import, đổi đường dẫn, tách `styles.css`, soát class CSS thừa, chuyển nhật ký ở đợt 6 |

Cách chia để không tốn token:

1. Mỗi task một việc, một file mới kèm test, đề bài dưới 2.700 ký tự.
2. Đề bài ghi sẵn file được sửa, file cần đọc (kèm khoảng dòng), chữ ký hàm, lệnh kiểm tra của riêng task. Subagent không tự dò repo.
3. Chỉ chạy song song các task không chung file. Phiên chính nối phần chung một lần ở cuối.
4. Hỏng vì đề bài quá to thì chia nhỏ, không chạy lại y nguyên. Hỏng hai lần thì phiên chính tự làm.
5. File cắt dán: phiên chính so bằng `git diff --color-moved` trước khi commit.
6. Báo cáo cuối đợt ghi model và token từng task. PR 3a là lần đo đầu tiên; tốn hơn tự làm thì đổi cách.

Trong lúc tạm dừng DeepSeek, commit có code ghi `DeepSeek: skip owner: "tạm thời không dùng deepseek" (2026-12-30)`. Khi dùng lại DeepSeek, việc cắt dán vẫn vướng chốt (file mới nhỏ nên không ghi được `big-file`, quá 30 dòng nên không ghi được `small`), lúc đó mới cần bàn thêm mã riêng.

## 6. Kết quả chạy thử e2e (2026-12-30, bản 0.75.0)

Chạy trên cloud, 3 đến 5 app cùng lúc, mỗi app một mạng cách ly không ra internet. Chưa gỡ lỗi từng kịch bản.

- **Xanh (16):** cai-dat-luu-ngay, chuong-thong-bao, gd2-dot4-lifecycle, khay-he-thong, khi-khoi-dong, luu-tai-khoan-moi-tab (lượt đầu trượt 1 trong 105 mục về con trỏ, chạy lại thì xanh), mcp-toan-quyen, muse-dot-1-page-control, nhieu-tai-khoan-mot-trinh-duyet, proxy-dot-1, proxy-moi-trinh-duyet, theo-doi-muse, trang-phia-sau, trang-toan-man-hinh, trinh-duyet-rieng, trinh-duyet-trong.
- **Có vẻ cũ hơn giao diện hiện tại (8):** gd1-dot3-isolation và gd1-dot6-mcp (chờ nút "Thêm loại tài khoản" ở chỗ không còn), gd1-dot9-single-instance (bấm X giờ thu xuống khay), gd2-dot1-vault, gd2-dot2-pin, pin-tuy-chon, gd2-dot6-downloads, hop-cookie. Trước khi sửa kịch bản phải xem có phải lỗi thật của app không.
- **Có thể do môi trường thử (3):** phim-tat-chrome (thiếu `openbox`), canh-bao (mạng cách ly nên app tưởng mất mạng), dau-hieu-ai (2 mục về màu viền vẽ trên màn hình).

## 7. Rủi ro

| Rủi ro | Cách chặn |
|---|---|
| Thứ tự khởi tạo hoặc đóng app đổi, mất cookie hay phiên | Đợt 0 trước; `khi-khoi-dong`, `trinh-duyet-trong` chạy ở mọi PR; phần lõi (3c) làm sau cùng trong đợt 3 |
| Code bảo mật rơi ra ngoài danh sách bảo vệ | Nguyên tắc 5, soát ở từng PR |
| Xung đột với thread làm tính năng | Mỗi PR nhỏ, merge trong ngày; không chạy đợt 3 và đợt 4 cùng lúc với tính năng sửa đúng file đó |
| Bản refactor tới máy người dùng lẫn trong bản tính năng, khó tìm lỗi | PR refactor là bản patch, không tự phát hành. Chỉ workflow Release tạo bản cài tải về được (CI chỉ thử đóng gói), nên chủ dự án dùng thử khi phát hành sau đợt cuối |

Quay lại: mỗi PR là một merge commit nên `git revert -m 1` là đủ, không có migration.

## Ảnh hưởng MCP

Không thêm, sửa hay bỏ tool nào ở mọi đợt. Đợt 5 chia lại file chứa tool, có test chốt danh sách, mô tả và tham số giữ nguyên.
