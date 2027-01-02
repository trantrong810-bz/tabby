# To-do

Danh sách việc chờ làm, xếp theo ưu tiên. Làm xong việc nào thì xoá dòng đó (ghi quyết định vào `docs/quyet-dinh.md`). Việc trong đợt đang chạy vẫn theo `docs/plans/`.

## Ưu tiên cao nhất (chủ dự án, 2026-12-19)

Đã xong cả 3 việc (loại Facebook/Muse có sẵn 0.9.0, mật khẩu chính 6 số 0.10.0, skill giao diện `.claude/skills/tabby-ui/`).

## Tiếp theo

- [ ] Chủ dự án thử **Tải video** ở bản cài (đã thử bản chạy từ mã nguồn trên Windows 2027-01-02): bấm Hủy giữa chừng, thông báo Windows, và tải bằng cách chat với Claude qua MCP.
- [ ] **App khóa lúc cửa sổ đang ẩn thì cửa sổ tự hiện lại** (thấy khi rà soát Tải video, 2027-01-02): `ready-to-show` ở `src/main/app-window.ts` chạy thêm lần nữa.
- [ ] Chủ dự án thử **Tải video bằng cookie** trên một video cần đăng nhập thật, bằng tài khoản phụ (0.81.0): máy thử chưa có tài khoản để dùng, mới thử với yt-dlp giả.
- [ ] Chủ dự án thử **Tải video bản 0.82.0** trên Windows: chọn vài video trong playlist thật, và tải Douyin có cookie. Không cookie thì Douyin từ chối ("Fresh cookies are needed", thử 2 link ngày 2027-01-02); có cookie thì chưa thử.
- [ ] **Menu chuột phải trong trang, đợt 3** (`docs/plans/menu-chuot-phai-trong-trang.md`): bản thử dịch cả trang.
- [ ] Chủ dự án thử trên trang thật: chế độ đọc với báo hay đọc, dán ảnh vào Google Lens, dán vào Gemini (cloud không vào được Google).
- [ ] Chủ dự án thử **In…** ở menu chuột phải trên Windows thật (cloud không có máy in nên chưa thử được hộp in).
- [ ] **Trang mở lúc cửa sổ Tabby bị che thì trống** (thấy trên máy chủ dự án 2026-12-25, bản 0.54.0): muse.ai chỉ dựng trang khi trình duyệt có vẽ, nên AI mở hoặc tải lại tab lúc Tabby bị cửa sổ khác che sẽ thấy trang trống tới khi Tabby hiện ra. Phần đọc hạn mức đã tránh được (vẽ vào bộ nhớ); tab thường thì chưa. Cùng lần đó `scroll_page` báo "Tabby is not running" hai lần dù app đang chạy, chưa rõ vì sao. Từ khi có khay hệ thống (2026-12-27), Tabby thu xuống khay cũng tính là bị che, nên lỗi này dễ gặp hơn.
- [ ] **`app.close()` có lần không xong trong 3 phút** (thấy một lần, 2026-12-30, ở cuối `scripts/e2e/luu-tai-khoan-moi-tab.mjs`, mọi kiểm tra đã xanh): chưa gặp lại, chưa rõ nguyên nhân. Gặp lại thì ghi bước nào của `close` / `will-quit` ở `src/main/index.ts` đang chờ.
- [ ] **Theo dõi mục "8: the page has the focus" của kịch bản `luu-tai-khoan-moi-tab`** (đỏ ở CI 2026-12-30, commit `64b16b4`): lúc đó không trang nào giữ con trỏ. Lặp hơn 300 lần trên cloud không gặp lại; đoán là máy CI chậm, đo khi hộp thoại chưa đóng xong. Kịch bản nay chờ con trỏ về trang rồi 300 ms sau xem lại, nên còn đỏ là lỗi thật. Lỗi con trỏ ở mục 19 đã sửa (`docs/plans/sua-esc-con-tro.md`).
- [ ] **DeepSeek tạm dừng** (chủ dự án, 2026-12-30; số dư -0,02 USD): khi muốn dùng lại thì nạp số dư và bỏ dòng tạm dừng ở đầu `CLAUDE.md`.
- [ ] **Kịch bản e2e còn đỏ, từ trước refactor** (Linux): `theme` (mở lại app thì `firstWindow()` có lúc bắt nhầm trang web; mục trang tối), `gd2-dot3-trash`, `gd2-dot4-freeze`, `dau-hieu-ai` (2 mục màu viền trên màn hình ảo).
- [ ] **Sửa 4 kịch bản e2e để chạy được trên Windows** (thử 2026-12-30, app 0.75.17 chạy đúng, chỉ kịch bản hỏng): `gd1-dot3-isolation` (dùng `mainWindow()` thay `firstWindow()`); `trinh-duyet-rieng` (Windows khóa file cookie khi app chạy, phải tắt app rồi mới đọc); `trinh-duyet-trong` (thư mục phiên "Trống" chỉ xóa được ở lần mở app sau); `khi-khoi-dong` (giả lập tắt đột ngột phải diệt đúng tiến trình app, không phải `cmd.exe` bọc ngoài).
- [ ] **Chưa thử trên Windows** (2026-12-30): cài bằng `.exe`/`.msi`, tự cập nhật thật, bấm icon ở khay, `gd2-dot1-vault`, `pin-tuy-chon`, `hop-cookie` (ba kịch bản này ghi đè clipboard).
- [ ] **`ds-task.mjs` tự dừng khi DeepSeek hết trần đầu ra mà không có code**, và in số dư trước khi chạy (đề xuất 2026-12-29, chờ chủ dự án đồng ý; bài học ở `docs/chien-luoc-ai.md` mục 5).
- [ ] Thử **lưu tài khoản ở mọi tab** (`docs/plans/luu-tai-khoan-moi-tab.md`) trên trang thật, cloud chỉ thử được trang giả: (1) loại nào đổi tab sang tài khoản mới mà vẫn đăng nhập thì thêm vào `COOKIE_ONLY_SITES` (`src/main/save-sign-in.ts`) để thôi cảnh báo; (2) tên cookie đăng nhập của Gemini, ChatGPT, Claude và nút đăng nhập của Muse có nhận đúng không; (3) chỉ Facebook có cookie nhận dạng, nên loại khác chưa nhận ra tài khoản trùng hay đổi người.
- [ ] Chủ dự án thử **khay hệ thống, tự chạy cùng Windows** trên Windows thật (chưa thử được trên cloud): icon và menu ở khay, thông báo lần đầu, bật tự chạy rồi khởi động lại máy, cập nhật bản mới khi Tabby đang ở khay.
- [ ] Chủ dự án thử **proxy riêng từng tài khoản** (0.34.0) với proxy thật: thêm proxy, gắn cho 1–2 tài khoản, xem IP ra ngoài ở màn Quản lý proxy; tắt proxy để thấy tab bị chặn.
- [ ] Chủ dự án gửi số đo RAM thật (10/20/40 tab) để chỉnh mặc định trần RAM và chu kỳ luân phiên (đợt 4 đã làm với giá trị mặc định).
- [ ] Chủ dự án thử Claude tạo ảnh/video trên muse.ai thật theo `docs/huong-dan-muse-ai.md` (0.32.0), báo chỗ nào AI bấm sai.
- [ ] So số ở cột **Video, Tác vụ** với khung chat Muse thật (`docs/plans/muse-dem-theo-chat.md`): bản này mới thử với trang giả dựng theo trang thật; xem thêm danh sách chat xếp theo tin mới nhất hay theo ngày tạo.

