# Sắp xếp cột ở màn Thông báo

Chủ dự án yêu cầu 2026-12-30: "ở màn thông báo, cần sort được khi ấn vào các cột. Tương tự như màn quản lý tài khoản đã làm". Một PR, bản minor.

## Bản chốt

- Bấm cả ô tiêu đề của 5 cột Lúc, Ai làm, Việc, Tài khoản/proxy, Chi tiết: tăng dần (↑), giảm dần (↓), rồi về mặc định (mới nhất trước). Bấm cột khác thì bắt đầu từ tăng dần. Cột chấm "Chưa đọc" không sắp xếp, đã có nút Tất cả / Chưa đọc.
- Cột Lúc theo thời gian thật, không theo chữ đang hiện. Cột khác theo chữ đang hiện, số so theo số (#2 trước #10). Ô trống luôn ở cuối; bằng nhau thì mới nhất trước.
- Sắp xếp trên toàn bộ kết quả đang tìm và lọc, rồi mới cắt 200 dòng.
- **1A** (Claude chọn vì chủ dự án chưa trả lời, dễ đổi): đóng màn rồi mở lại thì về mới nhất trước. 1B là nhớ như màn Quản lý tài khoản.

## Cách làm

Dùng lại `useTableSort` và `SortableTh` (đang dùng ở bảng Cookie, Thùng rác, nhật ký MCP). Hai phần đó không sửa: cả ô tiêu đề bấm được là nhờ CSS riêng của `.notifications-table` (nút phủ kín ô). Bảng nhỏ ở nút chuông không đổi.

## Ảnh hưởng MCP

Không đổi. Đây chỉ là cách hiển thị trên màn hình; `list_activity` luôn trả mới nhất trước và ghi rõ như vậy trong mô tả, AI tự xếp lại được.

## Chia việc

| Ai | Việc |
|---|---|
| DeepSeek | Không có: chủ dự án tạm dừng từ 2026-12-30 |
| Claude | Toàn bộ. Không giao subagent vì phần code quá nhỏ (một component, một khối CSS), viết đề bài tốn hơn tự làm |
