# Màn hình quản lý tài khoản, phần 4: cột Muse (hạn mức đã dùng, hết credit)

> **Cho agent thực hiện:** superpowers:executing-plans. Bước dùng ô `- [ ]`. Chưa code tới khi chủ dự án duyệt.

**Mục tiêu:** Khi xem loại Muse (muse.ai) ở màn Quản lý tài khoản, bảng có thêm 2 cột:
- **Hạn mức** (đã dùng, app tự tính): `Ngày | Tuần | Tất cả`, mỗi ô `số video / tổng thời lượng`, ví dụ `3 / 3:30 | 20 / 25:10 | 140 / 3:02:15`.
- **Credit:** `Hết credit` (kèm giờ phát hiện) khi muse.ai báo hết credit, còn lại là `Sẵn sàng` (chủ dự án 2026-12-20).

**Nguồn yêu cầu:** chủ dự án 2026-12-19/20: cột hạn mức theo ngày/tuần/tất cả; "Hạn mức" là **số đã dùng do app tự tính**, không nhập tay; giới hạn tự ghi chỗ khác. Chọn **M3**: tạm không đếm ảnh, chỉ đếm video và tổng thời lượng; thêm "Hết credit" tự bắt.

## Dữ liệu lấy từ đâu (đã tra tài liệu API muse.ai, 2026-12-20)

- `GET https://muse.ai/api/files/videos` trả danh sách video của tài khoản, mỗi video có `duration` (giây, số thực), `tcreated` (giờ tải lên, Unix), `own` (của chính tài khoản), `ingesting`.
- API xác thực bằng **khóa API** trong header `Key`, không ghi là nhận cookie đăng nhập. Khóa lấy ở Cài đặt trong muse.ai, hoặc `POST /api/auth/login` (email + mật khẩu) trả `key`.
- Mã `402` = "Not enough credits" (hết credit), `429` = gọi quá nhiều.
- Tài liệu không có API xem số credit còn lại hay giới hạn.
- Quyết định 2026-12-18 ("agent thao tác trên trang, không qua API muse.ai") là về việc **tạo/tải** ảnh video. Phần này chỉ **đọc** danh sách video để đếm, không tạo gì.

## Câu cần chủ dự án chọn: lấy quyền đọc danh sách video thế nào

- **U1 (em chọn): thử bằng phiên đăng nhập trước.** Main gọi `/api/files/videos` trong phiên riêng của tài khoản (`session.fetch`, cùng cookie như khi anh đăng nhập trên tab). Trang web muse.ai tự gọi API này khi anh xem thư viện, nên có thể nhận cookie. Bước 0 là thử trên máy anh với 1 tài khoản Muse đã đăng nhập; được thì không cần khóa. Không được thì chuyển U2.
- **U2: dán khóa API mỗi tài khoản.** Trong hộp sửa tài khoản Muse có ô "Khóa API muse.ai" (lấy ở Cài đặt của muse.ai), lưu mã hóa trong kho như mật khẩu, không hiện lại, MCP không đọc được.
- **U3: app tự lấy khóa bằng mật khẩu đã lưu** (`/api/auth/login`). Không phải dán, nhưng app gửi mật khẩu của tài khoản tới API muse.ai và tạo thêm một khóa mới trên tài khoản đó; em không khuyên.

## Thiết kế

- **Cách tính:** chỉ video `own = true`. Ngày = từ 0:00 hôm nay giờ máy; Tuần = từ 0:00 **thứ Hai** tới hết **Chủ nhật** tuần này (chủ dự án chốt W1, 2026-12-20); Tất cả = mọi video. Video đang `ingesting` vẫn đếm. Video đã xóa trên muse.ai thì không đếm nữa (đếm theo danh sách hiện tại).
- **Thời lượng:** `m:ss` dưới 1 giờ, `h:mm:ss` từ 1 giờ. Làm tròn xuống giây.
- **Khi nào lấy:** khi mở màn hoặc chọn loại Muse, và bằng nút "Làm mới" sẵn có. Không lấy định kỳ. Lấy lần lượt từng tài khoản (tối đa 3 cùng lúc) để không bị `429`. Kết quả lưu vào bảng `muse_usage` (account_id, số liệu, `fetched_at`), nên mở lại app vẫn thấy số lần trước, kèm "cập nhật lúc HH:mm" khi rê chuột.
- **Lỗi từng ô:** chưa đăng nhập / khóa sai → `Chưa đăng nhập`; mạng lỗi → giữ số cũ, chấm cam, rê chuột ra lý do.
- **Hết credit:** main nghe `webRequest.onCompleted` của phiên mỗi tài khoản Muse, lọc `https://muse.ai/api/*`. Mã `402` → ghi `out_of_credit_at` vào `muse_usage`. Một yêu cầu `POST` tới `muse.ai/api` trả 2xx sau đó → xóa cờ. Cũng ghi khi chính lần đọc danh sách video trả 402. Cột hiện `Hết credit · 10:42` (màu cảnh báo) hoặc `Sẵn sàng` (en: `Available`) khi không có cờ, có thể lọc bằng chip mới "Hết credit" trong nút lọc của màn quản lý.
- **Cột riêng loại:** 2 cột `museUsage`, `museCredit` chỉ có trong danh sách cột khi loại có trang chủ thuộc `muse.ai` (theo `cookieSiteOf(homeUrl) === 'muse.ai'`), mặc định hiện. Ẩn/hiện/đổi thứ tự như cột khác.
- **Sắp xếp:** theo số video hôm nay, rồi tổng thời lượng hôm nay.
- **MCP:** không thêm tool. Khóa API (nếu U2) không bao giờ ra giao diện, log hay MCP.

