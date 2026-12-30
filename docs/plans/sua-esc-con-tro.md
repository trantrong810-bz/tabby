# Sửa phím Esc ở hộp mã PIN và con trỏ bàn phím

Chủ dự án chọn 2026-12-30: "Sửa 2 lỗi trước, rồi đợt 3" (refactor). Hai lỗi thấy lúc sửa e2e ở đợt 0.

## Nguyên nhân

Chạy `luu-tai-khoan-moi-tab` sáu lần song song, ghi mọi lần tải trang và mọi lần con trỏ đổi chỗ:

| Dấu hiệu | Nguyên nhân | Sửa |
| --- | --- | --- |
| Esc ở hộp PIN đóng luôn Cài đặt | React đưa sự kiện `cancel` của hộp con lên `onCancel` của Cài đặt | `SettingsScreen` chỉ đóng khi sự kiện là của chính nó |
| Lưu xong, trang không có con trỏ | Main đưa con trỏ vào trang lúc trang còn bị hộp thoại che; trang bị ẩn thì mất con trỏ | Khung app gọi `focusPage` khi trang đã hiện lại (`usePageFocus`) |
| Con trỏ ở trang khác với trang đang xem | Electron đưa con trỏ vào trang mỗi khi trang bắt đầu tải, kể cả trang ở nền (tab mở lại lúc khởi động, tài khoản luôn chạy) | `src/main/page-focus.ts` trả con trỏ về chỗ đang gõ |
| Sau khi mở lại app, trang chủ Facebook tải hai lần | Không phải lỗi app: các trình duyệt cũ tải ở nền, cách nhau 1,5 giây, trùng lúc kịch bản đang đếm | Kịch bản chờ tải xong rồi mới đếm |

Dòng thứ ba là lỗi người dùng gặp được: mở app xong gõ ngay vào một trang, chữ có thể rơi sang tài khoản khác đang mở ở nền.

## Chia việc

Sửa nhỏ, đều ở file chỉ Claude được sửa hoặc dính tới chúng: phiên chính làm hết. Một subagent Sonnet rà soát.

## Ảnh hưởng MCP

Không tool nào đổi. Trang do AI mở ở nền cũng không còn giành con trỏ của người dùng.
