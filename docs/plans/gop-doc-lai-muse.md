# Một mục "Đọc lại số liệu Muse", đọc hạn mức trước, tooltip có mũi nhọn

Chủ dự án yêu cầu và chốt 2026-12-30 ("gộp 2 việc trong ảnh thành 1 click duy nhất", chọn 1A 2A 3A 4A). Một PR, bản minor.

## Bản chốt

- **1A**: menu chuột phải còn một mục "Đọc lại số liệu Muse", nhiều tài khoản thì kèm số "(4)". Thay quyết định 2A ngày 2026-12-25 (tách hai mục để đỡ phải chờ).
- **Thứ tự đọc**: hạn mức của mọi tài khoản trước, xong hết mới tới khung chat (Video hôm nay và Tác vụ cùng một lượt). **2A**: lúc mở app cũng vậy.
- **3A**: chữ (i) cuối dòng, rê chuột hoặc bấm thì hiện "Đọc hạn mức, video, tác vụ". Bấm (i) không đọc, menu vẫn mở. Ấn phím bất kỳ hoặc bấm chỗ khác thì mất.
- **Hình tooltip**: hộp nền tối, chữ trắng, mũi nhọn trỏ vào phần tử được chú thích; theme Tối thì đảo màu. **4A**: ba chú thích cũ (cột MCP, cột Video hôm nay, dòng Bổ sung) đổi theo.

## Cách làm

- `muse-watcher.ts`: lượt đọc có `phase`. Đọc từ hai tài khoản trở lên thì lượt là `quota`; lúc bắt đầu, phần chat tách ra lượt `chats`, chờ tới khi không còn lượt `quota` nào. Lượt người dùng bấm không chờ lượt tự động. Hỏng hạn mức một tài khoản không làm kẹt tài khoản khác.
- Một tài khoản, đọc định kỳ và `refresh_muse_usage` của AI vẫn đọc cả hai phần trong một lần mở trang.
- Cái giá: đọc nhiều tài khoản thì mỗi tài khoản mở trang ẩn hai lần.
- IPC `muse:read` chỉ còn nhận danh sách id, luôn đọc cả hai phần.
- `Tooltip.tsx` thay `ColumnTip.tsx`; `InfoTip` dùng lại nó; `MenuEntry.info` cho mục menu cần giải thích (phím → tới chữ (i), ← quay lại).

## Ảnh hưởng MCP

Không thêm, sửa hay bỏ tool. `refresh_muse_usage` đọc từng tài khoản và đã mặc định `all`, `part` vẫn còn; kết quả của `get_muse_usage` không đổi. Phần còn lại là menu và tooltip của giao diện.

## Chia việc

| Ai | Việc |
|---|---|
| DeepSeek | Không có: số dư tài khoản là -0,02 USD lúc bắt đầu (`GET /user/balance`, `is_available: false`) |
| Claude | Toàn bộ: kế hoạch, test, code, i18n, CSS, e2e, tài liệu |