## Ràng buộc chung

- Lệnh kiểm tra: `npm run lint && npm run typecheck && npm test && npm run build`.
- File chỉ Claude sửa: `src/shared/*`, `src/preload/index.ts`, kiểm tra đầu vào trong `src/main/ipc.ts`, `src/main/partitions.ts`, `src/main/secrets.ts`, `src/main/vault.ts`. Ai viết giao diện: hỏi chủ dự án (lần trước chọn A2, Claude làm hết).
- Không lưu danh sách video, chỉ lưu số đã tính.

## Điểm cần soát khi review

1. Tài khoản chưa từng mở tab vẫn đọc được (phiên đọc từ đĩa), không tạo tab.
2. Ranh giới ngày/tuần theo giờ máy (Asia/Ho_Chi_Minh), video lúc 23:59 và 0:00 rơi đúng ngày.
3. 402 trong tab của tài khoản A không gắn cờ cho tài khoản B.
4. Loại không phải muse.ai không có 2 cột này, không gọi muse.ai.
5. Danh sách video rất dài (vài nghìn): nếu API phân trang thì đọc hết các trang (bước 0 kiểm tra).

---

### Task 0: Thử trên máy chủ dự án (Claude soạn script, chủ dự án bấm chạy)

- [ ] Script `scripts/checks/muse-api-probe.mjs` chạy trong app (dev) với 1 tài khoản Muse đã đăng nhập: gọi `/api/files/videos` qua `session.fetch` của partition tài khoản, in **mã trả về, số video, có phân trang không, có trường `duration`, `tcreated`, `own` không**. Không in tên, link hay nội dung video.
- [ ] Kết quả quyết định U1 hay U2/U3. Ghi vào kế hoạch.

### Task 1: Hàm thuần tính hạn mức (Claude)

**Files:** Create `src/main/muse-usage.ts`; Test `src/main/muse-usage.test.ts`.

- `summarizeVideos(videos: { duration: number; tcreated: number; own?: boolean }[], now: Date): MuseUsage` với `MuseUsage = { day: Bucket; week: Bucket; all: Bucket }`, `Bucket = { videos: number; seconds: number }`.
- `startOfDay(now)`, `startOfWeek(now)` (thứ Hai).
- `formatDuration(seconds): string` (renderer dùng chung qua `src/shared/`).
- [ ] Test đỏ: video 23:59 hôm qua không vào Ngày; Chủ nhật thuộc tuần bắt đầu thứ Hai trước đó; `own: false` bị bỏ; `formatDuration(210) = '3:30'`, `3735 = '1:02:15'`, `0 = '0:00'`.
- [ ] Viết, test xanh, commit `feat(main): summarize muse.ai video usage by day, week and all time`.

### Task 2: Đọc API, lưu số, bắt hết credit (Claude)

**Files:** Modify `src/main/db.ts` (migration bảng `muse_usage`), `src/main/repository.ts`, `src/main/muse-usage.ts` (`createMuseReader`, `watchMuseCredit(session, accountId)`), `src/main/tabs.ts` hoặc `src/main/index.ts` (gắn `watchMuseCredit` khi tạo phiên tài khoản Muse), `src/shared/types.ts`, `src/shared/ipc-contract.ts` (`IPC.museUsageGet(typeId)`, `IPC.museUsageRefresh(typeId)`), `src/preload/index.ts`, `src/main/ipc.ts`; nếu U2: thêm khóa `museApiKey` vào bí mật tài khoản (`secrets.ts`, vault). Test tương ứng.
- [ ] Test đỏ: 402 ghi cờ đúng tài khoản; POST 2xx xóa cờ; GET 2xx không xóa; loại không phải muse.ai bị từ chối; lỗi 401 → trạng thái `notSignedIn`; lỗi mạng giữ số cũ.
- [ ] Viết, test xanh, commit `feat(main): read muse.ai usage and detect out-of-credit per account`.

### Task 3: Hai cột trên bảng (Claude hoặc DeepSeek, chủ dự án chọn)

**Files:** `src/shared/account-columns.ts` (cột theo loại), `src/renderer/src/accounts-table.ts`, `AccountsTable.tsx`, `AccountsScreen.tsx` (tải/làm mới, chip "Hết credit"), `test-api.ts`, i18n vi/en, `styles.css`; nếu U2: ô khóa API trong `AccountForm.tsx`.
- [ ] Test đỏ: cột chỉ có ở loại muse.ai; ô hiện `3 / 3:30 | 20 / 25:10 | 140 / 3:02:15`; `Hết credit · 10:42`, không cờ thì `Sẵn sàng`; chip lọc; sắp xếp theo hôm nay.
- [ ] Viết, test xanh, commit `feat(ui): show muse.ai usage and credit columns in the account manager`.

### Task 4: Phát hành (Claude)

- [ ] Ghi `docs/quyet-dinh.md`, fragment `changes/feat-ql-tai-khoan-4.md` (minor), `npm run release`, PR (không gộp).
- [ ] Chủ dự án thử trên Windows: số video hôm nay khớp thư viện muse.ai; dùng hết credit thì cột báo.