## Chờ chủ dự án trả lời

- [ ] **HTTPS cho Tabby** (hỏi 2026-12-21, chưa trả lời): dùng để làm gì? H1 chỉ trong máy; H2 cho ChatGPT web gọi vào qua đường hầm công khai; H3 trong mạng nội bộ.

## Để xem xét sau

- [ ] Chủ dự án thử **cảnh báo "Cần xử lý"** (0.61.0) trên Windows thật: thông báo Windows hiện và bấm vào mở đúng chỗ; đăng xuất Facebook, Gmail thì khoảng 15 giây sau có cảnh báo.
- [ ] **Cảnh báo, phần chưa làm** (`docs/plans/canh-bao.md`): nhập ngày hết hạn từ file proxy; lịch sử cảnh báo đã xử lý; theo dõi đăng xuất cho loại khác ngoài Facebook, Gmail, YouTube.


- [ ] **Thao tác trên trang, phần còn lại** (Muse đợt 1 chưa làm): thao tác trong iframe, kéo thả. (Dấu hiệu AI đang dùng tab: xong ở 0.55.0.)
- [ ] **AI điều khiển trang, đợt B** (học theo Claude in Chrome, chờ chủ dự án duyệt sau khi thử 0.33.0): đọc lỗi console và yêu cầu mạng của tab (không lộ cookie/header đăng nhập); mỗi loại chọn "hỏi trước mỗi lần" hoặc "tự duyệt", nút có chữ như Xóa/Gửi/Thanh toán/Đăng luôn hỏi; giới hạn trang được vào theo loại.

- [ ] **Thông báo Windows, số tin chưa đọc, hỏi quyền theo tài khoản** (phần còn lại của GĐ 2 đợt 6, chủ dự án hoãn 2026-12-19: đợt 6 chỉ làm tải file). Hiện quyền camera/micro/thông báo/vị trí của trang vẫn bị từ chối hết (`src/main/partitions.ts`), nên Facebook không hiện thông báo Windows.
- [ ] **Chế độ lưới 4–9 ô** (GĐ 2 đợt 5, chủ dự án hoãn 2026-12-19). Đã có phần main làm dở: `docs/plans/wip/gd2-dot5-grid-wip.patch` (bố cục `src/shared/grid.ts`, `TabManager.setGrid/setCell`, tab trong lưới không ngủ, bấm vào trang chọn ô, cửa sổ nhỏ tự giảm 9 → 6 → 4 ô; 6 test). Còn thiếu: IPC, nút chuyển 1 tab/lưới, khung ô có tên và nút phóng to/bỏ khỏi ô, ô trống chọn tài khoản, e2e, ảnh.
